import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { autoConfirmOverdue } from '../../src/modules/private-courses/private-attendance.service.js'
import service from '../../src/modules/private-courses/private.service.js'
import { at, day, text, time } from '../support/center-dates.js'
import { hasTestDatabase } from '../support/test-database.js'
import {
  DAY,
  createCoach,
  createEnrollment,
  createGroupClass,
  createManager,
  createMember,
  createPrivateCourse,
  createReceptionist,
  createRegistration,
  createRoom,
  createSport,
  resetDatabase,
} from '../training/fixtures.js'

type Method = 'get' | 'post' | 'patch' | 'delete'
const call = (method: Method, path: string, auth: string, body?: object) =>
  request(app)[method](`/api/private-courses${path}`).set('Authorization', auth).send(body)

/** Khóa 12 buổi đang mở, Coach đủ chuyên môn và rảnh 07:00-21:00 mọi ngày */
async function scenario() {
  const member = await createMember()
  const coach = await createCoach()
  const manager = await createManager()
  const room = await createRoom()
  const sport = await createSport()
  const course = await createPrivateCourse({ sportId: sport.id })
  await prisma.coachSport.create({ data: { coachId: coach.id, sportId: sport.id } })
  await prisma.coachPrivateCourse.create({ data: { coachId: coach.id, privateCourseId: course.id } })
  await prisma.coachAvailability.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      coachId: coach.id, dayOfWeek, startTime: time('07:00'), endTime: time('21:00'), effectiveFrom: day(-60),
    })),
  })
  return { member, coach, manager, room, sport, course }
}
type Scenario = Awaited<ReturnType<typeof scenario>>

/** Đăng ký đang học, lịch 09:00-10:00 vào đúng thứ của ngày `first` */
async function activeEnrollment(s: Scenario, first = day(7), memberId = s.member.id) {
  const enrollment = await createEnrollment({ memberId, coachId: s.coach.id, privateCourseId: s.course.id })
  const schedule = await prisma.privateCourseSchedule.create({
    data: {
      enrollmentId: enrollment.id, roomId: s.room.id, dayOfWeek: first.getUTCDay(),
      startTime: time('09:00'), endTime: time('10:00'),
      effectiveFrom: enrollment.startDate, effectiveTo: enrollment.expiryDate,
    },
  })
  return { enrollment, schedule, first }
}
type Active = Awaited<ReturnType<typeof activeEnrollment>>

/** Một buổi lớp nhóm của Coach (ở phòng khác) trong khung giờ cho trước */
async function groupSession(s: Scenario, startsAt: Date, endsAt: Date) {
  const groupClass = await createGroupClass({ sportId: s.sport.id, coachId: s.coach.id })
  await prisma.classSession.create({ data: { classId: groupClass.id, roomId: (await createRoom()).id, startsAt, endsAt } })
  return groupClass
}

