import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

// Không gửi email thật: giữ lại OTP để đi tiếp luồng xác minh
const sent = vi.hoisted(() => ({ codes: new Map<string, string>() }))
vi.mock('../../src/modules/auth/email.service.js', () => ({
  sendVerificationEmail: vi.fn(async (input: { email: string; code: string }) => { sent.codes.set(input.email, input.code) }),
  sendPasswordResetEmail: vi.fn(async (input: { email: string; code?: string; token?: string }) => {
    sent.codes.set(`reset:${input.email}`, input.code ?? input.token ?? '')
  }),
}))

import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { hasTestDatabase } from '../support/test-database.js'
import { resetDatabase } from '../training/fixtures.js'

const REFRESH_COOKIE = 'sportigo_refresh'
const cookieOf = (response: request.Response) =>
  ([] as string[]).concat(response.headers['set-cookie'] ?? []).map((value) => value.split(';')[0]!).join('; ')

describe.skipIf(!hasTestDatabase)('E2E: đăng ký → xác minh → đăng nhập → làm mới phiên → đăng xuất', () => {
  beforeEach(async () => {
    await resetDatabase()
    await prisma.role.createMany({ data: [{ name: 'MEMBER' }], skipDuplicates: true })
    sent.codes.clear()
  })
  afterAll(() => prisma.$disconnect())

  it('hội viên mới đi trọn hành trình tài khoản', async () => {
    const email = 'hoivien.e2e@test.local'
    const password = 'Sportigo@2026'

    const registered = await request(app).post('/api/auth/register').send({
      displayName: 'Hội viên E2E', phone: '0912345678', email, password, confirmPassword: password,
    })
    expect(registered.status).toBe(201)

    // Chưa xác minh thì không đăng nhập được
    const blocked = await request(app).post('/api/auth/login').send({ identifier: email, password })
    expect(blocked.status).toBe(403)
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED')

    const realOtp = sent.codes.get(email)!
    const wrongOtp = await request(app).post('/api/auth/verify-email').send({ email, code: realOtp === '000000' ? '111111' : '000000' })
    expect(wrongOtp.status).toBeGreaterThanOrEqual(400)

    const verified = await request(app).post('/api/auth/verify-email').send({ email, code: realOtp })
    expect(verified.status).toBe(200)

    const wrongPassword = await request(app).post('/api/auth/login').send({ identifier: email, password: 'SaiMatKhau@1' })
    expect(wrongPassword.status).toBe(401)
    // Đăng nhập bằng số điện thoại cũng được
    const login = await request(app).post('/api/auth/login').send({ identifier: '0912345678', password })
    expect(login.status).toBe(200)
    expect(login.body.user).toMatchObject({ email })
    const cookie = cookieOf(login)
    expect(cookie).toContain(`${REFRESH_COOKIE}=`)

    const me = await request(app).get('/api/users/me').set('Authorization', `Bearer ${login.body.accessToken}`)
    expect(me.status).toBe(200)
    expect(JSON.stringify(me.body)).toContain(email)

    const refreshed = await request(app).post('/api/auth/refresh').set('Cookie', cookie).send({})
    expect(refreshed.status).toBe(200)
    expect(typeof refreshed.body.accessToken).toBe('string')
    const rotatedCookie = cookieOf(refreshed)

    // Refresh token cũ đã bị xoay vòng thì không dùng lại được
    const reused = await request(app).post('/api/auth/refresh').set('Cookie', cookie).send({})
    expect(reused.status).toBe(401)

    const logout = await request(app).post('/api/auth/logout').set('Cookie', rotatedCookie).send({})
    expect(logout.status).toBeLessThan(300)
    const afterLogout = await request(app).post('/api/auth/refresh').set('Cookie', rotatedCookie).send({})
    expect(afterLogout.status).toBe(401)
  })

  it('không ghi nhớ đăng nhập thì cookie refresh là cookie phiên', async () => {
    const email = 'phien.e2e@test.local'
    const password = 'Sportigo@2026'
    await request(app).post('/api/auth/register').send({ displayName: 'Phiên E2E', phone: '0987654321', email, password, confirmPassword: password })
    await request(app).post('/api/auth/verify-email').send({ email, code: sent.codes.get(email) })

    const remembered = await request(app).post('/api/auth/login').send({ identifier: email, password })
    const sessionOnly = await request(app).post('/api/auth/login').send({ identifier: email, password, remember: false })
    const refreshHeader = (response: request.Response) =>
      ([] as string[]).concat(response.headers['set-cookie'] ?? []).find((value) => value.startsWith(`${REFRESH_COOKIE}=`))!

    expect(refreshHeader(remembered)).toMatch(/Max-Age=\d+/i)
    expect(refreshHeader(sessionOnly)).not.toMatch(/Max-Age/i)
  })
})
