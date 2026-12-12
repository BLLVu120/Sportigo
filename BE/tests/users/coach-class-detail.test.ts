import express from 'express'
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prisma } = vi.hoisted(() => ({
  prisma: { groupClass: { findFirst: vi.fn() }, classSession: { findMany: vi.fn() } },
}))
vi.mock('../../src/lib/prisma.js', () => ({ prisma }))
vi.mock('../../src/lib/auth-state.js', () => ({ assertActiveSession: async () => {}, invalidateAuthState: () => {} }))

import { errorHandler } from '../../src/middleware/error-handler.js'
import { createAccessToken } from '../../src/modules/auth/token.service.js'
import { coachClassesRouter } from '../../src/modules/users/coach-members.routes.js'

const app = express()
app.use(express.json())
app.use('/coaches/me/classes', coachClassesRouter)
app.use(errorHandler)

const COACH = 7
const auth = (role = 'COACH', userId = COACH) => `Bearer ${createAccessToken({ userId, role })}`
const get = (id: string | number, token = auth()) => request(app).get(`/coaches/me/classes/${id}`).set('Authorization', token)

const groupClass = {
  id: 3,
  name: 'Bơi cơ bản K12',
  description: 'Lớp bơi cho người mới',
  status: 'IN_PROGRESS',
  capacity: 20,
  totalSessions: 16,
  sessionsPerWeek: 2,
  startDate: new Date('2026-11-19T00:00:00Z'),
  endDate: new Date('2027-01-11T00:00:00Z'),
  coachId: COACH,
  sport: { id: 1, name: 'Bơi lội', imageUrl: null },
  registrations: [
    {
      id: 50,
      registeredAt: new Date('2026-11-01T00:00:00Z'),
      member: { userId: 20, memberCode: 'MB000123', user: { displayName: 'Nguyễn Minh Anh', avatarUrl: null } },
      attendances: [{ status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'LATE' }, { status: 'ABSENT' }],
    },
  ],
}

describe('Coach xem chi tiết lớp mình dạy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prisma.groupClass.findFirst.mockResolvedValue(groupClass)
    prisma.classSession.findMany.mockResolvedValue([
      { id: 1, startsAt: new Date('2020-01-01T10:00:00Z'), endsAt: new Date('2020-01-01T11:30:00Z'), status: 'COMPLETED', replacedCoachId: null, room: { code: 'P1', name: 'Bể bơi A' }, _count: { attendances: 1 } },
      { id: 2, startsAt: new Date('2099-01-01T10:00:00Z'), endsAt: new Date('2099-01-01T11:30:00Z'), status: 'SCHEDULED', replacedCoachId: 9, room: { code: 'P1', name: 'Bể bơi A' }, _count: { attendances: 0 } },
    ])
  })

  it('trả về thông tin lớp, buổi dạy và tóm tắt điểm danh học viên', async () => {
    const response = await get(3)
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      id: 3,
      name: 'Bơi cơ bản K12',
      capacity: 20,
      startDate: '2026-11-19',
      endDate: '2027-01-11',
      isMainCoach: true,
      confirmedCount: 1,
    })
    expect(response.body.coachId).toBeUndefined()
    expect(response.body.sessions).toEqual([
      expect.objectContaining({ id: 1, isSubstitute: false, markedCount: 1, isLocked: false }),
      expect.objectContaining({ id: 2, isSubstitute: true, markedCount: 0, isLocked: true }),
    ])
    expect(response.body.students[0]).toEqual({
      registrationId: 50,
      registeredAt: '2026-11-01T00:00:00.000Z',
      member: { id: 20, memberCode: 'MB000123', displayName: 'Nguyễn Minh Anh', avatarUrl: null },
      attendance: { present: 3, absent: 1, total: 4 },
    })
  })

  it('chỉ lấy lớp coach phụ trách hoặc có buổi dạy thay, và buổi do chính coach dạy', async () => {
    await get(3)
    const where = prisma.groupClass.findFirst.mock.calls[0][0].where
    expect(where).toMatchObject({ id: 3, OR: [{ coachId: COACH }, { sessions: { some: { coachId: COACH } } }] })
    expect(prisma.classSession.findMany.mock.calls[0][0].where).toEqual({ classId: 3, OR: [{ coachId: COACH }, { coachId: null, groupClass: { coachId: COACH } }] })
  })

  it('lớp không thuộc coach → 404', async () => {
    prisma.groupClass.findFirst.mockResolvedValue(null)
    const response = await get(99)
    expect(response.status).toBe(404)
    expect(response.body.code ?? response.body.error?.code).toBe('CLASS_NOT_FOUND')
  })

  it('id không hợp lệ → 400, vai trò khác → 403', async () => {
    expect((await get('abc')).status).toBe(400)
    expect((await get(3, auth('MEMBER', 20))).status).toBe(403)
  })
})