describe.skipIf(!hasTestDatabase)('Private course API', () => {
  let s: Scenario
  beforeEach(async () => {
    await resetDatabase()
    s = await scenario()
  })
  afterAll(() => prisma.$disconnect())

  describe('quản lý khóa học', () => {
    const input = () => ({ sportId: s.sport.id, name: '  Bơi 1-1  ', totalSessions: 8, sessionDurationMinutes: 60, validityDays: 60, price: 4_000_000 })

    it('tạo nháp, mở bán, rồi hội viên mới nhìn thấy khóa', async () => {
      const created = await call('post', '', s.manager.auth, input())
      expect(created.status).toBe(201)
      expect(created.body.data).toMatchObject({ name: 'Bơi 1-1', status: 'DRAFT' })
      const { id } = created.body.data as { id: number }
      const idsFor = async (auth: string) =>
        ((await call('get', `?sportId=${s.sport.id}`, auth)).body.data as { id: number }[]).map((item) => item.id)

      expect(await idsFor(s.manager.auth)).toContain(id)
      expect(await idsFor(s.member.auth)).not.toContain(id)
      const opened = await call('patch', `/${id}`, s.manager.auth, { status: 'ACTIVE', name: ' Bơi sải ', sportId: s.sport.id })
      expect(opened.body.data).toMatchObject({ status: 'ACTIVE', name: 'Bơi sải' })
      expect(await idsFor(s.member.auth)).toContain(id)
      expect((await call('get', `/${id}`, s.member.auth)).body.data.sport.id).toBe(s.sport.id)
      expect((await call('get', '/999999', s.member.auth)).status).toBe(404)
      expect((await call('get', '', s.member.auth)).status).toBe(200)
    })

    it('không tạo khóa thiếu dữ liệu hoặc thuộc môn đã ngừng', async () => {
      const stopped = await createSport(false)
      expect((await call('post', '', s.manager.auth, { ...input(), totalSessions: 1 })).body.code).toBe('INVALID_COURSE')
      expect((await call('post', '', s.manager.auth, { ...input(), sportId: stopped.id })).body.code).toBe('SPORT_INACTIVE')
      expect((await call('post', '', s.member.auth, input())).status).toBe(403)
    })

    it('kiểm tra dữ liệu khi cập nhật khóa', async () => {
      const stopped = await createSport(false)
      const cases: [object, number, string][] = [
        [{}, 400, 'EMPTY_UPDATE'],
        [{ name: ' ' }, 400, 'INVALID_COURSE'],
        [{ price: 0 }, 400, 'INVALID_COURSE'],
        [{ status: 'SAI' }, 400, 'INVALID_COURSE_STATUS'],
        [{ sportId: stopped.id }, 400, 'SPORT_INACTIVE'],
      ]
      for (const [body, status, code] of cases) {
        const response = await call('patch', `/${s.course.id}`, s.manager.auth, body)
        expect([response.status, response.body.code]).toEqual([status, code])
      }
      expect((await call('patch', '/999999', s.manager.auth, { name: 'X' })).status).toBe(404)
    })

    it('không mở bán khóa cũ có dữ liệu không hợp lệ', async () => {
      await prisma.privateCourse.update({ where: { id: s.course.id }, data: { status: 'DRAFT', totalSessions: 1 } })
      const response = await call('patch', `/${s.course.id}`, s.manager.auth, { status: 'ACTIVE' })
      expect(response.body.code).toBe('INVALID_COURSE')
    })

    it('chỉ xóa được khóa nháp', async () => {
      const draft = await createPrivateCourse({ sportId: s.sport.id, status: 'DRAFT' })
      expect((await call('delete', `/${draft.id}`, s.manager.auth)).status).toBe(204)
      expect((await call('delete', `/${draft.id}`, s.manager.auth)).status).toBe(404)
      expect((await call('delete', `/${s.course.id}`, s.manager.auth)).body.code).toBe('PRIVATE_COURSE_DELETE_NOT_ALLOWED')
    })

    it('phân công Coach đủ chuyên môn với giá riêng, và ngừng phân công', async () => {
      const path = `/${s.course.id}/coaches`
      const assigned = await call('post', path, s.manager.auth, { coachId: s.coach.id, customPrice: 5_000_000 })
      expect(assigned.status).toBe(200)
      expect(Number(assigned.body.data.customPrice)).toBe(5_000_000)

      const unqualified = await createCoach()
      expect((await call('post', path, s.manager.auth, { coachId: unqualified.id })).body.code).toBe('COACH_NOT_QUALIFIED')
      expect((await call('post', path, s.manager.auth, { coachId: s.coach.id, customPrice: -1 })).body.code).toBe('INVALID_COACH_PRICE')
      expect((await call('post', '/999999/coaches', s.manager.auth, { coachId: s.coach.id })).status).toBe(404)

      expect((await call('delete', `${path}/${s.coach.id}`, s.manager.auth)).status).toBe(200)
      expect((await call('delete', `${path}/${s.coach.id}`, s.manager.auth)).body.code).toBe('COACH_ASSIGNMENT_NOT_FOUND')
    })
  })

  describe('đăng ký theo giờ tự chọn', () => {
    const start = day(7)
    const slot = (extra: object = {}) => ({ dayOfWeek: start.getUTCDay(), startTime: '09:00', roomId: s.room.id, ...extra })
    const enroll = (body: object = {}) =>
      call('post', '/enrollments', s.member.auth, { coachId: s.coach.id, privateCourseId: s.course.id, startDate: text(start), schedules: [slot()], ...body })

    it('tạo đăng ký chờ thanh toán kèm đơn hàng theo giá riêng của Coach', async () => {
      await prisma.coachPrivateCourse.updateMany({ data: { customPrice: 5_500_000 } })
      const response = await enroll()
      expect(response.status).toBe(201)
      const { enrollment, order } = response.body.data
      expect(enrollment).toMatchObject({ status: 'PENDING_PAYMENT', remainingSessions: 12 })
      expect(Number(order.finalAmount)).toBe(5_500_000)
      const schedule = await prisma.privateCourseSchedule.findFirstOrThrow({ where: { enrollmentId: enrollment.id } })
      expect([schedule.startTime, schedule.endTime]).toEqual([time('09:00'), time('10:00')])

      // Hội viên khác không đặt trùng Coach/phòng được
      const other = await createMember()
      const conflict = await call('post', `/${s.course.id}/enroll`, other.auth, {
        coachId: s.coach.id, startDate: text(start), schedules: [slot({ startTime: '09:30' })],
      })
      expect([conflict.status, conflict.body.code]).toEqual([409, 'SCHEDULE_CONFLICT'])
    })

    it('giá riêng 0 đồng thì kích hoạt ngay, không chờ thanh toán', async () => {
      await prisma.coachPrivateCourse.updateMany({ data: { customPrice: 0 } })
      const response = await enroll()
      expect(response.status).toBe(201)
      expect(response.body.data.enrollment.status).toBe('ACTIVE')
      expect((await prisma.serviceOrder.findFirstOrThrow()).status).toBe('PAID')
    })

    it('từ chối lịch không hợp lệ với mã lỗi rõ ràng', async () => {
      const cases: [object, number, string | undefined][] = [
        [{ coachId: 'x' }, 400, undefined],
        [{ schedules: [] }, 400, 'SCHEDULE_REQUIRED'],
        [{ privateCourseId: 999_999 }, 404, 'PRIVATE_COURSE_UNAVAILABLE'],
        [{ coachId: 999_999 }, 400, 'COACH_NOT_ASSIGNED'],
        [{ startDate: '2030-02-31' }, 400, 'INVALID_START_DATE'],
        [{ startDate: 'hôm nay' }, 400, 'INVALID_START_DATE'],
        [{ schedules: [slot({ dayOfWeek: 7 })] }, 400, 'INVALID_DAY_OF_WEEK'],
        [{ schedules: [slot({ roomId: 0 })] }, 400, 'INVALID_ROOM_ID'],
        [{ schedules: [slot({ startTime: '9h' })] }, 400, 'INVALID_SCHEDULE_TIME'],
        [{ schedules: [slot({ startTime: '23:30' })] }, 400, 'INVALID_SESSION_DURATION'],
        [{ schedules: [slot(), slot({ startTime: '09:30' })] }, 409, 'SCHEDULE_CONFLICT'],
        [{ schedules: [slot({ roomId: 999_999 })] }, 409, 'ROOM_UNAVAILABLE'],
        [{ schedules: [slot({ startTime: '06:00' })] }, 409, 'COACH_UNAVAILABLE'],
      ]
      for (const [body, status, code] of cases) {
        const response = await enroll(body)
        expect([response.status, response.body.code], JSON.stringify(body)).toEqual([status, code])
      }
      expect(await prisma.serviceOrder.count()).toBe(0)
    })

    it('không bán khóa đang mở nhưng có dữ liệu hỏng', async () => {
      await prisma.privateCourse.update({ where: { id: s.course.id }, data: { validityDays: 0 } })
      expect((await enroll()).body.code).toBe('INVALID_COURSE')
    })
  })

  describe('đăng ký theo ca', () => {
    const start = day(7)
    const booking = (extra: object = {}) => ({
      coachId: s.coach.id, startDate: text(start),
      schedules: [{ dayOfWeek: start.getUTCDay(), shiftCode: 'S2' }], ...extra,
    })
    const preview = (body: object = {}) => call('post', `/${s.course.id}/enroll/preview`, s.member.auth, booking(body))
    const enroll = (body: object = {}, auth = s.member.auth) => call('post', `/${s.course.id}/enroll`, auth, booking(body))

    it('xem trước đủ số buổi và đặt được đúng lịch đó, sau đó không đăng ký trùng', async () => {
      const previewed = await preview()
      expect(previewed.status).toBe(200)
      expect(previewed.body.data.occurrences).toHaveLength(12)
      expect(previewed.body.data.occurrences[0].startsAt).toBe(at(start, '09:00').toISOString())
      expect(await prisma.privateCourseEnrollment.count()).toBe(0)

      const booked = await enroll()
      expect(booked.status).toBe(201)
      expect(booked.body.data.enrollment.status).toBe('PENDING_PAYMENT')
      expect((await enroll()).body.code).toBe('ENROLLMENT_EXISTS')

      const other = await createMember()
      expect((await enroll({}, other.auth)).body.code).toBe('SCHEDULE_CONFLICT')
      // Đơn quá hạn thanh toán không còn giữ chỗ
      await prisma.serviceOrder.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
      expect((await enroll({}, other.auth)).status).toBe(201)
    })

    it('giá 0 đồng thì kích hoạt ngay', async () => {
      await prisma.coachPrivateCourse.updateMany({ data: { customPrice: 0 } })
      expect((await enroll()).body.data.enrollment.status).toBe('ACTIVE')
    })

    it('tự chọn phòng khác khi phòng đầu đã bận, và báo hết phòng khi không còn', async () => {
      const otherCoach = await createCoach()
      const busyClass = await createGroupClass({ sportId: s.sport.id, coachId: otherCoach.id })
      await prisma.classSession.create({ data: { classId: busyClass.id, roomId: s.room.id, startsAt: at(start, '09:00'), endsAt: at(start, '10:30') } })
      expect((await preview()).body.code).toBe('ROOM_UNAVAILABLE')
      const spare = await createRoom()
      expect((await preview()).body.data.occurrences[0].roomId).toBe(spare.id)
    })

    it('tính cả buổi 1-1 đã dời: giờ mới bị chiếm, giờ cũ được trả lại', async () => {
      const other = await createMember()
      const { schedule } = await activeEnrollment(s, start, other.id)
      // Dời mọi buổi 09:00 sang 13:30 (ca S4) cùng ngày
      await prisma.privateCourseScheduleException.createMany({
        data: Array.from({ length: 14 }, (_, week) => {
          const sessionDate = new Date(start.getTime() + week * 7 * DAY)
          return {
            scheduleId: schedule.id, sessionDate, action: 'RESCHEDULED' as const, reason: 'Dời ca',
            rescheduledStartsAt: at(sessionDate, '13:30'), rescheduledEndsAt: at(sessionDate, '14:30'),
          }
        }),
      })
      expect((await preview()).status).toBe(200)
      expect((await preview({ schedules: [{ dayOfWeek: start.getUTCDay(), shiftCode: 'S4' }] })).body.code).toBe('SCHEDULE_CONFLICT')
    })

    it('từ chối ca không hợp lệ với mã lỗi rõ ràng', async () => {
      const slot = { dayOfWeek: start.getUTCDay(), shiftCode: 'S2' }
      const cases: [object, number, string | undefined][] = [
        [{ coachId: null }, 400, undefined],
        [{ schedules: [{ dayOfWeek: 1 }] }, 400, undefined],
        [{ schedules: [] }, 400, 'SCHEDULE_REQUIRED'],
        [{ startDate: text(day(-1)) }, 400, 'INVALID_START_DATE'],
        [{ startDate: '01/01/2030' }, 400, 'INVALID_START_DATE'],
        [{ schedules: [{ ...slot, shiftCode: 'S9' }] }, 400, 'INVALID_SHIFT'],
        [{ schedules: [slot, slot] }, 400, 'DUPLICATE_SHIFT'],
        [{ coachId: 999_999 }, 409, 'COACH_NOT_ASSIGNED'],
      ]
      for (const [body, status, code] of cases) {
        const response = await preview(body)
        expect([response.status, response.body.code], JSON.stringify(body)).toEqual([status, code])
      }
      expect((await enroll({ schedules: [{ dayOfWeek: 'x', shiftCode: 'S2' }] })).status).toBe(400)
    })

    it('báo lỗi khi khóa, số buổi, Coach hoặc phòng không đáp ứng', async () => {
      const setCourse = (data: object) => prisma.privateCourse.update({ where: { id: s.course.id }, data })
      await prisma.room.updateMany({ data: { status: 'MAINTENANCE' } })
      expect((await preview()).body.code).toBe('ROOM_UNAVAILABLE')
      await prisma.room.updateMany({ data: { status: 'AVAILABLE' } })
      await prisma.coachAvailability.updateMany({ data: { startTime: time('12:00') } })
      expect((await preview()).body.code).toBe('COACH_UNAVAILABLE')
      await setCourse({ validityDays: 10 })
      expect((await preview()).body.code).toBe('INSUFFICIENT_SESSIONS')
      await setCourse({ sessionDurationMinutes: 120 })
      expect((await preview()).body.code).toBe('INVALID_COURSE')
      await setCourse({ status: 'INACTIVE' })
      expect((await preview()).status).toBe(404)
    })
  })

  describe('thêm lịch cố định', () => {
    const add = (enrollmentId: number | string, body: object = {}, auth = s.member.auth) =>
      call('post', `/enrollments/${enrollmentId}/schedules`, auth, {
        dayOfWeek: day(8).getUTCDay(), startTime: '14:00', endTime: '15:00',
        effectiveFrom: text(day(1)), effectiveTo: text(day(30)), roomId: s.room.id, ...body,
      })

    it('thêm được lịch mới cho đăng ký đang học', async () => {
      const { enrollment } = await activeEnrollment(s)
      const response = await add(enrollment.id)
      expect(response.status).toBe(201)
      expect(await prisma.privateCourseSchedule.count({ where: { enrollmentId: enrollment.id } })).toBe(2)
    })

    it('lưu giờ học đúng giờ trung tâm như lúc đăng ký', async () => {
      const { enrollment } = await activeEnrollment(s)
      const response = await add(enrollment.id)
      const saved = await prisma.privateCourseSchedule.findUniqueOrThrow({ where: { id: response.body.data.id } })
      expect(saved.startTime).toEqual(time('14:00'))
      expect(saved.endTime).toEqual(time('15:00'))
    })

    it('chỉ chủ đăng ký đang hoạt động mới thêm được lịch', async () => {
      const { enrollment } = await activeEnrollment(s)
      const other = await createMember()
      expect((await add('abc')).status).toBe(400)
      expect((await add(999_999)).status).toBe(404)
      expect((await add(enrollment.id, {}, other.auth)).status).toBe(403)
      await prisma.privateCourseEnrollment.update({ where: { id: enrollment.id }, data: { status: 'COMPLETED' } })
      expect((await add(enrollment.id)).body.code).toBe('ENROLLMENT_NOT_ACTIVE')
    })

    it('từ chối lịch sai hoặc bị trùng', async () => {
      const { enrollment, first } = await activeEnrollment(s)
      const cases: [object, number, string][] = [
        [{ dayOfWeek: 9 }, 400, 'INVALID_DAY_OF_WEEK'],
        [{ startTime: '16:00' }, 400, 'INVALID_TIME_RANGE'],
        [{ startTime: '25:00' }, 400, 'INVALID_SCHEDULE_TIME'],
        [{ effectiveFrom: text(day(31)) }, 400, 'INVALID_DATE_RANGE'],
        [{ effectiveTo: text(day(400)) }, 409, 'SCHEDULE_OUTSIDE_ENROLLMENT'],
        [{ roomId: 999_999 }, 409, 'ROOM_UNAVAILABLE'],
        [{ startTime: '05:00', endTime: '06:00' }, 409, 'COACH_UNAVAILABLE'],
        [{ effectiveTo: text(day(1)), dayOfWeek: day(3).getUTCDay() }, 400, 'NO_RECURRENCE_OCCURRENCES'],
        [{ dayOfWeek: first.getUTCDay(), startTime: '09:30', endTime: '10:30' }, 409, 'SCHEDULE_CONFLICT'],
      ]
      for (const [body, status, code] of cases) {
        const response = await add(enrollment.id, body)
        expect([response.status, response.body.code], JSON.stringify(body)).toEqual([status, code])
      }
      await groupSession(s, at(day(8), '14:30'), at(day(8), '15:30'))
      expect((await add(enrollment.id)).body.code).toBe('SCHEDULE_CONFLICT')
    })
  })

  describe('hủy hoặc dời một buổi', () => {
    const change = (a: Active, body: object, date = text(a.first), auth = s.member.auth) =>
      call('patch', `/enrollments/${a.enrollment.id}/schedules/${a.schedule.id}/occurrences/${date}`, auth, { reason: 'Bận việc', ...body })
    const move = (a: Active, date: Date, clock: string, extra: object = {}) =>
      change(a, { action: 'RESCHEDULED', newStartsAt: at(date, clock).toISOString(), ...extra })

    it('hủy buổi, báo cho Coach và không hủy lần hai', async () => {
      const a = await activeEnrollment(s)
      expect((await change(a, { action: 'CANCELLED' })).body.data.action).toBe('CANCELLED')
      expect(await prisma.notification.count({ where: { userId: s.coach.id } })).toBe(1)
      expect((await change(a, { action: 'CANCELLED' })).body.code).toBe('OCCURRENCE_ALREADY_CHANGED')
    })

    it('dời buổi sang giờ và phòng mới, giữ nguyên thời lượng', async () => {
      const a = await activeEnrollment(s)
      const room = await createRoom()
      const response = await move(a, day(8), '15:00', { newRoomId: room.id })
      expect(response.status).toBe(200)
      expect(response.body.data).toMatchObject({
        newRoomId: room.id,
        rescheduledStartsAt: at(day(8), '15:00').toISOString(),
        rescheduledEndsAt: at(day(8), '16:00').toISOString(),
      })
    })

    it('dời trong cùng ngày không bị coi là trùng với chính buổi đó', async () => {
      const a = await activeEnrollment(s)
      expect((await move(a, a.first, '09:30')).status).toBe(200)
    })

    it('kiểm tra quyền, ngày và trạng thái', async () => {
      const a = await activeEnrollment(s)
      const other = await createMember()
      expect((await change(a, { action: 'XOA' })).body.code).toBe('INVALID_OCCURRENCE_ACTION')
      expect((await change(a, { action: 'CANCELLED', reason: ' ' })).body.code).toBe('OCCURRENCE_REASON_REQUIRED')
      expect((await change(a, { action: 'CANCELLED' }, 'sai-ngay')).body.code).toBe('INVALID_SESSION_DATE')
      expect((await change(a, { action: 'CANCELLED' }, text(day(8)))).body.code).toBe('SESSION_DATE_OUT_OF_RANGE')
      expect((await change(a, { action: 'CANCELLED' }, text(a.first), other.auth)).status).toBe(403)
      const missing = { ...a, schedule: { ...a.schedule, id: 999_999 } }
      expect((await change(missing, { action: 'CANCELLED' })).status).toBe(404)

      await prisma.privateCourseAttendance.create({
        data: { scheduleId: a.schedule.id, sessionDate: a.first, startsAt: at(a.first, '09:00'), endsAt: at(a.first, '10:00'), markedById: s.coach.id },
      })
      expect((await change(a, { action: 'CANCELLED' })).body.code).toBe('OCCURRENCE_ALREADY_COMPLETED')
      await prisma.privateCourseEnrollment.update({ where: { id: a.enrollment.id }, data: { status: 'EXPIRED' } })
      expect((await change(a, { action: 'CANCELLED' })).body.code).toBe('ENROLLMENT_NOT_ACTIVE')
    })

    it('không cho hủy khi còn dưới 24 giờ', async () => {
      const a = await activeEnrollment(s, day(0))
      expect((await change(a, { action: 'CANCELLED' })).body.code).toBe('PRIVATE_SESSION_CANCELLATION_CUTOFF')
    })

    it('từ chối giờ mới không hợp lệ', async () => {
      const a = await activeEnrollment(s)
      expect((await change(a, { action: 'RESCHEDULED', newStartsAt: 'x' })).body.code).toBe('INVALID_SESSION_TIME')
      expect((await move(a, day(8), '15:00', { newRoomId: -1 })).body.code).toBe('INVALID_ROOM_ID')
      expect((await move(a, day(8), '15:00', { newRoomId: 999_999 })).body.code).toBe('ROOM_UNAVAILABLE')
      expect((await move(a, day(-1), '15:00')).body.code).toBe('RESCHEDULE_OUTSIDE_ENROLLMENT')
      expect((await move(a, day(200), '15:00')).body.code).toBe('RESCHEDULE_OUTSIDE_ENROLLMENT')
      expect((await move(a, day(8), '22:00')).body.code).toBe('COACH_UNAVAILABLE')
    })

    it('không dời vào giờ đã có lớp nhóm, lịch cố định hoặc buổi dời khác', async () => {
      const a = await activeEnrollment(s)
      const other = await createMember()
      const b = await activeEnrollment(s, day(9), other.id)
      expect((await move(a, day(9), '09:30')).body.code).toBe('SCHEDULE_CONFLICT')

      // Buổi của B được dời từ ngày 9 sang 17:00 ngày 10: giờ cũ trống, giờ mới bận
      await prisma.privateCourseScheduleException.create({
        data: {
          scheduleId: b.schedule.id, sessionDate: b.first, action: 'RESCHEDULED', reason: 'Dời',
          rescheduledStartsAt: at(day(10), '17:00'), rescheduledEndsAt: at(day(10), '18:00'),
        },
      })
      expect((await move(a, day(10), '17:30')).body.code).toBe('SCHEDULE_CONFLICT')
      const groupClass = await groupSession(s, at(day(11), '15:00'), at(day(11), '16:00'))
      await createRegistration({ memberId: s.member.id, classId: groupClass.id })
      expect((await move(a, day(11), '15:30')).body.code).toBe('SCHEDULE_CONFLICT')
      expect((await move(a, day(9), '09:30')).status).toBe(200)
    })
  })

  it('mỗi vai trò chỉ xem được đăng ký của mình', async () => {
    const { enrollment } = await activeEnrollment(s)
    const desk = await createReceptionist()
    const listFor = async (auth: string) => ((await call('get', '/enrollments', auth)).body.data as { id: number }[]).map((item) => item.id)
    for (const user of [s.member, s.coach, s.manager, desk]) {
      expect(await listFor(user.auth)).toEqual([enrollment.id])
      expect((await call('get', `/enrollments/${enrollment.id}`, user.auth)).body.data.completedSessions).toBe(0)
    }
    for (const user of [await createMember(), await createCoach()]) {
      expect(await listFor(user.auth)).toEqual([])
      expect((await call('get', `/enrollments/${enrollment.id}`, user.auth)).status).toBe(403)
    }
    expect((await call('get', '/enrollments/999999', s.member.auth)).status).toBe(404)
    await expect(service.getEnrollments(1, 'GUEST')).rejects.toMatchObject({ status: 403 })
    await expect(service.getEnrollment(enrollment.id, 1, 'GUEST')).rejects.toMatchObject({ status: 403 })
  })

  describe('ghi nhận và đối chiếu buổi học', () => {
    const record = (a: Active, date: unknown = text(a.first), auth = s.coach.auth) =>
      call('post', `/enrollments/${a.enrollment.id}/schedules/${a.schedule.id}/attendance`, auth, { sessionDate: date })
    const enrollmentOf = (a: Active) => prisma.privateCourseEnrollment.findUniqueOrThrow({ where: { id: a.enrollment.id } })
    const setRemaining = (a: Active, remainingSessions: number) =>
      prisma.privateCourseEnrollment.update({ where: { id: a.enrollment.id }, data: { remainingSessions } })

    it('Coach ghi nhận, hội viên xác nhận thì mới trừ buổi và chỉ trừ một lần', async () => {
      const a = await activeEnrollment(s, day(-2))
      expect((await record(a)).body.data).toMatchObject({ alreadyRecorded: false, remainingSessions: 12 })
      expect((await record(a)).body.data.alreadyRecorded).toBe(true)

      const pending = await call('get', '/attendances/pending', s.member.auth)
      expect(pending.body).toHaveLength(1)
      const id = pending.body[0].id as number
      const other = await createMember()
      expect((await call('post', `/attendances/${id}/confirm`, other.auth)).status).toBe(404)
      expect((await call('post', `/attendances/${id}/confirm`, s.member.auth)).body.remainingSessions).toBe(11)
      expect((await call('post', `/attendances/${id}/confirm`, s.member.auth)).body.code).toBe('ATTENDANCE_ALREADY_PROCESSED')
      expect((await enrollmentOf(a)).remainingSessions).toBe(11)
    })

    it('xác nhận buổi cuối cùng thì khóa hoàn tất', async () => {
      const a = await activeEnrollment(s, day(-2))
      await setRemaining(a, 1)
      const { attendance } = (await record(a)).body.data
      await call('post', `/attendances/${attendance.id}/confirm`, s.member.auth)
      expect(await enrollmentOf(a)).toMatchObject({ status: 'COMPLETED', remainingSessions: 0 })
    })

    it.each([['CONFIRM', 'CONFIRMED', 11], ['REJECT', 'REJECTED', 12]] as const)('quản lý xử lý khiếu nại: %s', async (decision, status, left) => {
      const a = await activeEnrollment(s, day(-2))
      const { attendance } = (await record(a)).body.data
      const path = `/attendances/${attendance.id}`
      const other = await createMember()
      expect((await call('post', `${path}/dispute`, other.auth, { reason: 'Không phải của tôi' })).status).toBe(404)
      expect((await call('post', `${path}/dispute`, s.member.auth, { reason: 'x' })).status).toBe(400)
      expect((await call('post', `${path}/dispute`, s.member.auth, { reason: 'Coach không đến' })).body.status).toBe('DISPUTED')
      expect((await call('get', '/attendances/disputes', s.manager.auth)).body[0].disputeReason).toBe('Coach không đến')

      const resolution = { decision, note: 'Đã xem camera' }
      expect((await call('post', `${path}/resolve`, s.manager.auth, resolution)).body.status).toBe(status)
      expect((await enrollmentOf(a)).remainingSessions).toBe(left)
      expect((await call('get', '/attendances/disputes?status=RESOLVED', s.manager.auth)).body[0].resolutionNote).toBe('Đã xem camera')
      expect((await call('post', '/attendances/999999/resolve', s.manager.auth, resolution)).status).toBe(404)
    })

    it('tự xác nhận sau 48 giờ; buổi lỗi không làm hỏng các buổi khác', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const a = await activeEnrollment(s, day(-2))
      const other = await createMember()
      const b = await activeEnrollment(s, day(-3), other.id)
      await record(a)
      await record(b)
      expect(await autoConfirmOverdue()).toEqual({ confirmed: 0 })
      await setRemaining(b, 0)
      expect(await autoConfirmOverdue(new Date(Date.now() + 3 * DAY))).toEqual({ confirmed: 1 })
      expect((await enrollmentOf(a)).remainingSessions).toBe(11)
      expect((await enrollmentOf(b)).remainingSessions).toBe(0)
      log.mockRestore()
    })

    it('từ chối ghi nhận sai ngày, sai người hoặc buổi chưa diễn ra', async () => {
      const a = await activeEnrollment(s, day(-2))
      const otherCoach = await createCoach()
      expect((await record(a, 5)).status).toBe(400)
      expect((await record(a, '1/1/2030')).body.code).toBe('INVALID_SESSION_DATE')
      expect((await record(a, '2030-02-31')).body.code).toBe('INVALID_SESSION_DATE')
      expect((await record(a, text(day(-1)))).body.code).toBe('SESSION_DATE_OUT_OF_RANGE')
      expect((await record(a, text(day(5)))).body.code).toBe('SESSION_NOT_COMPLETED')
      expect((await record(a, text(a.first), otherCoach.auth)).status).toBe(403)
      expect((await record({ ...a, schedule: { ...a.schedule, id: 999_999 } })).status).toBe(404)
      await setRemaining(a, 0)
      expect((await record(a)).body.code).toBe('NO_SESSIONS_REMAINING')
    })

    it('buổi chờ xác nhận đã giữ chỗ nên không ghi nhận vượt số buổi còn lại', async () => {
      const a = await activeEnrollment(s, day(-2))
      await prisma.privateCourseEnrollment.update({ where: { id: a.enrollment.id }, data: { remainingSessions: 1, startDate: day(-30) } })
      await prisma.privateCourseSchedule.update({ where: { id: a.schedule.id }, data: { effectiveFrom: day(-30) } })
      expect((await record(a)).status).toBe(200)
      expect((await record(a, text(day(-9)))).body.code).toBe('NO_SESSIONS_REMAINING')
      expect(await prisma.privateCourseAttendance.count()).toBe(1)
    })

    it('không ghi nhận buổi đã hủy; buổi đã dời thì ghi theo giờ mới', async () => {
      const a = await activeEnrollment(s, day(-2))
      const where = { scheduleId_sessionDate: { scheduleId: a.schedule.id, sessionDate: a.first } }
      await prisma.privateCourseScheduleException.create({ data: { scheduleId: a.schedule.id, sessionDate: a.first, action: 'CANCELLED', reason: 'Ốm' } })
      expect((await record(a)).body.code).toBe('OCCURRENCE_CANCELLED')
      const rescheduledStartsAt = at(day(-1), '15:00')
      await prisma.privateCourseScheduleException.update({
        where, data: { action: 'RESCHEDULED', rescheduledStartsAt, rescheduledEndsAt: at(day(-1), '16:00') },
      })
      expect((await record(a)).body.data.attendance.startsAt).toBe(rescheduledStartsAt.toISOString())
    })
  })
})
