import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { signVnpay } from '../../src/modules/finance/vnpay.js'
import { hasTestDatabase } from '../support/test-database.js'
import { resetDatabase } from '../training/fixtures.js'
import { createAccount } from './helpers.js'

const DAY = 24 * 60 * 60 * 1000

describe.skipIf(!hasTestDatabase)('E2E: lớp nhóm từ lúc mở bán đến khi hội viên được điểm danh', () => {
  beforeEach(resetDatabase)
  afterAll(() => prisma.$disconnect())

  async function openClass() {
    const manager = await createAccount('CENTER_MANAGER')
    const coach = await createAccount('COACH')

    // Quản lý tạo môn và phòng qua API
    const sport = await request(app).post('/api/sports').set('Authorization', manager.auth).send({ name: 'Bơi lội E2E' })
    expect(sport.status).toBe(201)
    const room = await request(app).post('/api/rooms').set('Authorization', manager.auth)
      .send({ code: 'E2E-POOL', name: 'Bể bơi E2E', capacity: 10 })
    expect(room.status).toBe(201)
    const sportId = (sport.body.data ?? sport.body).id as number
    const roomId = (room.body.data ?? room.body).id as number

    const now = Date.now()
    const groupClass = await prisma.groupClass.create({
      data: {
        sportId, coachId: coach.id, status: 'OPEN', name: 'Bơi cơ bản E2E', capacity: 2, tuitionFee: 500_000,
        registrationOpenAt: new Date(now - DAY), registrationCloseAt: new Date(now + 3 * DAY),
        startDate: new Date(now + 4 * DAY), endDate: new Date(now + 30 * DAY),
      },
    })
    const session = await prisma.classSession.create({
      data: { classId: groupClass.id, roomId, startsAt: new Date(now + 5 * DAY), endsAt: new Date(now + 5 * DAY + 90 * 60 * 1000) },
    })
    return { manager, coach, groupClass, session, roomId }
  }

  async function payByVnpay(memberAuth: string, orderId: number, responseCode = '00') {
    const started = await request(app).post(`/api/orders/${orderId}/payments/vnpay`).set('Authorization', memberAuth).send()
    expect(started.status).toBe(201)
    expect(String(started.body.paymentUrl ?? started.body.url ?? JSON.stringify(started.body))).toContain('vnp_SecureHash')
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: started.body.paymentId } })
    const callback = {
      vnp_TxnRef: payment.reference!,
      vnp_Amount: String(Math.round(Number(payment.amount) * 100)),
      vnp_ResponseCode: responseCode,
      vnp_TransactionStatus: responseCode,
      vnp_TransactionNo: `E2E-${payment.id}`,
    }
    const ipn = await request(app).get('/api/payments/vnpay/ipn').query({ ...callback, vnp_SecureHash: signVnpay(callback) })
    expect(ipn.body.RspCode, JSON.stringify(ipn.body)).toBe('00')
    return payment
  }

  it('hội viên tìm lớp → đăng ký → thanh toán VNPay → được xác nhận → HLV điểm danh', async () => {
    const { coach, groupClass, session } = await openClass()
    const member = await createAccount('MEMBER')

    // Trang công khai thấy lớp đang mở
    const publicList = await request(app).get('/api/bookings/classes')
    expect(publicList.status).toBe(200)
    expect(JSON.stringify(publicList.body)).toContain('Bơi cơ bản E2E')
    const detail = await request(app).get(`/api/bookings/classes/${groupClass.id}`)
    expect(detail.status).toBe(200)

    const registered = await request(app).post(`/api/bookings/classes/${groupClass.id}/register`).set('Authorization', member.auth).send()
    expect(registered.status).toBe(201)
    const order = await prisma.serviceOrder.findFirstOrThrow({ where: { memberId: member.id }, include: { items: true } })
    expect(order.status).toBe('PENDING_PAYMENT')

    // Không đăng ký trùng khi đang chờ thanh toán
    const duplicate = await request(app).post(`/api/bookings/classes/${groupClass.id}/register`).set('Authorization', member.auth).send()
    expect(duplicate.status).toBe(409)

    // Hội viên khác không xem được đơn của người này
    const stranger = await createAccount('MEMBER')
    expect((await request(app).get(`/api/orders/${order.id}`).set('Authorization', stranger.auth)).status).toBeGreaterThanOrEqual(403)
    expect((await request(app).get(`/api/orders/${order.id}`).set('Authorization', member.auth)).status).toBe(200)

    await payByVnpay(member.auth, order.id)
    expect(await prisma.serviceOrder.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'PAID' })

    const mine = await request(app).get('/api/bookings/registrations/me').set('Authorization', member.auth)
    expect(mine.status).toBe(200)
    expect(JSON.stringify(mine.body)).toContain('CONFIRMED')

    // Buổi học bắt đầu: HLV phụ trách điểm danh hội viên
    await prisma.classSession.update({
      where: { id: session.id },
      data: { startsAt: new Date(Date.now() - 30 * 60 * 1000), endsAt: new Date(Date.now() + 60 * 60 * 1000) },
    })
    const roster = await request(app).get(`/api/class-sessions/${session.id}/attendance`).set('Authorization', coach.auth)
    expect(roster.status).toBe(200)
    expect(JSON.stringify(roster.body)).toContain(String(member.id))
  })

  it('thanh toán lỗi vẫn giữ chỗ để trả lại; hội viên hủy thì người khác đăng ký được', async () => {
    const { groupClass } = await openClass()
    const first = await createAccount('MEMBER')
    const second = await createAccount('MEMBER')
    const third = await createAccount('MEMBER')

    for (const member of [first, second]) {
      expect((await request(app).post(`/api/bookings/classes/${groupClass.id}/register`).set('Authorization', member.auth).send()).status).toBe(201)
    }
    // Lớp 2 chỗ đã được giữ hết
    const full = await request(app).post(`/api/bookings/classes/${groupClass.id}/register`).set('Authorization', third.auth).send()
    expect(full.status).toBe(409)

    // VNPay báo lỗi: giao dịch thất bại nhưng đơn vẫn chờ thanh toán, hội viên trả lại được
    const firstOrder = await prisma.serviceOrder.findFirstOrThrow({ where: { memberId: first.id } })
    const failed = await payByVnpay(first.auth, firstOrder.id, '24')
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: failed.id } })).toMatchObject({ status: 'FAILED' })
    expect(await prisma.serviceOrder.findUniqueOrThrow({ where: { id: firstOrder.id } })).toMatchObject({ status: 'PENDING_PAYMENT' })
    await payByVnpay(first.auth, firstOrder.id)
    expect(await prisma.serviceOrder.findUniqueOrThrow({ where: { id: firstOrder.id } })).toMatchObject({ status: 'PAID' })

    // Hội viên thứ hai bỏ đơn đang chờ → chỗ được nhả
    const secondRegistration = await prisma.classRegistration.findFirstOrThrow({ where: { memberId: second.id } })
    const cancelled = await request(app).post(`/api/bookings/registrations/${secondRegistration.id}/cancel`).set('Authorization', second.auth).send()
    expect(cancelled.status).toBe(200)

    const retry = await request(app).post(`/api/bookings/classes/${groupClass.id}/register`).set('Authorization', third.auth).send()
    expect(retry.status).toBe(201)
  })

  it('lễ tân đăng ký hộ và thu tiền tại quầy', async () => {
    const { groupClass } = await openClass()
    const receptionist = await createAccount('RECEPTIONIST')
    const member = await createAccount('MEMBER')

    const onBehalf = await request(app).post(`/api/group-classes/${groupClass.id}/register-on-behalf`)
      .set('Authorization', receptionist.auth).send({ memberId: member.id })
    expect(onBehalf.status).toBe(201)
    const order = await prisma.serviceOrder.findFirstOrThrow({ where: { memberId: member.id } })

    const search = await request(app).get('/api/orders/cashier/search').query({ q: member.email }).set('Authorization', receptionist.auth)
    expect(search.status).toBe(200)

    // Hội viên không được tự ghi nhận tiền mặt
    expect((await request(app).post(`/api/orders/${order.id}/payments/cash`).set('Authorization', member.auth).send({ amount: 500_000 })).status).toBe(403)
    const cash = await request(app).post(`/api/orders/${order.id}/payments/cash`).set('Authorization', receptionist.auth).send({ amount: Number(order.finalAmount) })
    expect(cash.status).toBeLessThan(300)
    expect(await prisma.serviceOrder.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'PAID' })
    expect(await prisma.classRegistration.findFirstOrThrow({ where: { memberId: member.id } })).toMatchObject({ status: 'CONFIRMED' })
  })
})
