import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import sessionService from '../../src/modules/class-sessions/session.service.js'
import { at, day, text, time } from '../support/center-dates.js'
import { hasTestDatabase } from '../support/test-database.js'
import {
  createCoach,
  createEnrollment,
  createManager,
  createMember,
  createPrivateCourse,
  createRegistration,
  createRoom,
  createSport,
  resetDatabase,
} from '../training/fixtures.js'

type Method = 'get' | 'post' | 'patch' | 'delete'

/** Lớp nháp bắt đầu sau 10 ngày, kéo dài 60 ngày; Coach rảnh 07:00-21:00 mọi ngày */
async function scenario() {
  const manager = await createManager()
  const coach = await createCoach()
  const otherCoach = await createCoach()
  const sport = await createSport()
  const room = await createRoom()
  for (const { id } of [coach, otherCoach]) {
    await prisma.coachSport.create({ data: { coachId: id, sportId: sport.id } })
    await prisma.coachAvailability.createMany({
      data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        coachId: id, dayOfWeek, startTime: time('07:00'), endTime: time('21:00'), effectiveFrom: day(-60),
      })),
    })
  }
  const newClass = (data: object = {}) => prisma.groupClass.create({
    data: {
      sportId: sport.id, coachId: coach.id, name: 'Lớp bơi', capacity: 20, tuitionFee: 1_000_000,
      registrationOpenAt: day(-5), registrationCloseAt: day(5), startDate: day(10), endDate: day(70), ...data,
    },
  })
  const groupClass = await newClass()
  return { manager, coach, otherCoach, sport, room, newClass, groupClass }
}

