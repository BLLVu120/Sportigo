import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }))
vi.mock('../../src/modules/auth/email.service.js', async (importOriginal) => ({ ...(await importOriginal<object>()), sendEmail }))

import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createCoach, createGroupClass, createManager, createRoom, createSport, resetDatabase } from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createCoach>>
// Tháng kế tiếp theo giờ trung tâm là tháng duy nhất mở đăng ký
const now = new Date(Date.now() + 7 * 3_600_000)
const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
const MONTH = nextMonth.toISOString().slice(0, 7)
const FULL_WEEK = [1, 2, 3, 4, 5].flatMap((dayOfWeek) => ['S1', 'S2', 'S3', 'S4'].map((shiftCode) => ({ dayOfWeek, shiftCode })))

describe.skipIf(!hasTestDatabase)('API đăng ký lịch rảnh của HLV', () => {
  let manager: User
  let coach: User
  const call = (user: User, method: 'get' | 'post' | 'put', path: string, body?: object) => request(app)[method](`/api${path}`).set('Authorization', user.auth).send(body)

  beforeEach(async () => {
    await resetDatabase()
    sendEmail.mockReset()
    manager = await createManager()
    coach = await createCoach()
  })
  afterAll(() => prisma.$disconnect())

  it('HLV xem lịch tháng, chỉ nhận tháng đúng định dạng và đúng vai trò', async () => {
    const path = `/coaches/me/availability-calendar?month=${MONTH}`
    expect((await call(coach, 'get', path)).status).toBe(200)
    expect((await call(coach, 'get', '/coaches/me/availability-calendar?month=2026-13')).status).toBe(400)
    expect((await call(manager, 'get', path)).status).toBe(403)
    expect((await call(coach, 'put', `/coaches/me/availability-submissions/${MONTH}/draft`, { selections: [{ dayOfWeek: 8, shiftCode: 'S1' }] })).status).toBe(400)
  })

  it('quản lý duyệt lịch đã gửi: từ chối cần lý do, thiếu ca đã phân công thì không duyệt', async () => {
    const submission = await prisma.coachAvailabilitySubmission.create({ data: { coachId: coach.id, month: nextMonth, status: 'SUBMITTED', submittedAt: new Date(), selections: { create: FULL_WEEK } } })
    const path = `/coach-availability-submissions/${submission.id}`
    expect((await call(manager, 'get', `/coach-availability-submissions?month=${MONTH}&status=SUBMITTED&coachId=${coach.id}`)).status).toBe(200)
    expect((await call(manager, 'get', path)).body.id).toBe(submission.id)
    expect((await call(manager, 'get', '/coach-availability-submissions/999999')).status).toBe(404)
    expect((await call(manager, 'post', `${path}/review`, { decision: 'REJECT', reason: 'abc' })).status).toBe(400)

    // Buổi Chủ nhật ca S1 vừa được phân công sau khi HLV gửi lịch
    const sunday = new Date(nextMonth.getTime() + ((7 - nextMonth.getUTCDay()) % 7) * 86_400_000).toISOString().slice(0, 10)
    const groupClass = await createGroupClass({ sportId: (await createSport()).id, coachId: coach.id })
    const session = await prisma.classSession.create({ data: { classId: groupClass.id, roomId: (await createRoom()).id, startsAt: new Date(`${sunday}T07:00:00+07:00`), endsAt: new Date(`${sunday}T08:30:00+07:00`) } })
    expect((await call(manager, 'post', `${path}/review`, { decision: 'APPROVE' })).body.code).toBe('ASSIGNED_SHIFT_MISSING')
    await prisma.classSession.delete({ where: { id: session.id } })
    expect((await call(manager, 'post', `${path}/review`, { decision: 'APPROVE' })).body.status).toBe('APPROVED')
    expect(sendEmail).toHaveBeenCalledOnce()
    expect(JSON.stringify(sendEmail.mock.calls[0])).toContain('Sportigo')
  })

  it('đổi ca: ca mới phải khác ca cũ, quản lý từ chối kèm lý do', async () => {
    await prisma.coachAvailabilitySubmission.create({ data: { coachId: coach.id, month: nextMonth, status: 'APPROVED', selections: { create: FULL_WEEK.map((item, index) => ({ ...item, isAssigned: index === 0 })) } } })
    const groupClass = await createGroupClass({ sportId: (await createSport()).id, coachId: coach.id })
    const monday = new Date(nextMonth.getTime() + ((8 - nextMonth.getUTCDay()) % 7) * 86_400_000).toISOString().slice(0, 10)
    await prisma.classSession.create({ data: { classId: groupClass.id, roomId: (await createRoom()).id, startsAt: new Date(`${monday}T07:00:00+07:00`), endsAt: new Date(`${monday}T08:30:00+07:00`) } })
    const body = { month: MONTH, oldDayOfWeek: 1, oldShiftCode: 'S1', newDayOfWeek: 6, newShiftCode: 'S1', reason: 'Trùng lịch học buổi sáng thứ Hai' }
    const ask = (input: object) => call(coach, 'post', '/coaches/me/availability-change-requests', input)
    expect((await ask({ ...body, newDayOfWeek: 1 })).status).toBe(400)
    const created = await ask(body)
    expect(created.status).toBe(201)
    expect(JSON.stringify((await call(coach, 'get', '/coaches/me/availability-change-requests')).body)).toContain(body.reason)
    expect(JSON.stringify((await call(manager, 'get', `/coach-availability-change-requests?status=SUBMITTED&coachId=${coach.id}`)).body)).toContain(body.reason)
    const review = (input: object) => call(manager, 'post', `/coach-availability-change-requests/${created.body.id}/review`, input)
    expect((await review({ decision: 'REJECT' })).status).toBe(400)
    expect((await review({ decision: 'REJECT', reason: 'Không có phòng trống' })).body.status).toBe('REJECTED')
  })
})
