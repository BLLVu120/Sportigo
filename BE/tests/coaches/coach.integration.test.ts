import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { at, day, text, time } from '../support/center-dates.js'
import { hasTestDatabase } from '../support/test-database.js'
import {
  createCoach,
  createEnrollment,
  createGroupClass,
  createManager,
  createMember,
  createPrivateCourse,
  createRoom,
  createSport,
  resetDatabase,
} from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createCoach>>
type Method = 'get' | 'post' | 'put' | 'delete'

describe.skipIf(!hasTestDatabase)('Coach API', () => {
  let manager: User
  let coach: User
  let sport: Awaited<ReturnType<typeof createSport>>
  const call = (method: Method, path: string, body?: object, auth = manager.auth) =>
    request(app)[method](`/api/coaches${path}`).set('Authorization', auth).send(body)

  beforeEach(async () => {
    await resetDatabase()
    manager = await createManager()
    coach = await createCoach()
    sport = await createSport()
  })
  afterAll(() => prisma.$disconnect())

  it('gán và gỡ chuyên môn, danh sách lọc theo môn cập nhật theo', async () => {
    const listed = async (query = '') => ((await call('get', query)).body.data as { id: number }[]).map((item) => item.id)
    expect(await listed(`?sportId=${sport.id}`)).toEqual([])
    expect((await call('post', `/${coach.id}/sports`, { sportId: sport.id })).status).toBe(201)
    expect(await listed(`?sportId=${sport.id}`)).toEqual([coach.id])
    expect(await listed('?status=ACTIVE')).toEqual([coach.id])
    expect((await call('get', `/${coach.id}/sports`)).body.data[0].id).toBe(sport.id)

    expect((await call('delete', `/${coach.id}/sports/${sport.id}`)).body.data.removed).toBe(true)
    expect((await call('delete', `/${coach.id}/sports/${sport.id}`)).status).toBe(404)
    expect(await prisma.auditLog.count({ where: { entityType: 'COACH_SPORT' } })).toBe(2)
  })

  it('từ chối bộ lọc, Coach hoặc môn không hợp lệ', async () => {
    const stopped = await createSport(false)
    expect((await call('get', '?status=INACTIVE')).body.code).toBe('INVALID_COACH_STATUS')
    expect((await call('get', '?sportId=-1')).body.code).toBe('INVALID_SPORT_ID')
    expect((await call('get', '/999999/sports')).status).toBe(404)
    expect((await call('post', '/999999/sports', { sportId: sport.id })).status).toBe(404)
    expect((await call('post', `/${coach.id}/sports`, { sportId: stopped.id })).body.code).toBe('SPORT_INACTIVE')
  })

  describe('lịch khả dụng', () => {
    const slot = (extra: object = {}) => ({ dayOfWeek: 1, startTime: '08:00', endTime: '10:00', effectiveFrom: text(day(0)), ...extra })

    it('thêm, sửa, ngừng và không cho chồng giờ', async () => {
      const path = `/${coach.id}/availability`
      const created = await call('post', path, slot({ effectiveTo: text(day(30)) }))
      expect(created.status).toBe(201)
      const id = created.body.data.id as number
      expect((await call('post', path, slot({ startTime: '09:00', endTime: '11:00' }))).body.code).toBe('AVAILABILITY_CONFLICT')

      const updated = await call('put', `${path}/${id}`, slot({ endTime: '11:30', effectiveTo: null }))
      expect(updated.body.data).toMatchObject({ endTime: time('11:30').toISOString(), effectiveTo: null })
      expect((await call('delete', `${path}/${id}`)).body.data.status).toBe('UNAVAILABLE')
      expect((await call('delete', `${path}/${id}`)).body.code).toBe('AVAILABILITY_ALREADY_INACTIVE')
      expect((await call('get', path)).body.data).toHaveLength(1)
      expect((await call('put', `${path}/999999`, slot())).status).toBe(404)
      expect((await call('delete', `${path}/999999`)).status).toBe(404)
    })

    it('kiểm tra dữ liệu đầu vào', async () => {
      const cases: [object, string][] = [
        [{ dayOfWeek: 7 }, 'INVALID_DAY_OF_WEEK'],
        [{ startTime: '8h' }, 'INVALID_AVAILABILITY_TIME'],
        [{ startTime: '12:00' }, 'INVALID_TIME_RANGE'],
        [{ effectiveFrom: '1/1/2030' }, 'INVALID_EFFECTIVE_DATE_RANGE'],
        [{ effectiveTo: text(day(-5)) }, 'INVALID_EFFECTIVE_DATE_RANGE'],
      ]
      for (const [extra, code] of cases) {
        const response = await call('post', `/${coach.id}/availability`, slot(extra))
        expect([response.status, response.body.code], JSON.stringify(extra)).toEqual([400, code])
      }
      expect((await call('post', '/999999/availability', slot())).status).toBe(404)
    })
  })

  describe('lịch dạy', () => {
    const schedule = (from: Date, to: Date, auth?: string) => call('get', `/${coach.id}/schedule?from=${text(from)}&to=${text(to)}`, undefined, auth)

    it('gộp lớp nhóm và 1-1; buổi dời sang tuần khác chỉ hiện ở ngày mới', async () => {
      const member = await createMember()
      const room = await createRoom()
      const groupClass = await createGroupClass({ sportId: sport.id, coachId: coach.id })
      await prisma.classSession.create({ data: { classId: groupClass.id, roomId: room.id, startsAt: at(day(8), '15:00'), endsAt: at(day(8), '16:30') } })
      const course = await createPrivateCourse({ sportId: sport.id })
      const enrollment = await createEnrollment({ memberId: member.id, coachId: coach.id, privateCourseId: course.id })
      const recurring = await prisma.privateCourseSchedule.create({
        data: {
          enrollmentId: enrollment.id, roomId: room.id, dayOfWeek: day(7).getUTCDay(), startTime: time('09:00'), endTime: time('10:00'),
          effectiveFrom: enrollment.startDate, effectiveTo: enrollment.expiryDate,
        },
      })
      // Buổi ngày 14 được dời về ngày 9
      await prisma.privateCourseScheduleException.create({
        data: { scheduleId: recurring.id, sessionDate: day(14), action: 'RESCHEDULED', reason: 'Dời', rescheduledStartsAt: at(day(9), '18:00'), rescheduledEndsAt: at(day(9), '19:00') },
      })
      const week = await schedule(day(7), day(10))
      expect(week.body.data.map((item: { type: string; startsAt: string }) => [item.type, item.startsAt])).toEqual([
        ['PRIVATE_COURSE', at(day(7), '09:00').toISOString()],
        ['GROUP_CLASS', at(day(8), '15:00').toISOString()],
        ['PRIVATE_COURSE', at(day(9), '18:00').toISOString()],
      ])
      expect((await schedule(day(13), day(15))).body.data).toEqual([])
    })

    it('Coach chỉ xem lịch của mình và phải truyền khoảng ngày hợp lệ', async () => {
      const other = await createCoach()
      expect((await schedule(day(0), day(7), coach.auth)).status).toBe(200)
      expect((await schedule(day(0), day(7), other.auth)).status).toBe(403)
      expect((await call('get', `/${coach.id}/schedule`)).status).toBe(400)
      expect((await schedule(day(7), day(0))).body.code).toBe('INVALID_SCHEDULE_RANGE')
      expect((await call('get', `/${coach.id}/schedule?from=x&to=y`)).body.code).toBe('INVALID_SCHEDULE_RANGE')
      expect((await schedule(day(0), day(120))).body.code).toBe('SCHEDULE_RANGE_TOO_LARGE')
      expect((await call('get', `/999999/schedule?from=${text(day(0))}&to=${text(day(1))}`)).status).toBe(404)
    })
  })
})