describe.skipIf(!hasTestDatabase)('Quản lý lớp nhóm và buổi học qua API', () => {
  let s: Awaited<ReturnType<typeof scenario>>
  const call = (method: Method, path: string, body?: object) =>
    request(app)[method](`/api${path}`).set('Authorization', s.manager.auth).send(body)
  const newSession = (date: Date, from = '09:00', to = '10:30', data: object = {}) => prisma.classSession.create({
    data: { classId: s.groupClass.id, roomId: s.room.id, startsAt: at(date, from), endsAt: at(date, to), ...data },
  })
  /** Lịch 1-1 đang học 09:00-10:00 vào thứ của ngày `date` */
  const privateSchedule = async (date: Date, data: { memberId?: number; coachId?: number; roomId?: number } = {}) => {
    const course = await createPrivateCourse({ sportId: s.sport.id })
    const enrollment = await createEnrollment({
      memberId: data.memberId ?? (await createMember()).id,
      coachId: data.coachId ?? (await createCoach()).id,
      privateCourseId: course.id,
    })
    return prisma.privateCourseSchedule.create({
      data: {
        enrollmentId: enrollment.id, roomId: data.roomId ?? (await createRoom()).id, dayOfWeek: date.getUTCDay(),
        startTime: time('09:00'), endTime: time('10:00'), effectiveFrom: enrollment.startDate, effectiveTo: enrollment.expiryDate,
      },
    })
  }
  const expectCases = async (cases: [object, number, string][], send: (body: object) => request.Test) => {
    for (const [body, status, code] of cases) {
      const response = await send(body)
      expect([response.status, response.body.code], JSON.stringify(body)).toEqual([status, code])
    }
  }

  beforeEach(async () => {
    await resetDatabase()
    s = await scenario()
  })
  afterAll(() => prisma.$disconnect())

  describe('lớp nhóm', () => {
    const input = () => ({
      sportId: s.sport.id, coachId: s.coach.id, name: 'Lớp mới', capacity: 10, totalSessions: 8, sessionsPerWeek: 2, tuitionFee: 500_000,
      registrationOpenAt: day(-1).toISOString(), registrationCloseAt: day(5).toISOString(), startDate: text(day(10)), endDate: text(day(40)),
    })

    it('tạo nháp, mở đăng ký, xem danh sách rồi xóa được bản nháp khác', async () => {
      const created = await call('post', '/group-classes', input())
      expect(created.status).toBe(201)
      expect(created.body.data).toMatchObject({ status: 'DRAFT', totalSessions: 8 })
      const id = created.body.data.id as number
      expect((await call('patch', `/group-classes/${id}/status`, { status: 'OPEN' })).body.data.status).toBe('OPEN')
      const listed = (await call('get', '/group-classes')).body.data as { id: number; status: string }[]
      expect(listed.find((item) => item.id === id)?.status).toBe('OPEN')

      expect((await call('delete', `/group-classes/${id}`)).body.code).toBe('CLASS_DELETE_NOT_ALLOWED')
      expect((await call('delete', `/group-classes/${s.groupClass.id}`)).status).toBe(204)
      expect((await call('delete', `/group-classes/${s.groupClass.id}`)).status).toBe(404)
    })

    it('từ chối dữ liệu tạo lớp không hợp lệ', async () => {
      const stopped = await createSport(false)
      await expectCases([
        [{ sessionsPerWeek: 9 }, 400, 'INVALID_CLASS_SESSION_TARGET'],
        [{ sportId: stopped.id }, 409, 'SPORT_INACTIVE'],
        [{ coachId: 999_999 }, 409, 'COACH_INACTIVE'],
      ], (body) => call('post', '/group-classes', { ...input(), ...body }))
    })

    it('hủy lớp qua API trạng thái dùng luồng hủy riêng', async () => {
      const path = `/group-classes/${s.groupClass.id}/status`
      expect((await call('patch', path, { status: 'CANCELLED' })).status).toBe(200)
      expect((await call('patch', path, { status: 'OPEN' })).body.code).toBe('INVALID_CLASS_STATUS_TRANSITION')
      expect((await call('patch', '/group-classes/999999/status', { status: 'OPEN' })).status).toBe(404)
    })

    it('cập nhật lớp đã có lịch: đổi Coach thì báo cho cả hai Coach và hội viên', async () => {
      const member = await createMember()
      await createRegistration({ memberId: member.id, classId: s.groupClass.id })
      await newSession(day(12))
      const response = await call('patch', `/group-classes/${s.groupClass.id}`, {
        name: ' Lớp bơi nâng cao ', description: 'Mô tả', capacity: 15, tuitionFee: 2_000_000, sportId: s.sport.id, coachId: s.otherCoach.id,
        registrationOpenAt: day(-4).toISOString(), registrationCloseAt: day(6).toISOString(), startDate: text(day(9)), endDate: text(day(60)),
      })
      expect(response.status).toBe(200)
      expect(response.body.data).toMatchObject({ name: 'Lớp bơi nâng cao', capacity: 15, coachId: s.otherCoach.id })
      const notified = await prisma.notification.findMany({ select: { userId: true } })
      expect(notified.map((item) => item.userId).sort()).toEqual([s.coach.id, s.otherCoach.id, member.id].sort())
      expect(await prisma.auditLog.count({ where: { action: 'GROUP_CLASS_COACH_CHANGED' } })).toBe(1)
    })

    it('đặt được chỉ tiêu số buổi khi chưa xếp lịch, và khóa lại sau khi đã xếp', async () => {
      const path = `/group-classes/${s.groupClass.id}`
      expect((await call('patch', path, { totalSessions: 8 })).body.code).toBe('INVALID_CLASS_SESSION_TARGET')
      expect((await call('patch', path, { totalSessions: 8, sessionsPerWeek: 2 })).body.data.totalSessions).toBe(8)
      await newSession(day(12))
      expect((await call('patch', path, { totalSessions: 10 })).body.code).toBe('CLASS_SESSION_TARGET_LOCKED')
    })

    it('từ chối cập nhật không hợp lệ', async () => {
      const stopped = await createSport(false)
      const otherSport = await createSport()
      await createRegistration({ memberId: (await createMember()).id, classId: s.groupClass.id })
      await createRegistration({ memberId: (await createMember()).id, classId: s.groupClass.id })
      await newSession(day(12))
      const smallRoom = await prisma.room.update({ where: { id: s.room.id }, data: { capacity: 20 } })
      await expectCases([
        [{}, 400, 'EMPTY_UPDATE'],
        [{ status: 'OPEN' }, 400, 'UNKNOWN_UPDATE_FIELD'],
        [{ sportId: 0 }, 400, 'INVALID_CLASS_REFERENCE'],
        [{ name: ' ' }, 400, 'INVALID_CLASS_NAME'],
        [{ capacity: 0 }, 400, 'INVALID_CLASS_CAPACITY'],
        [{ tuitionFee: -1 }, 400, 'INVALID_TUITION_FEE'],
        [{ capacity: 1 }, 409, 'CLASS_CAPACITY_BELOW_OCCUPANCY'],
        [{ startDate: 5 }, 400, 'INVALID_CLASS_DATE'],
        [{ startDate: 'abc' }, 400, 'INVALID_CLASS_DATE'],
        [{ endDate: text(day(1)) }, 400, 'INVALID_CLASS_DATE_RANGE'],
        [{ endDate: text(day(11)) }, 409, 'CLASS_HAS_SCHEDULED_SESSIONS'],
        [{ sportId: stopped.id }, 409, 'SPORT_INACTIVE'],
        [{ sportId: otherSport.id }, 409, 'COACH_NOT_QUALIFIED'],
        [{ coachId: 999_999 }, 409, 'COACH_INACTIVE'],
        [{ capacity: smallRoom.capacity + 1 }, 409, 'ROOM_CAPACITY_INSUFFICIENT'],
      ], (body) => call('patch', `/group-classes/${s.groupClass.id}`, body))
      expect((await call('patch', '/group-classes/999999', { name: 'X' })).status).toBe(404)
    })

    it.each([
      ['cập nhật lớp', (coachId: number) => call('patch', `/group-classes/${s.groupClass.id}`, { coachId })],
      ['phân công Coach', (coachId: number) => call('patch', `/group-classes/${s.groupClass.id}/coach`, { coachId })],
    ])('%s: không giao cho Coach trùng lịch hoặc không rảnh', async (_label, assign) => {
      await newSession(day(12))
      await prisma.coachAvailability.deleteMany({ where: { coachId: s.otherCoach.id } })
      expect((await assign(s.otherCoach.id)).body.code).toBe('COACH_UNAVAILABLE')
      await privateSchedule(day(12), { coachId: s.otherCoach.id })
      expect((await assign(s.otherCoach.id)).body.code).toBe('COACH_SCHEDULE_CONFLICT')
    })

    it('phân công Coach mới, chốt Coach cũ cho buổi đã dạy', async () => {
      const past = await newSession(day(-2))
      const future = await newSession(day(12))
      await createRegistration({ memberId: (await createMember()).id, classId: s.groupClass.id })
      const path = `/group-classes/${s.groupClass.id}/coach`
      expect((await call('patch', path, { coachId: s.otherCoach.id })).body.data.coachId).toBe(s.otherCoach.id)
      expect((await prisma.classSession.findUniqueOrThrow({ where: { id: past.id } })).coachId).toBe(s.coach.id)
      expect((await prisma.classSession.findUniqueOrThrow({ where: { id: future.id } })).coachId).toBeNull()
      // Giao lại đúng Coach hiện tại thì không đổi gì
      expect((await call('patch', path, { coachId: s.otherCoach.id })).status).toBe(200)
      expect(await prisma.auditLog.count({ where: { action: 'GROUP_CLASS_COACH_CHANGED' } })).toBe(1)

      expect((await call('patch', path, { coachId: (await createCoach()).id })).body.code).toBe('COACH_NOT_QUALIFIED')
      expect((await call('patch', path, { coachId: 999_999 })).body.code).toBe('COACH_INACTIVE')
      expect((await call('patch', '/group-classes/999999/coach', { coachId: s.coach.id })).status).toBe(404)
    })
  })

  describe('tạo buổi học', () => {
    const body = (date: Date, from = '09:00', to = '10:30', extra: object = {}) => ({
      roomId: s.room.id, startsAt: at(date, from).toISOString(), endsAt: at(date, to).toISOString(), ...extra,
    })
    const path = () => `/group-classes/${s.groupClass.id}/sessions`

    it('tạo một hoặc nhiều buổi và xem lại theo lớp', async () => {
      expect((await call('post', path(), body(day(12)))).status).toBe(201)
      expect((await call('post', '/class-sessions', { ...body(day(13)), classId: s.groupClass.id })).status).toBe(201)
      expect((await call('post', path(), { sessions: [body(day(14)), body(day(15))] })).body.data).toHaveLength(2)
      const listed = await call('get', path())
      expect(listed.body.data.map((item: { startsAt: string }) => item.startsAt)).toEqual([12, 13, 14, 15].map((offset) => at(day(offset), '09:00').toISOString()))
      expect((await call('get', '/group-classes/999999/sessions')).status).toBe(404)
    })

    it('từ chối buổi sai thời gian, sai lớp hoặc Coach không rảnh', async () => {
      await expectCases([
        [{ ...body(day(12)), startsAt: 'x' }, 400, 'INVALID_SESSION_TIME'],
        [body(day(12), '22:00', '23:00'), 409, 'COACH_UNAVAILABLE'],
        [{ sessions: [] }, 400, 'SESSIONS_REQUIRED'],
        [{ sessions: [body(day(12)), body(day(12), '10:00', '11:00')] }, 409, 'SESSION_SCHEDULE_CONFLICT'],
        // Ca qua nửa đêm không thể nằm trọn trong lịch rảnh của một ngày
        [{ ...body(day(12)), startsAt: at(day(12), '23:00').toISOString(), endsAt: at(day(13), '00:30').toISOString() }, 409, 'COACH_UNAVAILABLE'],
      ], (data) => call('post', path(), data))
      expect((await call('post', '/group-classes/999999/sessions', body(day(12)))).body.code).toBe('CLASS_NOT_FOUND')
      expect((await call('post', '/group-classes/999999/sessions', { sessions: [body(day(12))] })).body.code).toBe('CLASS_NOT_FOUND')
    })

    it('không xếp vào giờ phòng, Coach hoặc hội viên đã có lịch 1-1', async () => {
      const member = await createMember()
      await createRegistration({ memberId: member.id, classId: s.groupClass.id })
      await privateSchedule(day(12), { roomId: s.room.id })
      await privateSchedule(day(13), { coachId: s.coach.id })
      await privateSchedule(day(14), { memberId: member.id })
      expect((await call('post', path(), body(day(12)))).body.code).toBe('ROOM_SCHEDULE_CONFLICT')
      expect((await call('post', path(), body(day(13)))).body.code).toBe('COACH_SCHEDULE_CONFLICT')
      expect((await call('post', path(), body(day(14)))).body.code).toBe('MEMBER_SCHEDULE_CONFLICT')
      expect((await call('post', path(), body(day(15)))).status).toBe(201)
    })

    it('không xếp vào giờ hội viên đang học lớp khác', async () => {
      const member = await createMember()
      const otherClass = await s.newClass({ coachId: s.otherCoach.id })
      for (const classId of [s.groupClass.id, otherClass.id]) await createRegistration({ memberId: member.id, classId })
      await newSession(day(12), '09:00', '10:30', { classId: otherClass.id, roomId: (await createRoom()).id })
      expect((await call('post', path(), body(day(12)))).body.code).toBe('MEMBER_SCHEDULE_CONFLICT')
    })
  })

  describe('lịch lặp', () => {
    const pattern = (offset: number, extra: object = {}) => ({ dayOfWeek: day(offset).getUTCDay(), startTime: '09:00', endTime: '10:30', roomId: s.room.id, ...extra })
    const range = { effectiveFrom: text(day(10)), effectiveTo: text(day(24)) }
    const setTarget = (totalSessions: number, sessionsPerWeek: number) =>
      prisma.groupClass.update({ where: { id: s.groupClass.id }, data: { totalSessions, sessionsPerWeek } })
    const preview = (body: object) => call('post', `/group-classes/${s.groupClass.id}/sessions/recurring/preview`, body)
    const create = (body: object) => call('post', `/group-classes/${s.groupClass.id}/sessions/recurring`, body)

    it('tạo đúng tổng số buổi đã bán và chốt ngày kết thúc lớp theo buổi cuối', async () => {
      await setTarget(3, 2)
      const body = { patterns: [pattern(11), pattern(13)], ...range }
      const previewed = await preview(body)
      expect(previewed.body.data).toMatchObject({ canCreate: true, total: 3, conflicts: 0 })
      const created = await create(body)
      expect(created.status).toBe(201)
      expect(created.body.data).toHaveLength(3)
      expect((await prisma.groupClass.findUniqueOrThrow({ where: { id: s.groupClass.id } })).endDate).toEqual(day(18))
      expect((await create(body)).body.code).toBe('CLASS_ALREADY_SCHEDULED')
    })

    it('hỗ trợ dạng lịch lặp cũ (recurrence + roomId)', async () => {
      const { roomId, ...recurrence } = pattern(11)
      const previewed = await preview({ roomId, recurrence: { ...recurrence, ...range } })
      expect(previewed.body.data.occurrences[0].startsAt).toBe(at(day(11), '09:00').toISOString())
    })

    it('xem trước chỉ ra buổi bị trùng và không cho tạo', async () => {
      await newSession(day(11))
      const body = { patterns: [pattern(11), pattern(13), pattern(13, { startTime: '10:00', endTime: '11:00' })], ...range }
      const { occurrences, canCreate } = (await preview(body)).body.data as { canCreate: boolean; occurrences: { valid: boolean; code?: string }[] }
      expect(canCreate).toBe(false)
      expect(occurrences.map((item) => item.code)).toEqual(expect.arrayContaining(['ROOM_SCHEDULE_CONFLICT', 'SESSION_SCHEDULE_CONFLICT', undefined]))
      const rejected = await create(body)
      expect([rejected.status, rejected.body.code]).toEqual([409, 'RECURRING_SCHEDULE_CONFLICT'])
      expect(await prisma.classSession.count()).toBe(1)
    })

    it('từ chối cấu hình lặp không hợp lệ', async () => {
      await expectCases([
        [{}, 400, 'RECURRENCE_REQUIRED'],
        [{ patterns: [pattern(11)], effectiveFrom: 'x', effectiveTo: 'y' }, 400, 'INVALID_RECURRENCE_RANGE'],
        [{ patterns: [pattern(11, { roomId: 0 })], ...range }, 400, 'INVALID_ROOM_ID'],
        [{ patterns: [pattern(11, { dayOfWeek: 8 })], ...range }, 400, 'INVALID_DAY_OF_WEEK'],
        [{ patterns: [pattern(11, { startTime: '12:00' })], ...range }, 400, 'INVALID_SESSION_TIME'],
        [{ patterns: [pattern(13)], effectiveFrom: text(day(11)), effectiveTo: text(day(11)) }, 400, 'NO_RECURRENCE_OCCURRENCES'],
      ], preview)
      await expect(sessionService.previewRecurringSessions(s.groupClass.id, null as never)).rejects.toMatchObject({ code: 'INVALID_RECURRENCE' })
      expect((await call('post', '/group-classes/999999/sessions/recurring', { patterns: [pattern(11)], ...range })).status).toBe(404)
      await setTarget(4, 2)
      expect((await preview({ patterns: [pattern(11)], ...range })).body.code).toBe('WEEKLY_SESSION_COUNT_MISMATCH')
      // Bắt đầu muộn một tuần nên không còn đủ 4 buổi trong thời hạn lớp
      expect((await preview({ patterns: [pattern(11), pattern(13)], effectiveFrom: text(day(18)), effectiveTo: text(day(60)) })).body.code).toBe('INSUFFICIENT_CLASS_SESSIONS')
    })
  })

  describe('đổi và hủy buổi học', () => {
    const move = (id: number, body: object) => call('post', `/class-sessions/${id}/change`, { reason: 'Bảo trì', ...body })

    it('đổi giờ và phòng, lưu lịch sử và báo cho Coach, hội viên', async () => {
      const member = await createMember()
      await createRegistration({ memberId: member.id, classId: s.groupClass.id })
      const session = await newSession(day(12))
      const room = await createRoom()
      const response = await move(session.id, { newStartsAt: at(day(13), '14:00').toISOString(), newRoomId: room.id })
      expect(response.status).toBe(200)
      expect(response.body.data).toMatchObject({ roomId: room.id, endsAt: at(day(13), '15:30').toISOString() })
      expect(await prisma.scheduleChange.count({ where: { classSessionId: session.id, reason: 'Bảo trì' } })).toBe(1)
      expect(await prisma.notification.count({ where: { userId: { in: [s.coach.id, member.id] } } })).toBe(2)
    })

    it('từ chối lịch mới không hợp lệ hoặc bị trùng', async () => {
      const member = await createMember()
      await createRegistration({ memberId: member.id, classId: s.groupClass.id })
      const otherClass = await s.newClass({ coachId: s.otherCoach.id })
      await createRegistration({ memberId: member.id, classId: otherClass.id })
      const session = await newSession(day(12))
      const otherRoom = await createRoom()
      const smallRoom = await prisma.room.create({ data: { code: 'NHO', name: 'Phòng nhỏ', capacity: 5 } })
      await newSession(day(13), '09:00', '10:30', { classId: otherClass.id, roomId: otherRoom.id })
      await privateSchedule(day(14), { roomId: s.room.id })
      await privateSchedule(day(15), { coachId: s.coach.id })
      await privateSchedule(day(16), { memberId: member.id })
      const to = (offset: number, clock = '09:00') => ({ newStartsAt: at(day(offset), clock).toISOString() })
      await expectCases([
        [{ reason: ' ' }, 400, 'CHANGE_REASON_REQUIRED'],
        [{ newStartsAt: 'x' }, 400, 'INVALID_SESSION_TIME'],
        [{ newRoomId: -1 }, 400, 'INVALID_ROOM_ID'],
        [to(90), 409, 'SESSION_OUTSIDE_CLASS_DATES'],
        [{ newRoomId: 999_999 }, 409, 'ROOM_UNAVAILABLE'],
        [{ newRoomId: smallRoom.id }, 409, 'ROOM_CAPACITY_INSUFFICIENT'],
        [{ ...to(13), newRoomId: otherRoom.id }, 409, 'ROOM_SCHEDULE_CONFLICT'],
        [to(14), 409, 'ROOM_SCHEDULE_CONFLICT'],
        [to(15), 409, 'COACH_SCHEDULE_CONFLICT'],
        [to(17, '20:30'), 409, 'COACH_UNAVAILABLE'],
        [to(13), 409, 'MEMBER_SCHEDULE_CONFLICT'],
        [to(16), 409, 'MEMBER_SCHEDULE_CONFLICT'],
      ], (body) => move(session.id, body))
      expect((await move(999_999, {})).status).toBe(404)
    })

    it('hủy buổi kèm lý do; không hủy lại, không đổi lịch buổi đã hủy', async () => {
      const session = await newSession(day(12))
      const cancel = (id: number, reason: unknown = 'Coach ốm') => call('post', `/class-sessions/${id}/cancel`, { reason })
      expect((await cancel(session.id, ' ')).status).toBe(400)
      expect((await cancel(session.id)).body.data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Coach ốm', cancelledById: s.manager.id })
      expect((await cancel(session.id)).body.code).toBe('SESSION_NOT_SCHEDULED')
      expect((await move(session.id, {})).body.code).toBe('SESSION_NOT_SCHEDULED')
      expect((await cancel((await newSession(day(-1))).id)).body.code).toBe('SESSION_ALREADY_STARTED')
      expect((await cancel(999_999)).status).toBe(404)
      await expect(sessionService.cancelSession(session.id, s.manager.id, '')).rejects.toMatchObject({ code: 'CANCELLATION_REASON_REQUIRED' })
    })
  })

  it('buổi bù lớp nhóm không được xếp vào phòng đang có lịch 1-1', async () => {
    await privateSchedule(day(12), { roomId: s.room.id })
    expect(await sessionService.checkMakeupConflict(s.groupClass.id, s.room.id, at(day(12), '09:00'), at(day(12), '10:30'))).toBe(true)
    expect(await sessionService.checkMakeupConflict(s.groupClass.id, s.room.id, at(day(13), '09:00'), at(day(13), '10:30'))).toBe(false)
  })
})
