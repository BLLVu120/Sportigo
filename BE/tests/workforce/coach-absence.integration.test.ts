import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { at, day, text, time } from '../support/center-dates.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createCoach, createEnrollment, createGroupClass, createManager, createMember, createPrivateCourse, createReceptionist, createRegistration, createRoom, createSport, HOUR, resetDatabase } from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createMember>>

describe.skipIf(!hasTestDatabase)('HLV báo nghỉ, xếp bù và hoàn tác dạy thay', () => {
  let manager: User
  let coach: User
  let other: User
  let member: User
  let sportId: number
  let roomId: number
  // Buổi gốc sau 5 ngày; buổi bù sau 7 ngày
  const original = day(5)
  const makeupDay = day(7)

  const call = (user: User, method: 'get' | 'post' | 'put' | 'delete', path: string, body?: object) => request(app)[method](`/api${path}`).set('Authorization', user.auth).send(body)
  const slot = (date: Date, from = '09:00', to = '10:30', coachId = other.id, room = roomId) => ({ coachId, roomId: room, startsAt: at(date, from).toISOString(), endsAt: at(date, to).toISOString() })
  /** Coach rảnh cả ngày vào mọi thứ trong tuần */
  const freeAllWeek = (coachId: number) => prisma.coachAvailability.createMany({ data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ coachId, dayOfWeek, startTime: time('06:00'), endTime: time('22:00'), effectiveFrom: day(-30) })) })

  beforeEach(async () => {
    await resetDatabase()
    manager = await createManager()
    coach = await createCoach()
    other = await createCoach()
    member = await createMember()
    sportId = (await createSport()).id
    roomId = (await createRoom()).id
    await prisma.coachSport.createMany({ data: [coach, other].map(({ id }) => ({ coachId: id, sportId })) })
    await freeAllWeek(other.id)
  })
  afterAll(() => prisma.$disconnect())

  describe('lớp nhóm', () => {
    let classId: number
    let sessionId: number
    beforeEach(async () => {
      classId = (await createGroupClass({ sportId, coachId: coach.id })).id
      await createRegistration({ memberId: member.id, classId })
      sessionId = (await prisma.classSession.create({ data: { classId, roomId, startsAt: at(original, '09:00'), endsAt: at(original, '10:30') } })).id
    })
    const ask = (user = coach, id = sessionId) => call(user, 'post', '/coach-absences/me', { sessionId: id, reason: 'Ốm đột xuất' })

    it('báo nghỉ: chặn sai người, buổi đã học, báo trùng; hai bên xem được danh sách', async () => {
      expect((await ask(coach, 999999)).body.code).toBe('SESSION_NOT_FOUND')
      expect((await ask(other)).body.code).toBe('NOT_ASSIGNED_COACH')
      const past = await prisma.classSession.create({ data: { classId, roomId, startsAt: new Date(Date.now() - 2 * HOUR), endsAt: new Date(Date.now() - HOUR) } })
      expect((await ask(coach, past.id)).body.code).toBe('SESSION_ALREADY_STARTED')
      expect((await ask()).status).toBe(201)
      expect((await ask()).body.code).toBe('ABSENCE_ALREADY_REQUESTED')
      expect((await call(coach, 'get', '/coach-absences/me')).body.items).toHaveLength(1)
      expect((await call(other, 'get', '/coach-absences/me')).body.items).toHaveLength(0)
      expect((await call(manager, 'get', '/coach-absences?status=PENDING')).body.items).toHaveLength(1)
      expect((await call(manager, 'get', '/coach-absences?status=APPROVED')).body.items).toHaveLength(0)
    })

    it('từ chối giữ nguyên buổi học; không duyệt buổi đã bắt đầu hoặc yêu cầu đã xử lý', async () => {
      const id = (await ask()).body.id as number
      const review = (body: object, target = id) => call(manager, 'post', `/coach-absences/${target}/review`, body)
      expect((await review({ approve: true }, 999999)).body.code).toBe('ABSENCE_NOT_FOUND')
      expect((await review({ approve: false })).status).toBe(400)
      await prisma.classSession.update({ where: { id: sessionId }, data: { startsAt: new Date(Date.now() - HOUR) } })
      expect((await review({ approve: true })).body.code).toBe('SESSION_ALREADY_STARTED')
      expect((await review({ approve: false, reason: 'Thiếu người thay' })).body.status).toBe('REJECTED')
      expect((await review({ approve: false, reason: 'Lần hai' })).body.code).toBe('ABSENCE_ALREADY_REVIEWED')
      expect(await prisma.classSession.findUnique({ where: { id: sessionId } })).toMatchObject({ status: 'SCHEDULED' })
    })

    it('xếp bù: kiểm tra thời gian, HLV, phòng, trùng lịch rồi tạo buổi mới', async () => {
      const id = (await ask()).body.id as number
      const makeup = async (body: object) => call(manager, 'post', `/coach-absences/${id}/makeup`, body)
      const code = async (body: object) => (await makeup(body)).body.code as string
      expect(await code(slot(makeupDay))).toBe('MAKEUP_NOT_AVAILABLE')
      await call(manager, 'post', `/coach-absences/${id}/review`, { approve: true })
      expect(await prisma.classSession.findUnique({ where: { id: sessionId } })).toMatchObject({ status: 'CANCELLED', coachAbsent: true })

      expect(await code(slot(makeupDay, '10:30', '09:00'))).toBe('INVALID_MAKEUP_TIME')
      expect(await code(slot(original, '14:00', '15:30'))).toBe('MAKEUP_OUTSIDE_WINDOW')
      expect(await code(slot(day(25)))).toBe('MAKEUP_OUTSIDE_WINDOW')
      expect(await code(slot(makeupDay, '09:00', '10:00'))).toBe('MAKEUP_DURATION_MISMATCH')
      expect(await code(slot(makeupDay, '09:00', '10:30', 999999))).toBe('COACH_NOT_QUALIFIED')
      expect(await code(slot(makeupDay, '09:00', '10:30', other.id, 999999))).toBe('ROOM_UNAVAILABLE')
      expect(await code(slot(makeupDay, '09:00', '10:30', coach.id))).toBe('COACH_UNAVAILABLE')

      // Hội viên của lớp đã có buổi ở lớp khác cùng giờ
      const busyClass = await createGroupClass({ sportId, coachId: (await createCoach()).id })
      await createRegistration({ memberId: member.id, classId: busyClass.id })
      const busy = await prisma.classSession.create({ data: { classId: busyClass.id, roomId: (await createRoom()).id, startsAt: at(makeupDay, '10:00'), endsAt: at(makeupDay, '11:00') } })
      expect(await code(slot(makeupDay))).toBe('MAKEUP_CONFLICT')
      await prisma.classSession.update({ where: { id: busy.id }, data: { roomId } })
      expect(await code(slot(makeupDay))).toBe('MAKEUP_CONFLICT')
      await prisma.classSession.delete({ where: { id: busy.id } })

      const created = await makeup(slot(makeupDay))
      expect(created.status).toBe(201)
      expect(created.body.makeupSession).toMatchObject({ coachId: other.id, roomId })
      expect(await code(slot(makeupDay))).toBe('MAKEUP_NOT_AVAILABLE')
    })
  })

  describe('khóa 1-1', () => {
    let scheduleId: number
    beforeEach(async () => {
      const enrollment = await createEnrollment({ memberId: member.id, coachId: coach.id, privateCourseId: (await createPrivateCourse({ sportId })).id })
      scheduleId = (await prisma.privateCourseSchedule.create({ data: { enrollmentId: enrollment.id, roomId, dayOfWeek: original.getUTCDay(), startTime: time('09:00'), endTime: time('10:30'), effectiveFrom: day(-7), effectiveTo: day(40) } })).id
    })
    const ask = (date: Date, user = coach, id = scheduleId) => call(user, 'post', '/coach-absences/private/me', { scheduleId: id, sessionDate: text(date), reason: 'Ốm đột xuất' })
    const sessions = async (user: User) => (await call(user, 'get', '/coach-absences/private/me/sessions')).body.items as { sessionDate: string }[]

    it('danh sách buổi sắp tới bỏ buổi đã hủy/đã học và chuyển buổi dạy thay sang người nhận', async () => {
      const dates = [5, 12, 19, 26, 33, 40].map((offset) => text(day(offset)))
      expect((await sessions(coach)).map((item) => item.sessionDate)).toEqual(dates)

      await prisma.privateCourseScheduleException.create({ data: { scheduleId, sessionDate: day(5), action: 'CANCELLED', reason: 'Nghỉ lễ' } })
      await prisma.privateCourseScheduleException.create({ data: { scheduleId, sessionDate: day(12), action: 'RESCHEDULED', newCoachId: other.id, rescheduledStartsAt: at(day(13), '09:00'), rescheduledEndsAt: at(day(13), '10:30'), reason: 'Dạy thay' } })
      await prisma.privateCourseAttendance.create({ data: { scheduleId, sessionDate: day(19), startsAt: at(day(19), '09:00'), endsAt: at(day(19), '10:30'), markedById: coach.id } })
      expect((await sessions(coach)).map((item) => item.sessionDate)).toEqual(dates.slice(3))
      expect(await sessions(other)).toMatchObject([{ sessionDate: text(day(12)), startsAt: at(day(13), '09:00').toISOString() }])
    })

    it('báo nghỉ: chặn ngày không có lịch, buổi đã hủy và báo trùng', async () => {
      expect((await ask(original, coach, 999999)).body.code).toBe('SCHEDULE_NOT_FOUND')
      expect((await ask(day(6))).body.code).toBe('PRIVATE_OCCURRENCE_INACTIVE')
      await prisma.privateCourseScheduleException.create({ data: { scheduleId, sessionDate: day(12), action: 'CANCELLED', reason: 'Nghỉ lễ' } })
      expect((await ask(day(12))).body.code).toBe('SESSION_ALREADY_STARTED')
      expect((await ask(original)).status).toBe(201)
      expect((await ask(original)).body.code).toBe('ABSENCE_ALREADY_REQUESTED')
      expect((await call(coach, 'get', '/coach-absences/private/me')).body.items).toHaveLength(1)
      expect((await call(manager, 'get', '/coach-absences/private')).body.items).toHaveLength(1)
    })

    it('duyệt và xếp bù: kiểm tra điều kiện trước khi dời buổi', async () => {
      const id = (await ask(original)).body.id as number
      const review = (body: object, target = id) => call(manager, 'post', `/coach-absences/private/${target}/review`, body)
      const code = async (body: object) => (await call(manager, 'post', `/coach-absences/private/${id}/makeup`, body)).body.code as string
      expect((await review({ approve: true }, 999999)).body.code).toBe('PRIVATE_ABSENCE_NOT_FOUND')
      // Buổi vừa bị dời giờ sau khi báo nghỉ → phải xử lý thủ công
      const moved = await prisma.privateCourseScheduleException.create({ data: { scheduleId, sessionDate: original, action: 'RESCHEDULED', rescheduledStartsAt: at(original, '14:00'), rescheduledEndsAt: at(original, '15:30'), reason: 'Dời giờ' } })
      expect((await review({ approve: true })).body.code).toBe('SESSION_ALREADY_STARTED')
      await prisma.privateCourseScheduleException.delete({ where: { id: moved.id } })
      expect(await code(slot(makeupDay))).toBe('MAKEUP_NOT_AVAILABLE')
      expect((await review({ approve: true })).body.status).toBe('APPROVED')

      expect(await code(slot(makeupDay, '09:00', '10:00'))).toBe('INVALID_MAKEUP_TIME')
      expect(await code(slot(original, '14:00', '15:30'))).toBe('MAKEUP_OUTSIDE_WINDOW')
      expect(await code(slot(makeupDay, '09:00', '10:30', 999999))).toBe('COACH_NOT_QUALIFIED')
      const busyClass = await createGroupClass({ sportId, coachId: other.id })
      await prisma.classSession.create({ data: { classId: busyClass.id, roomId, startsAt: at(makeupDay, '09:00'), endsAt: at(makeupDay, '10:00') } })
      expect(await code(slot(makeupDay))).toBe('MAKEUP_CONFLICT')
    })

    it('từ chối báo nghỉ giữ nguyên lịch', async () => {
      const id = (await ask(original)).body.id as number
      expect((await call(manager, 'post', `/coach-absences/private/${id}/review`, { approve: false, reason: 'Không có người thay' })).body.status).toBe('REJECTED')
      expect(await prisma.privateCourseScheduleException.count()).toBe(0)
    })
  })

  it('hoàn tác dạy thay: buổi trở về HLV chính và không hoàn tác được lần hai', async () => {
    const groupClass = await createGroupClass({ sportId, coachId: coach.id })
    const session = await prisma.classSession.create({ data: { classId: groupClass.id, roomId, startsAt: at(original, '09:00'), endsAt: at(original, '10:30') } })
    const path = `/session-coaches/${session.id}/substitute`
    expect((await call(manager, 'delete', path)).body.code).toBe('NOTHING_TO_RESET')
    expect((await call(manager, 'put', path, { coachId: 999999, coachAbsent: true, reason: 'HLV ốm' })).body.code).toBe('COACH_INACTIVE')
    expect((await call(manager, 'put', path, { coachId: other.id, coachAbsent: true, reason: 'HLV ốm' })).status).toBe(200)
    expect((await call(manager, 'delete', path)).body).toMatchObject({ actualCoach: { id: coach.id }, replacedCoach: null, coachAbsent: false })
    expect(await prisma.classSession.findUnique({ where: { id: session.id } })).toMatchObject({ coachId: null })

    await prisma.classSession.update({ where: { id: session.id }, data: { startsAt: at(day(-3), '09:00'), endsAt: at(day(-3), '10:30') } })
    expect((await call(manager, 'put', path, { coachId: other.id, coachAbsent: true, reason: 'HLV ốm' })).body.code).toBe('SESSION_COACH_LOCKED')
  })

  it('lễ tân xem yêu cầu sửa công của mình; khoảng ngày ngược bị từ chối', async () => {
    const receptionist = await createReceptionist()
    expect((await call(receptionist, 'get', '/staff-shifts/adjustments/me')).body).toEqual({ items: [] })
    expect((await call(manager, 'get', `/session-coaches?from=${text(day(3))}&to=${text(day(0))}`)).status).toBe(400)
  })
})
