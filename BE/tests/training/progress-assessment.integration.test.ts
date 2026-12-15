import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { at, day, text, time } from '../support/center-dates.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createClassScenario, createEnrollment, createPrivateCourse, createWorkoutPlan, HOUR, resetDatabase } from './fixtures.js'

// Đánh giá tiến độ qua API với dữ liệu thật: một buổi lớp nhóm và một buổi 1-1 đã học xong
describe.skipIf(!hasTestDatabase)('API đánh giá tiến độ', () => {
  let scenario: Awaited<ReturnType<typeof createClassScenario>>
  let metricId: number
  let privateAttendanceId: number
  let enrollmentId: number
  let sessionId: number
  let itemIds: number[]
  const sessionDay = day(-2)

  const member = () => scenario.members[0]!
  const post = (body: object, auth = scenario.coach.auth) => request(app).post('/api/progress-assessments').set('Authorization', auth)
    .send({ memberId: member().id, coachComment: 'Tiến bộ tốt', metricValues: [{ definitionId: metricId, value: 80 }], ...body })
  const assessable = async (path = '/api/progress-assessments/assessable-sessions') => (await request(app).get(`${path}?memberId=${member().id}`).set('Authorization', scenario.coach.auth)).body as { type: string; id: number; completedPlanItems: { id: number }[]; metricDefinitions: object[] }[]

  beforeAll(async () => {
    await resetDatabase()
    scenario = await createClassScenario()
    const { sport, coach, room, groupClass, registrations } = scenario
    metricId = (await prisma.assessmentMetricDefinition.create({ data: { sportId: sport.id, code: 'suc-ben', name: 'Sức bền', unit: 'điểm', minValue: 0, maxValue: 100, direction: 'HIGHER_IS_BETTER', isRequired: true } })).id

    const session = await prisma.classSession.create({ data: { classId: groupClass.id, roomId: room.id, startsAt: at(sessionDay, '09:00'), endsAt: at(sessionDay, '10:00'), status: 'COMPLETED' } })
    sessionId = session.id
    await prisma.sessionAttendance.create({ data: { registrationId: registrations[0]!.id, classSessionId: session.id, status: 'PRESENT', markedById: coach.id } })

    const enrollment = await createEnrollment({ memberId: member().id, coachId: coach.id, privateCourseId: (await createPrivateCourse({ sportId: sport.id })).id })
    enrollmentId = enrollment.id
    const schedule = await prisma.privateCourseSchedule.create({ data: { enrollmentId, roomId: room.id, dayOfWeek: sessionDay.getUTCDay(), startTime: time('14:00'), endTime: time('15:00'), effectiveFrom: day(-7), effectiveTo: day(30) } })
    privateAttendanceId = (await prisma.privateCourseAttendance.create({ data: { scheduleId: schedule.id, sessionDate: sessionDay, startsAt: at(sessionDay, '14:00'), endsAt: at(sessionDay, '15:00'), completedAt: at(sessionDay, '15:00'), markedById: coach.id, status: 'CONFIRMED' } })).id
    const plan = await createWorkoutPlan({ sportId: sport.id, createdById: coach.id, itemCount: 3 })
    itemIds = (await prisma.workoutPlanItem.findMany({ where: { workoutPlanId: plan.id }, orderBy: { itemOrder: 'asc' } })).map((item) => item.id)
    await prisma.planPrivateEnrollment.create({ data: { enrollmentId, workoutPlanId: plan.id, assignedById: coach.id } })
  })
  afterAll(() => prisma.$disconnect())

  it('liệt kê buổi có thể đánh giá kèm chỉ số và nội dung giáo án còn lại', async () => {
    const items = await assessable()
    expect(items.map((item) => [item.type, item.id])).toEqual([['PRIVATE_COURSE', privateAttendanceId], ['GROUP_CLASS', sessionId]])
    expect(items[0]!.completedPlanItems.map((item) => item.id)).toEqual(itemIds)
    expect(items.every((item) => item.metricDefinitions.length === 1)).toBe(true)
    expect(await assessable('/api/coaches/me/assessable-sessions')).toEqual(items)
  })

  it('từ chối ngữ cảnh sai, ngày đánh giá tiếp theo không hợp lệ và bài tập ngoài giáo án', async () => {
    const codeOf = async (body: object, auth?: string) => (await post(body, auth)).body.code as string
    const session = { privateCourseAttendanceId: privateAttendanceId, privateEnrollmentId: enrollmentId }
    expect(await codeOf({ ...session, memberId: scenario.members[1]!.id })).toBe('SESSION_NOT_ASSESSABLE')
    expect(await codeOf(session, scenario.otherCoach.auth)).toBe('SESSION_NOT_ASSESSABLE')
    expect(await codeOf({ ...session, privateEnrollmentId: 999999 })).toBe('ASSESSMENT_CONTEXT_INVALID')
    expect(await codeOf({ ...session, classRegistrationId: scenario.registrations[0]!.id })).toBe('ASSESSMENT_CONTEXT_INVALID')
    expect(await codeOf({ ...session, completedWorkoutPlanItemIds: [999999] })).toBe('PLAN_ITEM_INVALID')
    expect(await codeOf({ ...session, nextAssessmentDate: text(sessionDay) })).toBe('NEXT_ASSESSMENT_DATE_INVALID')
    expect(await codeOf({ ...session, assessmentDate: text(day(-1)) })).toBe('ASSESSMENT_DATE_MISMATCH')
    expect(await codeOf({ ...session, nextAssessmentDate: text(day(-5)), assessmentDate: text(sessionDay) })).toBe('VALIDATION_ERROR')
    expect(await codeOf({ classSessionId: sessionId, completedWorkoutPlanItemIds: itemIds })).toBe('VALIDATION_ERROR')
    expect(await codeOf({ classSessionId: sessionId, classRegistrationId: 999999 })).toBe('ASSESSMENT_CONTEXT_INVALID')
    expect(await codeOf({ classSessionId: sessionId, privateEnrollmentId: enrollmentId })).toBe('ASSESSMENT_CONTEXT_INVALID')
    expect(await codeOf({ classSessionId: scenario.sessions.ongoing.id })).toBe('SESSION_NOT_ASSESSABLE')
    expect(await codeOf({ classSessionId: sessionId, metricValues: [{ definitionId: metricId, value: 1 }, { definitionId: metricId, value: 2 }] })).toBe('METRIC_DUPLICATED')
    expect(await prisma.progressAssessment.count()).toBe(0)
  })

  it('đánh giá buổi 1-1 ghi nhận bài tập đã hoàn thành, không đánh giá lần hai', async () => {
    const body = { privateCourseAttendanceId: privateAttendanceId, privateEnrollmentId: enrollmentId, completedWorkoutPlanItemIds: [itemIds[0], itemIds[0], itemIds[1]], nextAssessmentDate: text(day(20)) }
    const created = await post(body)
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ assessmentDate: text(sessionDay), context: { type: 'PRIVATE_COURSE', privateEnrollmentId: enrollmentId }, session: { type: 'PRIVATE_COURSE' }, metrics: { 'Sức bền': 80 } })
    expect(await prisma.workoutPlanItemCompletion.count()).toBe(2)
    expect((await post(body)).body.code).toBe('SESSION_ALREADY_ASSESSED')
    expect(await assessable()).toMatchObject([{ type: 'GROUP_CLASS', id: sessionId }])
  })

  it('đánh giá buổi lớp nhóm; Coach khác không thấy, Manager thấy tất cả', async () => {
    expect((await post({ classSessionId: sessionId, score: 75 })).body).toMatchObject({ context: { type: 'GROUP_CLASS' }, score: '75' })
    const total = async (auth: string) => (await request(app).get(`/api/progress-assessments?memberId=${member().id}`).set('Authorization', auth)).body
    expect(JSON.stringify(await total(scenario.coach.auth))).toContain('"total":2')
    expect(JSON.stringify(await total(scenario.otherCoach.auth))).toContain('"total":0')
    expect(JSON.stringify(await total(scenario.manager.auth))).toContain('"total":2')
  })

  describe('điểm danh từng hội viên', () => {
    const check = (id: number, body: object, auth = scenario.coach.auth) => request(app).post(`/api/sessions/${id}/check-in`).set('Authorization', auth).send(body)
    const list = (id: number, auth = scenario.coach.auth) => request(app).get(`/api/sessions/${id}/attendance`).set('Authorization', auth)

    it('chỉ HLV phụ trách điểm danh cho hội viên đã xác nhận; ghi lại thì cập nhật', async () => {
      const { ongoing, future } = scenario.sessions
      const present = { memberId: member().id, status: 'PRESENT' }
      expect((await check(999999, present)).body.code).toBe('SESSION_NOT_FOUND')
      expect((await check(ongoing.id, present, scenario.otherCoach.auth)).status).toBe(403)
      expect((await check(future.id, present)).body.code).toBe('ATTENDANCE_LOCKED')
      expect((await check(ongoing.id, { ...present, memberId: scenario.pendingMember.id })).body.code).toBe('REGISTRATION_NOT_CONFIRMED')
      expect((await check(ongoing.id, present)).status).toBe(200)
      expect((await check(ongoing.id, { ...present, status: 'LATE', notes: 'Trễ 10 phút' })).status).toBe(200)

      const rows = await list(ongoing.id)
      expect(rows.body.data).toMatchObject([{ status: 'LATE', note: 'Trễ 10 phút' }])
      expect((await list(ongoing.id, scenario.otherCoach.auth)).status).toBe(403)
      expect((await list(999999)).status).toBe(404)
      expect(ongoing.startsAt.getTime()).toBeGreaterThan(Date.now() - 2 * HOUR)
    })
  })
})
