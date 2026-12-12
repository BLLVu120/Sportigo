import { afterEach, describe, expect, it, vi } from 'vitest'
import { date, initials, isoDay, money, relative, time, toNumber } from '@/lib/format'

describe('lib/format', () => {
  afterEach(() => { vi.useRealTimers() })

  it('relative: từ 2 ngày trở lên ghi "n ngày trước/sau", không dùng hôm kia/ngày kia', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-12T05:00:00.000Z'))
    expect(relative('2026-12-09T05:00:00.000Z')).toBe('3 ngày trước')
    expect(relative('2026-12-10T05:00:00.000Z')).toBe('2 ngày trước')
    expect(relative('2026-12-14T05:00:00.000Z')).toBe('sau 2 ngày nữa')
    expect(relative('2026-12-11T05:00:00.000Z')).toBe('Hôm qua')
    expect(relative('khong-phai-ngay')).toBe('—')
  })

  it('toNumber nhận số, chuỗi và Decimal của Prisma', () => {
    expect(toNumber(12)).toBe(12)
    expect(toNumber('3000000')).toBe(3000000)
    expect(toNumber({ toString: () => '450000' })).toBe(450000)
    expect(toNumber('abc')).toBe(0)
  })

  it('money định dạng VND không có phần lẻ', () => {
    expect(money(600000).replace(/\s/g, ' ')).toBe('600.000 ₫')
  })

  it('ngày giờ hiển thị theo múi giờ Asia/Ho_Chi_Minh', () => {
    // 17:30 UTC = 00:30 ngày hôm sau ở Việt Nam
    const value = '2026-12-09T17:30:00.000Z'
    expect(date(value)).toBe('10/12/2026')
    expect(time(value)).toBe('00:30')
    expect(isoDay(new Date(value))).toBe('2026-12-10')
    expect(date('không phải ngày')).toBe('—')
  })

  it('initials lấy 2 chữ cái cuối của tên', () => {
    expect(initials('Nguyễn Minh Anh')).toBe('MA')
    expect(initials('')).toBe('?')
  })
})
