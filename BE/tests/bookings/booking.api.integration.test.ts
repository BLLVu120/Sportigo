import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { at, day, text, time } from '../support/center-dates.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createCoach, createEnrollment, createGroupClass, createManager, createMember, createPrivateCourse, createReceptionist, createRoom, createSport, DAY, HOUR, resetDatabase } from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createMember>>

describe.skipIf(!hasTestDatabase)('API đăng ký lớp nhóm', () => {
  let member: User
  let coach: User
  let sportId: number
  let roomId: number
  let classId: number

  const call = (user: User, method: 'get' | 'post', path: string, body?: object) => request(app)[method](`/api${path}`).set('Authorization', user.auth).send(body)
  const register = (user: User = member, id = classId) => call(user, 'post', `/bookings/classes/${id}/register`)
  const cancel = (id: number, user: User = member) => call(user, 'post', `/bookings/registrations/${id}/cancel`)
  const setClass = (data: Parameters<typeof prisma.groupClass.update>[0]['data'], id = classId) => prisma.groupClass.update({ where: { id }, data })

  /** Lớp đang mở đăng ký, khai giảng sau 10 ngày, có một buổi 09:00-10:30 */
  async function openClass(startOffset = 10) {
    const groupClass = await createGroupClass({ sportId, coachId: coach.id, status: 'OPEN' })
    await setClass({ registrationCloseAt: new Date(Date.now() + 5 * DAY), startDate: new Date(Date.now() + 8 * DAY) }, groupClass.id)
    await prisma.classSession.create({ data: { classId: groupClass.id, roomId, startsAt: at(day(startOffset), '09:00'), endsAt: at(day(startOffset), '10:30') } })
    return groupClass.id
  }

  beforeEach(async () => {
    await resetDatabase()
    member = await createMember()
    coach = await createCoach()
    sportId = (await createSport()).id
    roomId = (await createRoom()).id
    classId = await openClass()
  })
  afterAll(() => prisma.$disconnect())

  it('tra cứu công khai: lọc theo môn, HLV, ngày học và xem chi tiết', async () => {
    const total = async (query: string) => (await request(app).get(`/api/bookings/classes?${query}`)).body.data
    expect((await total(`sportId=${sportId}&coachId=${coach.id}&date=${text(day(20))}`)).pagination.total).toBe(1)
    expect((await total(`date=${text(day(200))}`)).pagination.total).toBe(0)
    expect((await total('limit=1&page=2')).data).toEqual([])
    expect((await request(app).get(`/api/bookings/classes/${classId}`)).body.data).toMatchObject({ remainingSeats: 20, confirmedCount: 0 })
    expect((await request(app).get('/api/bookings/classes/999999')).body.code).toBe('CLASS_NOT_FOUND')
  })

  it('giữ chỗ bằng đơn chờ thanh toán, không cho đăng ký lặp', async () => {
    const created = await register()
    expect(created.status).toBe(201)
    expect(created.body.data.status).toBe('PENDING_PAYMENT')
    expect((await register()).body.code).toBe('REGISTRATION_PENDING_PAYMENT')
    const mine = await call(member, 'get', '/bookings/registrations/me')
    expect(mine.body.data[0].order.id).toBe(created.body.data.orderId)
    await prisma.classRegistration.updateMany({ data: { status: 'CONFIRMED' } })
    expect((await register()).body.code).toBe('ALREADY_REGISTERED')
  })

  it('từ chối khi lớp không tồn tại, chưa mở, đã đóng, đã học hoặc hết chỗ', async () => {
    expect((await register(member, 999999)).body.code).toBe('CLASS_NOT_FOUND')
    await setClass({ capacity: 1 })
    await register(await createMember())
    expect((await register()).body.code).toBe('CLASS_FULL')
    await setClass({ registrationOpenAt: new Date(Date.now() + DAY) })
    expect((await register()).body.code).toBe('REGISTRATION_NOT_OPEN')
    await setClass({ registrationOpenAt: new Date(Date.now() - 3 * DAY), registrationCloseAt: new Date(Date.now() - DAY) })
    expect((await register()).body.code).toBe('REGISTRATION_CLOSED')
    await setClass({ status: 'CANCELLED' })
    expect((await register()).body.code).toBe('CLASS_NOT_OPEN')
  })

  it('ghế đang mời người trong hàng chờ không bán cho người khác', async () => {
    await setClass({ capacity: 1 })
    const waiting = await createMember()
    await prisma.classWaitlist.create({ data: { memberId: waiting.id, classId, status: 'WAITING' } })
    expect((await register()).body.code).toBe('CLASS_FULL')
    expect((await register(waiting)).body.code).toBe('ALREADY_WAITLISTED')
  })

  it('chặn trùng lịch với lớp nhóm khác và với khóa 1-1 đang học', async () => {
    const other = await openClass()
    await register(member, other)
    await prisma.classRegistration.updateMany({ data: { status: 'CONFIRMED' } })
    expect((await register()).body.code).toBe('MEMBER_SCHEDULE_CONFLICT')

    const trainee = await createMember()
    const enrollment = await createEnrollment({ memberId: trainee.id, coachId: coach.id, privateCourseId: (await createPrivateCourse({ sportId })).id })
    const schedule = await prisma.privateCourseSchedule.create({ data: { enrollmentId: enrollment.id, roomId, dayOfWeek: day(10).getUTCDay(), startTime: time('10:00'), endTime: time('11:00'), effectiveFrom: day(0), effectiveTo: day(40) } })
    expect((await register(trainee)).body.code).toBe('MEMBER_SCHEDULE_CONFLICT')
    // Lịch 1-1 bắt đầu ngay sau khi buổi lớp kết thúc thì không trùng
    await prisma.privateCourseSchedule.update({ where: { id: schedule.id }, data: { startTime: time('10:30'), endTime: time('11:30') } })
    expect((await register(trainee)).status).toBe(201)
  })

  it('lớp 0 đồng được xác nhận ngay khi đăng ký', async () => {
    await setClass({ tuitionFee: 0 })
    expect((await register()).body.data.status).toBe('CONFIRMED')
  })

  it('lễ tân đăng ký hộ: kiểm tra mã hội viên', async () => {
    const receptionist = await createReceptionist()
    const path = `/group-classes/${classId}/register-on-behalf`
    const direct = await call(receptionist, 'post', path, { memberId: 'abc' })
    expect(direct.status).toBe(400)
    expect((await call(receptionist, 'post', path, { memberId: 999999 })).body.code).toBe('MEMBER_NOT_FOUND')
    expect((await call(receptionist, 'post', path, { memberId: member.id })).status).toBe(201)
  })

  describe('hủy đăng ký', () => {
    it('đơn chưa thanh toán: hủy đơn, trả chỗ và đăng ký lại dùng bản ghi cũ', async () => {
      const { registrationId, orderId } = (await register()).body.data as { registrationId: number; orderId: number }
      expect((await cancel(999999)).body.code).toBe('REGISTRATION_NOT_FOUND')
      expect((await cancel(registrationId, await createMember())).status).toBe(403)
      expect((await cancel(registrationId)).body.data).toMatchObject({ status: 'CANCELLED', refundedAmount: 0 })
      expect(await prisma.serviceOrder.findUnique({ where: { id: orderId } })).toMatchObject({ status: 'CANCELLED' })
      expect((await cancel(registrationId)).body.code).toBe('REGISTRATION_ALREADY_CANCELLED')
      expect((await register()).body.data.registrationId).toBe(registrationId)
    })

    it('đã thanh toán: hoàn 100% khi còn sớm, 50% khi sát giờ, chặn khi đã bắt đầu', async () => {
      const receptionist = await createReceptionist()
      const buy = async (id: number, user: User) => {
        const created = (await register(user, id)).body.data as { registrationId: number; orderId: number }
        await call(receptionist, 'post', `/orders/${created.orderId}/payments/cash`, { amount: 1_000_000 })
        return created.registrationId
      }
      const early = await buy(classId, member)
      expect((await cancel(early)).body.data).toMatchObject({ status: 'REFUNDED', refundedAmount: 1_000_000 })

      const late = await createMember()
      const lateId = await buy(classId, late)
      const session = { startsAt: new Date(Date.now() + HOUR), endsAt: new Date(Date.now() + 2 * HOUR) }
      await prisma.classSession.updateMany({ data: session })
      expect((await cancel(lateId, receptionist)).body.data.refundedAmount).toBe(500_000)

      const missed = await createMember()
      const missedId = await buy(classId, missed)
      await prisma.classSession.updateMany({ data: { startsAt: new Date(Date.now() - HOUR) } })
      expect((await cancel(missedId, missed)).body.code).toBe('CLASS_ALREADY_STARTED')
      await prisma.classSession.deleteMany()
      expect((await cancel(missedId, missed)).body.code).toBe('CLASS_HAS_NO_SESSIONS')
    })
  })

  it('trung tâm hủy lớp: hoàn tiền người đã trả, hủy đơn chờ và hàng chờ, không hủy lần hai', async () => {
    const manager = await createManager()
    const receptionist = await createReceptionist()
    const { orderId } = (await register()).body.data as { orderId: number }
    await call(receptionist, 'post', `/orders/${orderId}/payments/cash`, { amount: 1_000_000 })
    await register(await createMember())
    await prisma.classWaitlist.create({ data: { memberId: (await createMember()).id, classId, status: 'WAITING' } })

    const path = (id: number) => `/group-classes/${id}/cancel`
    expect((await call(manager, 'post', path(999999))).body.code).toBe('CLASS_NOT_FOUND')
    const cancelled = await call(manager, 'post', path(classId))
    expect(cancelled.body.data).toMatchObject({ status: 'CANCELLED', refundedAmount: 1_000_000, cancelledRegistrations: 2 })
    expect(await prisma.classRegistration.findMany({ select: { status: true }, orderBy: { id: 'asc' } })).toEqual([{ status: 'REFUNDED' }, { status: 'CANCELLED' }])
    expect(await prisma.classWaitlist.findFirst()).toMatchObject({ status: 'CANCELLED' })
    expect(await prisma.serviceOrder.count({ where: { status: 'PENDING_PAYMENT' } })).toBe(0)
    expect((await call(manager, 'post', path(classId))).body.code).toBe('CLASS_ALREADY_CANCELLED')

    const started = await openClass(-1)
    expect((await call(manager, 'post', path(started))).body.code).toBe('CLASS_ALREADY_STARTED')
  })
})
