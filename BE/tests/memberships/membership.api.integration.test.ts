import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createManager, createMember, createReceptionist, resetDatabase } from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createMember>>

describe.skipIf(!hasTestDatabase)('API gói membership', () => {
  let manager: User
  let receptionist: User
  let member: User
  const call = (user: User, method: 'get' | 'post' | 'patch' | 'delete', path: string, body?: object) => request(app)[method](`/api${path}`).set('Authorization', user.auth).send(body)
  const createPlan = async (body: object = {}) => (await call(manager, 'post', '/memberships/plans/manage', { name: 'Gói tháng', durationMonths: 1, price: 300_000, ...body })).body.id as number

  beforeEach(async () => {
    await resetDatabase()
    manager = await createManager()
    receptionist = await createReceptionist()
    member = await createMember()
  })
  afterAll(() => prisma.$disconnect())

  it('quản lý sửa gói, chỉ xóa được bản nháp chưa bán', async () => {
    const id = await createPlan()
    const path = `/memberships/plans/manage/${id}`
    expect((await call(manager, 'patch', path, {})).status).toBe(400)
    expect((await call(manager, 'patch', '/memberships/plans/manage/999999', { price: 1 })).status).toBe(404)
    expect(Number((await call(manager, 'patch', path, { price: 350_000, status: 'ACTIVE' })).body.price)).toBe(350_000)
    expect((await call(manager, 'get', '/memberships/plans/manage')).body).toHaveLength(1)
    expect((await call(manager, 'delete', path)).body.code).toBe('MEMBERSHIP_PLAN_DELETE_NOT_ALLOWED')
    await call(manager, 'patch', path, { status: 'DRAFT' })
    expect((await call(manager, 'delete', path)).status).toBe(204)
    expect((await call(manager, 'delete', path)).status).toBe(404)
    expect(await prisma.auditLog.findMany({ select: { action: true }, distinct: ['action'], orderBy: { action: 'asc' } })).toEqual(
      expect.arrayContaining([{ action: 'MEMBERSHIP_PLAN_DELETED' }, { action: 'MEMBERSHIP_PLAN_UPDATED' }]))
  })

  it('không bán gói chưa mở và không bán cho tài khoản bị khóa', async () => {
    const draft = await createPlan()
    expect((await call(member, 'post', '/memberships/purchase', { planId: draft })).body.code).toBe('MEMBERSHIP_PLAN_UNAVAILABLE')
    const active = await createPlan({ status: 'ACTIVE' })
    await prisma.user.update({ where: { id: member.id }, data: { status: 'LOCKED' } })
    const sell = (id: number) => call(receptionist, 'post', `/members/${id}/memberships`, { planId: active })
    expect((await sell(member.id)).body.code).toBe('ACCOUNT_INACTIVE')
    expect((await sell(999999)).body.code).toBe('MEMBER_NOT_FOUND')
  })

  it('lịch sử check-in lọc theo kỳ và tên hội viên', async () => {
    const planId = await createPlan({ status: 'ACTIVE' })
    const { orderId } = (await call(member, 'post', '/memberships/purchase', { planId })).body as { orderId: number }
    await call(receptionist, 'post', `/orders/${orderId}/payments/cash`, { amount: 300_000 })
    expect((await call(receptionist, 'post', '/check-ins', { memberCode: `MEM-${member.id}` })).status).toBeLessThan(300)
    const total = async (query: string) => (await call(receptionist, 'get', `/check-ins?${query}`)).body.total as number
    expect(await total(`q=MEM-${member.id}&period=today`)).toBe(1)
    expect(await total('q=khong-co')).toBe(0)
    await prisma.gymCheckIn.updateMany({ data: { checkedInAt: new Date(Date.now() - 10 * 86_400_000) } })
    expect([await total('period=today'), await total('period=7d'), await total('period=30d')]).toEqual([0, 0, 1])
  })
})
