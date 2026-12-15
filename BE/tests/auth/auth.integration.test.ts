import jwt from 'jsonwebtoken'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mail = vi.hoisted(() => ({ verify: vi.fn(), reset: vi.fn() }))
vi.mock('../../src/modules/auth/email.service.js', () => ({
  sendVerificationEmail: mail.verify,
  sendPasswordResetEmail: mail.reset,
  sendEmail: vi.fn(),
}))

import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import * as repository from '../../src/modules/auth/auth.repository.js'
import { verifyRefreshToken } from '../../src/modules/auth/token.service.js'
import { E2E_PASSWORD, createAccount } from '../e2e/helpers.js'
import { hasTestDatabase } from '../support/test-database.js'
import { resetDatabase } from '../training/fixtures.js'

const post = (path: string, body: object = {}, cookie?: string) => {
  const call = request(app).post(`/api/auth${path}`)
  return (cookie ? call.set('Cookie', cookie) : call).send(body)
}
const lastCode = (mock: typeof mail.verify) => (mock.mock.calls.at(-1)![0] as { code: string }).code
const otherCode = (code: string) => (code === '111111' ? '222222' : '111111')
const NEW_PASSWORD = 'MatKhauMoi@2026'
const newAccount = { displayName: 'Hội viên mới', phone: '0912345678', email: 'moi@test.local', password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD }

