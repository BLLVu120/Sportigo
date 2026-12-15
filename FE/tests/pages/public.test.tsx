import { act, fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { area, at, atPath, button, click, closed, fail, fill, gone, media, on, openApp, options, scrollIntoView, see, sent, text } from '../support/app'

afterEach(() => { vi.useRealTimers(); media.reducedMotion = false })

const user = (id: number, displayName: string) => ({ id, displayName })
const klass = (id: number, over: object = {}) => ({
  id, name: `Lớp ${id}`, capacity: 10, tuitionFee: '1500000', startDate: '2026-08-01', endDate: '2026-09-30', sport: { id: 1, name: 'Bơi lội' },
  coach: { userId: 20, user: user(20, 'Trần Bình') }, sessions: [{ id: 1, startsAt: at('2026-08-03', '18:00'), endsAt: at('2026-08-03', '19:30'), room: { id: 1, name: 'Hồ A' } }], _count: { registrations: 4 }, ...over,
})
const course = (id: number, over: object = {}) => ({ id, name: `Khóa ${id}`, price: '6000000', totalSessions: 12, sessionDurationMinutes: 60, validityDays: 90, sport: { id: 2, name: 'Yoga' }, coaches: [{ coach: { userId: 21, user: user(21, 'Võ Hà') } }], ...over })
const plan = (id: number, over: object = {}) => ({ id, name: `Gói ${id}`, durationMonths: id, price: 500000 * id, status: 'ACTIVE', ...over })
const landing = {
  facilities: [{ id: 1, name: 'Hồ bơi', description: 'Nước ấm' }, { id: 2, name: 'Khu lạ' }],
  settings: { hotline: '1800 1234', openingHours: '06:00 – 21:00', location: 'Quận 1', brandDescription: 'Mô tả thương hiệu', authPromotionTitle: 'Tiêu đề CTA', authPromotionDescription: 'Mô tả CTA' },
  stats: { activeMembers: 1200, sessionsThisWeek: 45, activeCoaches: 9, activeSports: 6 },
  featured: { groupClasses: [klass(1), klass(2, { _count: { registrations: 10 }, sport: undefined, coach: undefined, sessions: [] }), klass(3, { _count: undefined })], privateCourses: [course(5), course(6, { sport: undefined, coaches: undefined })] },
  coaches: [1, 2, 3, 4, 5].map((i) => ({ userId: i, bio: i === 1 ? 'Vô địch quốc gia' : null, user: user(i, `HLV ${i}`), coachSports: [{ sport: { id: 1, name: 'Bơi lội' } }] })),
}

describe('Trang chủ', () => {
  it('hiện số liệu, cơ sở vật chất, lớp, khóa 1–1, gói và liên hệ từ API', async () => {
    openApp('/', null, { '/public/landing': landing, '/memberships/plans': [plan(1), plan(2), plan(3), plan(4)] })
    await see('1.200', 'Nước ấm', 'Còn 6 chỗ', 'Hết chỗ · Waitlist', 'Khóa 5', 'Gói 1', 'Vô địch quốc gia', 'Tiêu đề CTA', '1800 1234', 'Mô tả thương hiệu')
    expect(text()).not.toContain('Gói 4') // trang chủ chỉ giới thiệu 3 gói
    expect(document.querySelectorAll('.facility-card[aria-hidden="false"]')).toHaveLength(2)
    expect(document.querySelectorAll('.class-card.is-feature')).toHaveLength(1)
  })

  it('chưa có dữ liệu thì hiện trạng thái trống thay vì số liệu giả', async () => {
    openApp('/', null, { '/public/landing': null, '/memberships/plans': [] })
    await see('Chưa có lớp nhóm đang mở đăng ký', 'Đội ngũ huấn luyện viên đang được cập nhật', '1900 6868')
    await gone('Tập không giới hạn, chi phí rõ ràng')
    expect(document.querySelector('#facilities')).toBeNull()
  })

  it('điều khiển băng chuyền huấn luyện viên', async () => {
    openApp('/', null, { '/public/landing': landing, '/memberships/plans': [] })
    const current = () => [...document.querySelectorAll('.coach-dots button')].findIndex((b) => b.getAttribute('aria-selected') === 'true')
    await click('Huấn luyện viên tiếp theo')
    expect(current()).toBe(1)
    await click('Huấn luyện viên trước')
    await click('Huấn luyện viên trước')
    expect(current()).toBe(2)
    await click('Nhóm 1')
    expect(current()).toBe(0)
    await click('Tạm dừng tự chuyển')
    await button('Tiếp tục tự chuyển')
    const section = document.querySelector('#coaches')!
    fireEvent.mouseEnter(section)
    fireEvent.mouseLeave(section)
  })

  it('tự chuyển sau mỗi 6 giây, đứng yên khi người dùng chọn giảm chuyển động', async () => {
    const first = openApp('/', null, { '/public/landing': landing, '/memberships/plans': [] })
    await see('HLV 5')
    const current = () => [...document.querySelectorAll('.coach-dots button')].findIndex((b) => b.getAttribute('aria-selected') === 'true')
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    fireEvent.click(await button('Nhóm 2'))
    act(() => { vi.advanceTimersByTime(6000) })
    expect(current()).toBe(2)
    vi.useRealTimers()
    first.unmount()

    media.reducedMotion = true
    openApp('/', null, { '/public/landing': landing, '/memberships/plans': [] })
    expect((await button('Tiếp tục tự chuyển')).disabled).toBe(true)
  })

  it('đầu trang: đổi nền khi cuộn, mở menu di động, cuộn tới mục theo #', async () => {
    openApp('/', null, { '/public/landing': landing, '/memberships/plans': [] })
    await see('HLV 5')
    const header = document.querySelector('.site-header')!
    expect(header.className).toContain('is-clear')
    Object.defineProperty(window, 'scrollY', { value: 100, configurable: true })
    fireEvent.scroll(window)
    expect(header.className).toContain('is-solid')
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    fireEvent.scroll(window)
    await click('Mở menu', document.body)
    fireEvent.click([...document.querySelectorAll('.site-mobile a')].find((a) => a.textContent === 'Cơ sở vật chất')!)
    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
    expect(document.querySelector('.site-mobile')).toBeNull()
  })

  it('người đã đăng nhập thấy lối vào khu của mình', async () => {
    openApp('/', 'COACH', { '/public/landing': landing, '/memberships/plans': [] })
    await see('Không gian của tôi')
    expect(document.querySelector('.site-user')?.getAttribute('href')).toBe('/coach')
  })
})

describe('Danh sách lớp nhóm', () => {
  const list = { data: [klass(1), klass(2, { name: 'Yoga sáng', sport: { id: 2, name: 'Yoga' }, startDate: '2026-10-01', endDate: '2026-10-30', _count: { registrations: 9 } }), klass(3, { name: 'Không môn', sport: undefined, coach: undefined, _count: undefined })], pagination: { total: 3 } }

  it('lọc theo từ khóa, môn và ngày học; đặt lại bộ lọc', async () => {
    openApp('/classes', null, { '/bookings/classes': list })
    await see('Lớp 1', 'Yoga sáng', 'Không môn')
    await fill('Tìm lớp', 'yoga')
    await gone('Lớp 1')
    await fill('Tìm lớp', '')
    await click(/^Lọc/)
    expect(await options('Môn')).toEqual(['Tất cả môn', 'Bơi lội', 'Yoga'])
    await fill('Môn', 1)
    await gone('Yoga sáng')
    await fill('Ngày học', '2026-10-10')
    await see('Không có lớp phù hợp')
    await fill('Môn', 'all')
    await see('Yoga sáng')
    await click('Đặt lại')
    await see('Lớp 1')
    await click('Xong')
    await click(/Yoga sáng/)
    await atPath('/classes/2')
  })

  it('bản nhúng trong khu hội viên dẫn tới /member/browse', async () => {
    openApp('/member/browse', 'MEMBER', { '/bookings/classes': list })
    await see('Khám phá lớp')
    await click(/Lớp 1/)
    await atPath('/member/browse/1')
  })
})

describe('Danh sách khóa 1–1', () => {
  it('lọc theo từ khóa và môn, thẻ dẫn vào trang đặt khóa của hội viên', async () => {
    openApp('/private-courses', null, { '/public/private-courses': [course(5), course(6, { name: 'Boxing riêng', sport: { id: 3, name: 'Boxing' }, coaches: undefined })] })
    await see('Khóa 5', '1 HLV phụ trách', 'HLV sẽ được sắp xếp')
    await fill('Tìm khóa 1–1', 'võ hà')
    await gone('Boxing riêng')
    await fill('Tìm khóa 1–1', '')
    await click(/^Lọc/)
    await fill('Môn', 3)
    await gone('Khóa 5')
    await click('Đặt lại')
    await see('Khóa 5')
    await fill('Môn', 'all')
    await fill('Tìm khóa 1–1', 'không có')
    await see('Không có khóa phù hợp')
    await fill('Tìm khóa 1–1', '')
    expect(document.querySelector('a[href="/member/private-courses/5"]')).toBeTruthy()
  })
})

describe('Gói hội viên', () => {
  const order = { id: 77, orderNumber: 'DH77', status: 'PENDING_PAYMENT', originalAmount: '500000', discountAmount: '0', finalAmount: '500000', expiresAt: null, items: [{ id: 1, itemType: 'MEMBERSHIP', itemNameSnapshot: 'Gói 1', unitPrice: '500000', discountAmount: '0', finalAmount: '500000' }], payments: [] }

  it('khách chọn gói thì được đưa tới đăng nhập', async () => {
    openApp('/memberships', null, { '/memberships/plans': [plan(1), plan(6, { description: 'Tiết kiệm' })] })
    await see('≈ 500.000 ₫/tháng', 'Tiết kiệm')
    await click('Chọn gói này')
    await atPath('/login?next=%2Fmemberships')
  })

  it('hội viên mua gói: xác nhận, tạo đơn, mở thanh toán rồi về trang gói của tôi', async () => {
    openApp('/memberships', 'MEMBER', { '/memberships/plans': [plan(1), plan(2), plan(3)], 'POST /memberships/purchase': { orderId: 77 }, '/orders/77': order, '/members/me/wallet': { balance: 0 }, '/promotions': [] })
    await click('Chọn gói này')
    await see('Xác nhận mua gói', '1 tháng')
    await click('Hủy')
    await closed()
    await click('Chọn gói này')
    await click('Tạo đơn & thanh toán')
    expect(await sent('POST /memberships/purchase')).toEqual({ planId: 1 })
    await see('Thanh toán đơn hàng', 'DH77')
    await click('Đóng')
    await atPath('/member/membership')
  })

  it('nhân viên không mua được gói; chưa có gói thì báo trống', async () => {
    const first = openApp('/memberships', 'RECEPTIONIST', { '/memberships/plans': [plan(1)] })
    expect((await button('Dành cho hội viên')).disabled).toBe(true)
    first.unmount()
    openApp('/memberships', null, { '/memberships/plans': [] })
    await see('Chưa có gói đang bán')
  })
})

describe('Chi tiết lớp nhóm', () => {
  const detail = (over: object = {}) => ({
    ...klass(1), description: null, remainingSeats: 6, confirmedCount: 4, registrationCloseAt: '2026-07-30', totalSessions: 2, sessionsPerWeek: 1,
    coach: { userId: 20, user: user(20, 'Trần Bình'), coachSports: [{ sport: { id: 1, name: 'Bơi lội' } }] },
    sessions: [['SCHEDULED', '2026-08-03'], ['CANCELLED', '2026-08-10'], ['COMPLETED', '2026-07-01']].map(([status, day], i) => ({ id: i, status, startsAt: at(day, '18:00'), endsAt: at(day, '19:30'), room: { id: 1, name: 'Hồ A' } })), ...over,
  })

  it('khách xem lịch buổi học và được đưa tới đăng nhập khi đăng ký', async () => {
    openApp('/classes/1', null, { '/bookings/classes/1': detail() })
    await see('Lớp học theo giáo án chuẩn', 'Đã hủy', 'Đã học', '4/10')
    await click('Đăng ký & thanh toán')
    await atPath('/login?next=%2Fclasses%2F1')
  })

  it('hội viên đăng ký: chờ thanh toán thì mở hộp thoại, đã xác nhận thì về Lớp của tôi', async () => {
    const order = { id: 9, orderNumber: 'DH9', status: 'PENDING_PAYMENT', originalAmount: '1', discountAmount: '0', finalAmount: '1', expiresAt: null, items: [], payments: [] }
    const routes = { '/bookings/classes/1': detail({ description: 'Mô tả lớp' }), 'POST /bookings/classes/1/register': { orderId: 9, status: 'PENDING_PAYMENT' }, '/orders/9': order, '/members/me/wallet': { balance: 5 }, '/promotions': [], '/bookings/registrations/me': [], '/waitlist/me': { items: [] } }
    const first = openApp('/member/browse/1', 'MEMBER', routes)
    await see('Chi tiết lớp học', 'Mô tả lớp')
    await click('Đăng ký & thanh toán')
    await see('Xác nhận đăng ký lớp', 'Thứ 2 18:00')
    await click('Hủy')
    await closed()
    await click('Đăng ký & thanh toán')
    await click('Tạo đơn & thanh toán')
    await see('DH9')
    await click('Đóng')
    await atPath('/member/classes')
    first.unmount()

    openApp('/member/browse/1', 'MEMBER', { ...routes, 'POST /bookings/classes/1/register': { orderId: 9, status: 'CONFIRMED' } })
    await click('Đăng ký & thanh toán')
    await click('Tạo đơn & thanh toán')
    await atPath('/member/classes')
  })

  it('lỗi đăng ký hiện tại chỗ; hết chỗ thì chuyển sang danh sách chờ', async () => {
    openApp('/classes/1', 'MEMBER', { '/bookings/classes/1': detail(), 'POST /bookings/classes/1/register': fail(409, 'Bạn bị trùng lịch', 'SCHEDULE_CONFLICT') })
    await click('Đăng ký & thanh toán')
    await click('Tạo đơn & thanh toán')
    await see('Bạn bị trùng lịch')
    on({ 'POST /bookings/classes/1/register': fail(409, 'Lớp đã đầy', 'CLASS_FULL') })
    await click('Đăng ký & thanh toán')
    await click('Tạo đơn & thanh toán')
    await click('Tham gia danh sách chờ')
    await sent('POST /group-classes/1/waitlist')
    await see('Đã vào danh sách chờ')
  })

  it('lớp hết chỗ: khách phải đăng nhập mới vào danh sách chờ', async () => {
    openApp('/classes/1', null, { '/bookings/classes/1': detail({ remainingSeats: 0 }) })
    await click('Tham gia danh sách chờ')
    await atPath('/login?next=%2Fclasses%2F1')
  })

  it('nhân viên chỉ xem; lỗi tải thì có nút thử lại', async () => {
    const first = openApp('/classes/1', 'COACH', { '/bookings/classes/1': detail({ coach: undefined }) })
    expect((await button('Chỉ hội viên được đăng ký')).disabled).toBe(true)
    first.unmount()
    openApp('/classes/1', null, { '/bookings/classes/1': fail(500, 'Hỏng') })
    await see('Không tải được dữ liệu', 'Hỏng')
    on({ '/bookings/classes/1': detail() })
    await click('Thử lại', area())
    await see('Hồ A')
  })
})
