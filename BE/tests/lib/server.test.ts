import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  listen: vi.fn(), close: vi.fn(), disconnect: vi.fn(),
  expireOffers: vi.fn(), expirePendingOrders: vi.fn(), autoConfirmOverdue: vi.fn(), getPublicLanding: vi.fn(),
}))
vi.mock('../../src/app.js', () => ({ app: { listen: mocks.listen } }))
vi.mock('../../src/lib/prisma.js', () => ({ prisma: { $disconnect: mocks.disconnect } }))
vi.mock('../../src/modules/waitlist/waitlist.service.js', () => ({ default: { expireOffers: mocks.expireOffers } }))
vi.mock('../../src/modules/finance/order-expiry.service.js', () => ({ expirePendingOrders: mocks.expirePendingOrders }))
vi.mock('../../src/modules/private-courses/private-attendance.service.js', () => ({ autoConfirmOverdue: mocks.autoConfirmOverdue }))
vi.mock('../../src/modules/content/content.service.js', () => ({ getPublicLanding: mocks.getPublicLanding }))

describe('khởi động server', () => {
  const handlers = new Map<string | symbol, () => void>()

  beforeEach(async () => {
    vi.useFakeTimers()
    vi.resetModules()
    vi.resetAllMocks()
    for (const mock of [mocks.expireOffers, mocks.expirePendingOrders, mocks.autoConfirmOverdue, mocks.getPublicLanding, mocks.disconnect]) mock.mockResolvedValue(undefined)
    mocks.listen.mockImplementation((_port: number, ready: () => void) => {
      ready()
      return { close: mocks.close }
    })
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    vi.spyOn(process, 'on').mockImplementation((event, handler) => {
      handlers.set(event, handler as () => void)
      return process
    })
    await import('../../src/server.js')
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('làm ấm trang chủ rồi chạy tác vụ hết hạn theo chu kỳ', async () => {
    await vi.advanceTimersByTimeAsync(250)
    expect(mocks.getPublicLanding).toHaveBeenCalledOnce()
    expect(mocks.expireOffers).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(15_000)
    expect(mocks.autoConfirmOverdue).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(mocks.autoConfirmOverdue).toHaveBeenCalledTimes(2)
  })

  it('hàng chờ lỗi vẫn xử lý tiếp đơn quá hạn; lỗi đơn không làm sập server', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    mocks.getPublicLanding.mockRejectedValue(new Error('chưa có mạng'))
    mocks.expireOffers.mockRejectedValue(new Error('lỗi hàng chờ'))
    mocks.expirePendingOrders.mockRejectedValue(new Error('lỗi đơn'))
    await vi.advanceTimersByTimeAsync(15_001)
    expect(mocks.expirePendingOrders).toHaveBeenCalledOnce()
    expect(error).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenCalledOnce()
  })

  it('nhận tín hiệu dừng: ngừng tác vụ nền, đóng kết nối rồi thoát', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never)
    handlers.get('SIGTERM')!()
    await mocks.close.mock.calls[0]![0]()
    expect(mocks.disconnect).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledWith(0)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(mocks.expireOffers).not.toHaveBeenCalled()
  })
})