describe.skipIf(!hasTestDatabase)('Auth API', () => {
  beforeEach(async () => {
    await resetDatabase()
    mail.verify.mockReset()
    mail.reset.mockReset()
  })
  afterAll(() => prisma.$disconnect())

  describe('đăng ký và xác minh', () => {
    it('báo đúng trường bị trùng khi email hoặc số điện thoại đã dùng', async () => {
      expect((await post('/register', newAccount)).status).toBe(201)
      const sameEmail = await post('/register', { ...newAccount, phone: '0987654321' })
      expect(sameEmail.status).toBe(409)
      expect(sameEmail.body).toMatchObject({ code: 'ACCOUNT_EXISTS', details: { field: 'email' } })
      const samePhone = await post('/register', { ...newAccount, email: 'khac@test.local' })
      expect(samePhone.status).toBe(409)
      expect(samePhone.body.details).toEqual({ field: 'phone' })
    })

    it('từ chối mật khẩu xác nhận không khớp và không tạo tài khoản', async () => {
      const response = await post('/register', { ...newAccount, confirmPassword: 'KhongKhop@2026' })
      expect(response.status).toBe(400)
      expect(response.body.code).toBe('VALIDATION_ERROR')
      expect(await prisma.user.count()).toBe(0)
    })

    it('vẫn tạo tài khoản khi gửi email lỗi, và gửi lại OTP được', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      mail.verify.mockRejectedValueOnce(new Error('SMTP down'))
      const registered = await post('/register', newAccount)
      expect(registered.status).toBe(201)
      expect(registered.body.emailSent).toBe(false)
      log.mockRestore()

      expect((await post('/resend-verification', { email: newAccount.email })).status).toBe(200)
      expect((await post('/verify-email', { email: newAccount.email, code: lastCode(mail.verify) })).status).toBe(200)
      const user = await prisma.user.findUniqueOrThrow({ where: { email: newAccount.email } })
      expect(user.status).toBe('ACTIVE')
      expect(user.emailVerifiedAt).not.toBeNull()
      expect(await prisma.notification.count({ where: { userId: user.id } })).toBe(1)
    })

    it('OTP xác minh hết hạn thì bị từ chối', async () => {
      await post('/register', newAccount)
      await prisma.emailVerificationToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
      const response = await post('/verify-email', { email: newAccount.email, code: lastCode(mail.verify) })
      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_VERIFICATION_CODE')
    })

    it('không gửi lại OTP cho email lạ hoặc đã xác minh, và không để lộ điều đó', async () => {
      const member = await createAccount('MEMBER')
      const verified = await post('/resend-verification', { email: member.email })
      const unknown = await post('/resend-verification', { email: 'khongco@test.local' })
      expect(verified.status).toBe(200)
      expect(unknown.body).toEqual(verified.body)
      expect(mail.verify).not.toHaveBeenCalled()
      expect((await post('/verify-email', { email: 'khongco@test.local', code: '123456' })).status).toBe(400)
    })
  })

  describe('quên mật khẩu', () => {
    const resetBody = (email: string, code: string) => ({ email, code, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD })

    it('đặt lại mật khẩu bằng OTP, thu hồi mọi phiên cũ và không dùng lại OTP được', async () => {
      const member = await createAccount('MEMBER')
      expect((await post('/forgot-password', { email: member.email })).status).toBe(200)
      const code = lastCode(mail.reset)

      const wrong = await post('/reset-password', resetBody(member.email, otherCode(code)))
      expect(wrong.status).toBe(400)
      expect(wrong.body.code).toBe('INVALID_RESET_CODE')

      expect((await post('/reset-password', resetBody(member.email, code))).status).toBe(200)
      expect(await prisma.refreshToken.count({ where: { userId: member.id, revokedAt: null } })).toBe(0)
      expect((await post('/login', { identifier: member.email, password: E2E_PASSWORD })).status).toBe(401)
      expect((await post('/login', { identifier: member.email, password: NEW_PASSWORD })).status).toBe(200)
      expect((await post('/reset-password', resetBody(member.email, code))).status).toBe(400)
    })

    it('OTP khôi phục hết hạn thì bị từ chối', async () => {
      const member = await createAccount('MEMBER')
      await post('/forgot-password', { email: member.email })
      await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
      expect((await post('/reset-password', resetBody(member.email, lastCode(mail.reset)))).status).toBe(400)
    })

    it('hai yêu cầu dùng cùng OTP đồng thời: chỉ một yêu cầu thành công', async () => {
      const member = await createAccount('MEMBER')
      await post('/forgot-password', { email: member.email })
      const body = resetBody(member.email, lastCode(mail.reset))
      const statuses = (await Promise.all([post('/reset-password', body), post('/reset-password', body)])).map((item) => item.status)
      expect(statuses.sort()).toEqual([200, 400])
    })

    it('consumePasswordReset không đổi mật khẩu khi token đã được dùng', async () => {
      const member = await createAccount('MEMBER')
      const before = await prisma.user.findUniqueOrThrow({ where: { id: member.id } })
      const token = await prisma.passwordResetToken.create({
        data: { userId: member.id, tokenHash: 'da-dung', expiresAt: new Date(Date.now() + 60_000), usedAt: new Date() },
      })
      expect(await repository.consumePasswordReset(token.id, member.id, 'hash-moi')).toBe(false)
      expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).passwordHash).toBe(before.passwordHash)
    })

    it('trả lời giống nhau cho email không tồn tại hoặc tài khoản bị khóa', async () => {
      const member = await createAccount('MEMBER')
      await prisma.user.update({ where: { id: member.id }, data: { status: 'LOCKED' } })
      const locked = await post('/forgot-password', { email: member.email })
      const unknown = await post('/forgot-password', { email: 'khongco@test.local' })
      expect(locked.status).toBe(200)
      expect(unknown.body).toEqual(locked.body)
      expect(mail.reset).not.toHaveBeenCalled()
      expect((await post('/reset-password', resetBody('khongco@test.local', '123456'))).status).toBe(400)
    })
  })

  describe('phiên đăng nhập', () => {
    const cookies = (response: request.Response) => ([] as string[]).concat(response.headers['set-cookie'] ?? [])
    const cookieHeader = (response: request.Response) => cookies(response).map((item) => item.split(';')[0]).join('; ')

    it('tài khoản bị khóa không đăng nhập và không làm mới phiên được', async () => {
      const member = await createAccount('MEMBER')
      const login = await post('/login', { identifier: member.email, password: E2E_PASSWORD })
      await prisma.user.update({ where: { id: member.id }, data: { status: 'LOCKED' } })

      const blocked = await post('/login', { identifier: member.email, password: E2E_PASSWORD })
      expect(blocked.status).toBe(403)
      expect(blocked.body.code).toBe('ACCOUNT_INACTIVE')
      expect((await post('/refresh', {}, cookieHeader(login))).status).toBe(401)
    })

    it('phiên không ghi nhớ vẫn là cookie phiên sau khi làm mới', async () => {
      const member = await createAccount('MEMBER')
      const login = await post('/login', { identifier: member.email, password: E2E_PASSWORD, remember: false })
      const refreshed = await post('/refresh', {}, cookieHeader(login))
      expect(refreshed.status).toBe(200)
      expect(cookies(refreshed).find((item) => item.startsWith('sportigo_refresh='))).not.toMatch(/Max-Age/i)
    })

    it('thiếu token, token rác hoặc token sai cấu trúc đều bị từ chối', async () => {
      const missing = await post('/refresh')
      expect(missing.status).toBe(401)
      expect(missing.body.code).toBe('MISSING_REFRESH_TOKEN')
      expect((await post('/refresh', { refreshToken: 'rac' })).body.code).toBe('INVALID_REFRESH_TOKEN')
      const withoutTokenId = jwt.sign({ role: 'MEMBER' }, process.env.JWT_REFRESH_SECRET!, { subject: '1' })
      expect((await post('/refresh', { refreshToken: withoutTokenId })).status).toBe(401)
      expect(() => verifyRefreshToken(withoutTokenId)).toThrow('Invalid refresh token')
    })

    it('đăng xuất khi không có phiên vẫn thành công', async () => {
      expect((await post('/logout')).status).toBe(200)
    })

    it('access token ký đúng nhưng thiếu người dùng hoặc vai trò thì không hợp lệ', async () => {
      const secret = process.env.JWT_ACCESS_SECRET!
      const tokens = [jwt.sign('chuoi', secret), jwt.sign({ role: 'MEMBER' }, secret), jwt.sign({}, secret, { subject: '1' })]
      for (const token of tokens) {
        const response = await request(app).get('/api/users/me').set('Authorization', `Bearer ${token}`)
        expect(response.status).toBe(401)
      }
    })
  })
})
