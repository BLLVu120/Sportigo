import { describe, expect, it } from 'vitest'
import { isEmail, isPhone, required } from '@/lib/form'

describe('lib/form', () => {
  it('isPhone chấp nhận số Việt Nam bắt đầu bằng 0 hoặc +84', () => {
    expect(isPhone('0912345670')).toBe(true)
    expect(isPhone('+84912345670')).toBe(true)
    expect(isPhone('12345')).toBe(false)
  })

  it('isEmail và required', () => {
    expect(isEmail(' member1@gmail.com ')).toBe(true)
    expect(isEmail('member1@')).toBe(false)
    expect(required('  ', 'Họ tên')).toBe('Họ tên là bắt buộc')
    expect(required('An')).toBeUndefined()
  })
})
