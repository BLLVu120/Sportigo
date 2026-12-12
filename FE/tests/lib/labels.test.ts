import { describe, expect, it } from 'vitest'
import { statusLabel, statusTone } from '@/lib/labels'

describe('lib/labels', () => {
  it('điểm danh chỉ còn Có mặt/Vắng; bản ghi LATE, EXCUSED cũ hiển thị tương ứng', () => {
    expect(statusLabel('PRESENT')).toBe('Có mặt')
    expect(statusLabel('LATE')).toBe('Có mặt')
    expect(statusLabel('ABSENT')).toBe('Vắng')
    expect(statusLabel('EXCUSED')).toBe('Vắng')
    expect(statusTone('LATE')).toBe(statusTone('PRESENT'))
  })

  it('Hoàn thành tách màu với Đã lên lịch', () => {
    expect(statusTone('COMPLETED')).toBe('lime')
    expect(statusTone('COMPLETED')).not.toBe(statusTone('SCHEDULED'))
  })

  it('trạng thái lạ giữ nguyên mã, rỗng hiện gạch ngang', () => {
    expect(statusLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW')
    expect(statusLabel(null)).toBe('—')
    expect(statusTone(undefined)).toBe('gray')
  })
})
