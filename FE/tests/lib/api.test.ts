import { describe, expect, it } from 'vitest'
import { asList, totalOf, unwrap } from '@/lib/api'

describe('lib/api', () => {
  it('unwrap bóc lớp vỏ { success, data } của các module cũ', () => {
    expect(unwrap({ success: true, data: { id: 1 } })).toEqual({ id: 1 })
    expect(unwrap({ id: 2 })).toEqual({ id: 2 })
  })

  it('asList chuẩn hóa các dạng danh sách BE trả về', () => {
    expect(asList([1, 2])).toEqual([1, 2])
    expect(asList({ items: [1] })).toEqual([1])
    expect(asList({ data: [2] })).toEqual([2])
    expect(asList({ transactions: [3] })).toEqual([3])
    expect(asList(null)).toEqual([])
  })

  it('totalOf đọc tổng từ total hoặc pagination.total', () => {
    expect(totalOf({ total: 5 })).toBe(5)
    expect(totalOf({ pagination: { total: 7 } })).toBe(7)
    expect(totalOf(undefined)).toBeUndefined()
  })
})
