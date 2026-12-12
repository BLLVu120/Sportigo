import { afterEach, describe, expect, it, vi } from 'vitest'
import { upcomingOccurrences, type Enrollment } from '@/pages/member/MemberPrivate'

// Lịch cố định thứ Ba 09:00–10:00; 22/12 dời sang 24/12 10:00, 29/12 bị hủy
const enrollment = {
  schedules: [{
    id: 11, dayOfWeek: 2, startTime: '1970-01-01T09:00:00.000Z', endTime: '1970-01-01T10:00:00.000Z',
    effectiveFrom: '2026-12-01', effectiveTo: '2027-01-31', status: 'ACTIVE', room: { name: 'Bể bơi B' },
    exceptions: [
      { sessionDate: '2026-12-22', action: 'RESCHEDULED', rescheduledStartsAt: '2026-12-24T03:00:00.000Z', rescheduledEndsAt: '2026-12-24T04:00:00.000Z', reason: 'Bận công tác', newRoom: { name: 'Bể bơi A' } },
      { sessionDate: '2026-12-29', action: 'CANCELLED', reason: 'Ốm' },
    ],
  }],
} as unknown as Enrollment

describe('upcomingOccurrences (buổi sắp tới khóa 1–1)', () => {
  afterEach(() => { vi.useRealTimers() })

  it('giữ buổi gốc đã dời/hủy (đánh dấu) và thêm dòng buổi dời ở giờ mới', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T03:00:00.000Z')) // thứ Hai 10:00 giờ VN
    const list = upcomingOccurrences(enrollment, 10)

    expect(list[0]).toMatchObject({ date: '2026-12-15', start: '09:00', end: '10:00', room: 'Bể bơi B' })
    expect(list[0].changed).toBeUndefined()

    const original = list.find((o) => o.date === '2026-12-22')
    expect(original).toMatchObject({ changed: 'RESCHEDULED' })

    const moved = list.find((o) => o.moved)
    expect(moved).toMatchObject({ date: '2026-12-24', start: '10:00', end: '11:00', room: 'Bể bơi A' })
    expect(moved?.exception?.reason).toBe('Bận công tác')

    const cancelled = list.find((o) => o.date === '2026-12-29')
    expect(cancelled).toMatchObject({ changed: 'CANCELLED' })
    // buổi hủy không sinh thêm dòng mới
    expect(list.filter((o) => o.moved)).toHaveLength(1)
  })

  it('sắp xếp theo ngày giờ và giới hạn số buổi', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T03:00:00.000Z'))
    const list = upcomingOccurrences(enrollment, 3)
    expect(list.map((o) => o.date)).toEqual(['2026-12-15', '2026-12-22', '2026-12-24'])
  })
})
