import bcrypt from 'bcryptjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { findUserByIdentifier } = vi.hoisted(() => ({ findUserByIdentifier: vi.fn() }))
vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }))
vi.mock('../src/modules/auth/email.service.js', () => ({ sendVerificationEmail: vi.fn(), sendPasswordResetEmail: vi.fn() }))
vi.mock('../src/modules/auth/auth.repository.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  findUserByIdentifier,
}))

import { login } from '../src/modules/auth/auth.service.js'
import { HttpError } from '../src/lib/http-error.js'

describe('login – tài khoản chưa xác minh email', () => {
  beforeEach(() => findUserByIdentifier.mockReset())

  it('trả email cần xác minh trong details, kể cả khi đăng nhập bằng số điện thoại', async () => {
    findUserByIdentifier.mockResolvedValue({
      id: 9, email: 'an@gmail.com', passwordHash: await bcrypt.hash('12345678', 4),
      emailVerifiedAt: null, status: 'INACTIVE', role: { name: 'MEMBER' },
    })
    const error = await login({ identifier: '0912345678', password: '12345678' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({ status: 403, code: 'EMAIL_NOT_VERIFIED', details: { email: 'an@gmail.com' } })
  })

  it('không lộ email khi sai mật khẩu', async () => {
    findUserByIdentifier.mockResolvedValue({
      id: 9, email: 'an@gmail.com', passwordHash: await bcrypt.hash('12345678', 4),
      emailVerifiedAt: null, status: 'INACTIVE', role: { name: 'MEMBER' },
    })
    const error = await login({ identifier: '0912345678', password: 'sai-mat-khau' }).catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' })
    expect((error as HttpError).details).toBeUndefined()
  })
})
