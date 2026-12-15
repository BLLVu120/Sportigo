import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { env } = vi.hoisted(() => ({
  env: { NODE_ENV: 'test' } as { NODE_ENV: string; GMAIL_WEBHOOK_URL?: string; GMAIL_WEBHOOK_SECRET?: string },
}))
vi.mock('../../src/config/env.js', () => ({ env }))

import { sendEmail, sendPasswordResetEmail, sendVerificationEmail } from '../../src/modules/auth/email.service.js'

const SECRET = 'webhook-secret-with-at-least-32-characters'
const recipient = { email: 'an@test.local', displayName: 'An <b>"O\'&</b>', code: '123456' }
const fetchMock = vi.fn()
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const sentBody = () => JSON.parse(fetchMock.mock.calls[0]![1].body as string) as Record<string, string>

// Hai loại email OTP phải có cùng hành vi khi gửi qua webhook
const senders = [
  ['xác minh', sendVerificationEmail],
  ['khôi phục mật khẩu', sendPasswordResetEmail],
] as const

describe('email.service', () => {
  beforeEach(() => {
    Object.assign(env, { NODE_ENV: 'test', GMAIL_WEBHOOK_URL: 'https://mail.test/hook', GMAIL_WEBHOOK_SECRET: SECRET })
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'info').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each(senders)('gửi OTP %s kèm secret và escape tên trong HTML', async (_label, send) => {
    fetchMock.mockResolvedValue(reply({ ok: true }))
    await send(recipient)

    expect(fetchMock.mock.calls[0]![0]).toBe('https://mail.test/hook')
    const body = sentBody()
    expect(body).toMatchObject({ secret: SECRET, to: recipient.email })
    expect(body.subject).toContain('123456')
    expect(body.text).toContain('123456')
    expect(body.html).toContain('An &lt;b&gt;&quot;O&#039;&amp;&lt;/b&gt;')
    expect(body.html).not.toContain('<b>')
  })

  it.each(senders)('báo lỗi khi webhook từ chối email %s', async (_label, send) => {
    fetchMock.mockResolvedValueOnce(reply({ ok: false, error: 'quota' }))
    await expect(send(recipient)).rejects.toThrow('quota')
    fetchMock.mockResolvedValueOnce(reply({}, 502))
    await expect(send(recipient)).rejects.toThrow('502')
  })

  it.each(senders)('email %s: thiếu cấu hình thì bỏ qua ở dev nhưng báo lỗi ở production', async (_label, send) => {
    env.GMAIL_WEBHOOK_URL = undefined
    await expect(send(recipient)).resolves.toBeUndefined()
    env.NODE_ENV = 'production'
    await expect(send(recipient)).rejects.toThrow('required in production')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(senders)('không ghi OTP %s ra log ở production', async (_label, send) => {
    env.NODE_ENV = 'production'
    fetchMock.mockResolvedValue(reply({ ok: true }))
    await send(recipient)
    expect(console.info).not.toHaveBeenCalled()
  })

  it('sendEmail chuyển nguyên nội dung tới webhook', async () => {
    fetchMock.mockResolvedValue(reply({ ok: true }))
    const mail = { to: 'a@test.local', subject: 'Chủ đề', text: 'Chữ', html: '<p>Chữ</p>' }
    await sendEmail(mail)
    expect(sentBody()).toEqual({ secret: SECRET, ...mail })
  })
})
