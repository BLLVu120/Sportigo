import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { signVnpay } from '../../src/modules/finance/vnpay.js'
import waitlist from '../../src/modules/waitlist/waitlist.service.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createCoach, createGroupClass, createMember, createRegistration, createSport, DAY, HOUR, resetDatabase } from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createMember>>

// Danh sách chờ chạy với database thật: lớp 1 chỗ, đã có người giữ
describe.skipIf(!hasTestDatabase)('Danh sách chờ', () => {
  let classId: number
  let holder: User
  let first: User
  let second: User

  const join = (member: User, id: number | string = classId) => request(app).post(`/api/group-classes/${id}/waitlist`).set('Authorization', member.auth)
  const respond = (member: User, accept: unknown, id: number = classId) => request(app).post(`/api/group-classes/${id}/waitlist/respond`).set('Authorization', member.auth).send({ accept })
  const statusOf = async (member: User) => (await prisma.classWaitlist.findUnique({ where: { memberId_classId: { memberId: member.id, classId } } }))?.status
  /** Người đang giữ chỗ hủy đăng ký → nhường chỗ cho hàng chờ */
  const freeSeat = async () => {
    await prisma.classRegistration.update({ where: { memberId_classId: { memberId: holder.id, classId } }, data: { status: 'CANCELLED' } })
    return waitlist.processWaitlistOffer(classId)
  }
  const lapseOffer = (member: User) => prisma.classWaitlist.update({ where: { memberId_classId: { memberId: member.id, classId } }, data: { offerExpiresAt: new Date(Date.now() - HOUR) } })

  beforeEach(async () => {
    await resetDatabase()
    const groupClass = await createGroupClass({ sportId: (await createSport()).id, coachId: (await createCoach()).id, status: 'OPEN' })
    classId = groupClass.id
    await prisma.groupClass.update({ where: { id: classId }, data: { capacity: 1, registrationCloseAt: new Date(Date.now() + 5 * DAY), startDate: new Date(Date.now() + 10 * DAY) } })
    holder = await createMember()
    first = await createMember()
    second = await createMember()
    await createRegistration({ memberId: holder.id, classId })
  })
  afterAll(() => prisma.$disconnect())

  it('chỉ nhận vào hàng chờ khi lớp đang mở, trong thời gian đăng ký và đã đầy', async () => {
    expect((await join(first, 'abc')).body.code).toBe('INVALID_QUERY')
    expect((await join(first, '99999999999999999999')).body.code).toBe('INVALID_QUERY')
    expect((await join(first, 999999)).body.code).toBe('CLASS_NOT_FOUND')
    expect((await join(holder)).body.code).toBe('ALREADY_REGISTERED')
    expect((await join(first)).status).toBe(201)
    expect((await join(first)).body.code).toBe('ALREADY_WAITLISTED')

    await prisma.groupClass.update({ where: { id: classId }, data: { capacity: 5 } })
    expect((await join(second)).body.code).toBe('CLASS_HAS_SEATS')
    await prisma.groupClass.update({ where: { id: classId }, data: { registrationCloseAt: new Date(Date.now() - DAY) } })
    expect((await join(second)).body.code).toBe('REGISTRATION_WINDOW_CLOSED')
    await prisma.groupClass.update({ where: { id: classId }, data: { status: 'DRAFT' } })
    expect((await join(second)).body.code).toBe('CLASS_NOT_OPEN')
  })

  it('mời lần lượt theo thứ tự; từ chối thì chuyển sang người kế và có thể vào lại hàng chờ', async () => {
    await join(first)
    await join(second)
    expect(await waitlist.processWaitlistOffer(999999)).toBeNull()
    expect(await waitlist.processWaitlistOffer(classId)).toBeNull() // lớp vẫn đầy
    expect(await freeSeat()).toMatchObject({ memberId: first.id, status: 'OFFERED' })
    // Gọi lại không mời thêm người thứ hai
    expect(await waitlist.processWaitlistOffer(classId)).toMatchObject({ memberId: first.id })

    expect((await respond(first, 'yes')).status).toBe(400)
    expect((await respond(second, true)).body.code).toBe('WAITLIST_OFFER_NOT_FOUND')
    expect((await respond(first, true, 999999)).body.code).toBe('CLASS_NOT_FOUND')

    const declined = await respond(first, false)
    expect(declined.body.data).toMatchObject({ order: null, waitlist: { status: 'CANCELLED' } })
    expect(await statusOf(second)).toBe('OFFERED')
    // Ghế đang giữ cho người thứ hai nên người thứ nhất quay lại hàng chờ được
    expect((await join(first)).body.data).toMatchObject({ status: 'WAITING', offeredAt: null })
    const mine = await request(app).get('/api/waitlist/me').set('Authorization', first.auth)
    expect(mine.body.data.items).toHaveLength(1)
    expect(mine.body.data.items[0].invitations[0].status).toBe('DECLINED')
  })

  it('trả lời khi lời mời đã quá hạn thì mất lượt và chỗ chuyển cho người sau', async () => {
    await join(first)
    await join(second)
    await freeSeat()
    await lapseOffer(first)
    expect((await respond(first, true)).body.code).toBe('WAITLIST_OFFER_EXPIRED')
    expect([await statusOf(first), await statusOf(second)]).toEqual(['EXPIRED', 'OFFERED'])
    expect((await respond(first, true)).body.code).toBe('WAITLIST_OFFER_EXPIRED')
    expect(await prisma.classWaitlistInvitation.count({ where: { status: 'EXPIRED' } })).toBe(1)
  })

  it('lần mời kế tiếp tự đóng lời mời đã quá hạn', async () => {
    await join(first)
    await join(second)
    await freeSeat()
    await lapseOffer(first)
    expect(await waitlist.processWaitlistOffer(classId)).toMatchObject({ memberId: second.id })
    expect(await statusOf(first)).toBe('EXPIRED')
  })

  it('worker hết hạn lời mời; không còn ai chờ thì ghế để trống', async () => {
    await join(first)
    await freeSeat()
    await lapseOffer(first)
    expect(await waitlist.expireOffers()).toEqual({ expiredCount: 1, expiredPaymentCount: 0, processedClasses: 1 })
    expect(await waitlist.expireOffers()).toEqual({ expiredCount: 0, expiredPaymentCount: 0, processedClasses: 0 })
  })

  it('nhận lời mời tạo đơn chờ thanh toán; lớp vừa đầy lại hoặc đã có đăng ký thì bị chặn', async () => {
    await join(first)
    await freeSeat()
    await prisma.classRegistration.update({ where: { memberId_classId: { memberId: holder.id, classId } }, data: { status: 'CONFIRMED' } })
    expect((await respond(first, true)).body.code).toBe('WAITLIST_SEAT_UNAVAILABLE')
    await prisma.groupClass.update({ where: { id: classId }, data: { capacity: 3 } })
    const own = await createRegistration({ memberId: first.id, classId })
    expect((await respond(first, true)).body.code).toBe('ALREADY_REGISTERED')

    // Đăng ký cũ đã hủy được dùng lại thay vì tạo bản ghi mới
    await prisma.classRegistration.update({ where: { id: own.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } })
    const accepted = await respond(first, true)
    expect(accepted.status).toBe(200)
    expect(accepted.body.data).toMatchObject({ waitlist: { status: 'ACCEPTED' }, registration: { id: own.id, status: 'PENDING_PAYMENT', cancelledAt: null }, order: { status: 'PENDING_PAYMENT' } })
  })

  it('lớp 0 đồng: nhận lời mời là xác nhận đăng ký ngay', async () => {
    await prisma.groupClass.update({ where: { id: classId }, data: { tuitionFee: 0 } })
    await join(first)
    await freeSeat()
    expect((await respond(first, true)).status).toBe(200)
    expect(await prisma.classRegistration.findUnique({ where: { memberId_classId: { memberId: first.id, classId } } })).toMatchObject({ status: 'CONFIRMED' })
    expect(await prisma.classWaitlistInvitation.findFirst()).toMatchObject({ status: 'FULFILLED' })
  })

  it('trả một phần bằng ví rồi VNPay thất bại: hoàn ví, hủy đơn và mời người kế', async () => {
    await join(first)
    await join(second)
    await freeSeat()
    const orderId = (await respond(first, true)).body.data.order.id as number
    await prisma.wallet.create({ data: { memberId: first.id, balance: 400_000 } })
    const pay = (path: string, body = {}) => request(app).post(`/api/orders/${orderId}/${path}`).set('Authorization', first.auth).send(body)
    expect((await pay('wallet-payments', { amount: 400_000 })).status).toBe(201)
    const started = await pay('payments/vnpay')
    const { reference } = await prisma.payment.findUniqueOrThrow({ where: { id: started.body.paymentId } })
    const params = { vnp_TxnRef: reference, vnp_Amount: '60000000', vnp_ResponseCode: '24', vnp_TransactionStatus: '02' }
    const ipn = await request(app).get('/api/payments/vnpay/ipn').query({ ...params, vnp_SecureHash: signVnpay(params) })

    expect(ipn.body.RspCode).toBe('00')
    expect(Number((await prisma.wallet.findUniqueOrThrow({ where: { memberId: first.id } })).balance)).toBe(400_000)
    expect(await prisma.serviceOrder.findUnique({ where: { id: orderId } })).toMatchObject({ status: 'CANCELLED' })
    expect([await statusOf(first), await statusOf(second)]).toEqual(['EXPIRED', 'OFFERED'])
  })

  it('đơn từ lời mời quá hạn khi đang chờ VNPay: hủy giao dịch, trả chỗ; tiền về muộn được hoàn vào ví', async () => {
    await join(first)
    await join(second)
    await freeSeat()
    const orderId = (await respond(first, true)).body.data.order.id as number
    const started = await request(app).post(`/api/orders/${orderId}/payments/vnpay`).set('Authorization', first.auth)
    await prisma.serviceOrder.update({ where: { id: orderId }, data: { expiresAt: new Date(Date.now() - 1000) } })
    expect(await waitlist.expireOffers()).toMatchObject({ expiredPaymentCount: 1 })
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: started.body.paymentId } })
    expect(payment.status).toBe('CANCELLED')
    expect([await statusOf(first), await statusOf(second)]).toEqual(['EXPIRED', 'OFFERED'])

    const params = { vnp_TxnRef: payment.reference, vnp_Amount: '100000000', vnp_ResponseCode: '00', vnp_TransactionStatus: '00', vnp_TransactionNo: '1' }
    const late = await request(app).get('/api/payments/vnpay/ipn').query({ ...params, vnp_SecureHash: signVnpay(params) })
    expect(late.body.RspCode).toBe('00')
    expect(Number((await prisma.wallet.findUniqueOrThrow({ where: { memberId: first.id } })).balance)).toBe(1_000_000)
  })
})
