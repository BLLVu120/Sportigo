import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createPrivateCourse, createSport, resetDatabase } from '../training/fixtures.js'
import { createAccount } from './helpers.js'

const DAY = 24 * 60 * 60 * 1000

describe.skipIf(!hasTestDatabase)('E2E: khóa 1–1 từ buổi học đến xác nhận / khiếu nại', () => {
  beforeEach(resetDatabase)
  afterAll(() => prisma.$disconnect())

  async function activeEnrollment(remainingSessions = 3) {
    const member = await createAccount('MEMBER')
    const coach = await createAccount('COACH')
    const manager = await createAccount('CENTER_MANAGER')
    const sport = await createSport()
    const course = await createPrivateCourse({ sportId: sport.id })
    const enrollment = await prisma.privateCourseEnrollment.create({
      data: {
        memberId: member.id, coachId: coach.id, privateCourseId: course.id, status: 'ACTIVE',
        purchasedSessions: remainingSessions, remainingSessions, purchasedPrice: 3_000_000,
        startDate: new Date(Date.now() - 60 * DAY), expiryDate: new Date(Date.now() + 30 * DAY),
      },
    })
    const sessionDate = new Date()
    sessionDate.setUTCHours(0, 0, 0, 0)
    sessionDate.setUTCDate(sessionDate.getUTCDate() - 7)
    const room = await prisma.room.create({ data: { code: `E2E-PRIV-${enrollment.id}`, name: 'Phòng 1–1', capacity: 2 } })
    const schedule = await prisma.privateCourseSchedule.create({
      data: {
        enrollmentId: enrollment.id, roomId: room.id, dayOfWeek: sessionDate.getUTCDay(),
        startTime: new Date('1970-01-01T00:00:00.000Z'), endTime: new Date('1970-01-01T01:00:00.000Z'),
        effectiveFrom: new Date(sessionDate.getTime() - 7 * DAY), effectiveTo: new Date(sessionDate.getTime() + 30 * DAY),
        status: 'ACTIVE',
      },
    })
    return { member, coach, manager, enrollment, schedule, sessionDate: sessionDate.toISOString().slice(0, 10) }
  }

  it('HLV ghi nhận buổi → hội viên thấy chờ xác nhận → xác nhận thì trừ buổi', async () => {
    const s = await activeEnrollment()

    // Mỗi bên thấy khóa học của mình
    const memberView = await request(app).get('/api/private-courses/enrollments').set('Authorization', s.member.auth)
    expect(memberView.status).toBe(200)
    expect(JSON.stringify(memberView.body)).toContain(`"id":${s.enrollment.id}`)
    const coachView = await request(app).get(`/api/private-courses/enrollments/${s.enrollment.id}`).set('Authorization', s.coach.auth)
    expect(coachView.status).toBe(200)

    const recorded = await request(app)
      .post(`/api/private-courses/enrollments/${s.enrollment.id}/schedules/${s.schedule.id}/attendance`)
      .set('Authorization', s.coach.auth).send({ sessionDate: s.sessionDate })
    expect(recorded.status).toBe(200)

    const pending = await request(app).get('/api/private-courses/attendances/pending').set('Authorization', s.member.auth)
    expect(pending.status).toBe(200)
    const attendance = await prisma.privateCourseAttendance.findFirstOrThrow({ where: { scheduleId: s.schedule.id } })
    expect(JSON.stringify(pending.body)).toContain(`"id":${attendance.id}`)

    const confirmed = await request(app).post(`/api/private-courses/attendances/${attendance.id}/confirm`).set('Authorization', s.member.auth)
    expect(confirmed.status).toBe(200)
    expect(await prisma.privateCourseEnrollment.findUniqueOrThrow({ where: { id: s.enrollment.id } }))
      .toMatchObject({ remainingSessions: 2, status: 'ACTIVE' })

    const pendingAfter = await request(app).get('/api/private-courses/attendances/pending').set('Authorization', s.member.auth)
    expect(JSON.stringify(pendingAfter.body)).not.toContain(`"id":${attendance.id},`)
  })

  it('hội viên khiếu nại → quản lý thấy trong danh sách → chấp nhận khiếu nại thì không trừ buổi', async () => {
    const s = await activeEnrollment()
    await request(app)
      .post(`/api/private-courses/enrollments/${s.enrollment.id}/schedules/${s.schedule.id}/attendance`)
      .set('Authorization', s.coach.auth).send({ sessionDate: s.sessionDate })
    const attendance = await prisma.privateCourseAttendance.findFirstOrThrow({ where: { scheduleId: s.schedule.id } })

    const disputed = await request(app).post(`/api/private-courses/attendances/${attendance.id}/dispute`)
      .set('Authorization', s.member.auth).send({ reason: 'Hôm đó tôi không đến trung tâm' })
    expect(disputed.status).toBe(200)

    const disputes = await request(app).get('/api/private-courses/attendances/disputes').set('Authorization', s.manager.auth)
    expect(disputes.status).toBe(200)
    expect(JSON.stringify(disputes.body)).toContain('Hôm đó tôi không đến trung tâm')
    // Hội viên không xem được danh sách khiếu nại của quản lý
    expect((await request(app).get('/api/private-courses/attendances/disputes').set('Authorization', s.member.auth)).status).toBe(403)

    const resolved = await request(app).post(`/api/private-courses/attendances/${attendance.id}/resolve`)
      .set('Authorization', s.manager.auth).send({ decision: 'REJECT', note: 'HLV ghi nhầm ngày' })
    expect(resolved.status).toBe(200)
    expect(resolved.body.status).toBe('REJECTED')
    expect(await prisma.privateCourseEnrollment.findUniqueOrThrow({ where: { id: s.enrollment.id } }))
      .toMatchObject({ remainingSessions: 3 })
  })
})
