import { fireEvent, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { asked, at, atPath, button, calls, click, closed, downloads, fail, field, file, fill, gone, on, openApp, options, row, see, sent, text, times } from '../support/app'

afterEach(() => { vi.useRealTimers(); window.location.hash = '' })

const sport = { id: 1, name: 'Bơi lội' }
const coach = { userId: 20, user: { id: 20, displayName: 'Trần Bình' } }
const order = (id: number, over: object = {}) => ({
  id, orderNumber: `DH${id}`, status: 'PENDING_PAYMENT', originalAmount: '1000000', discountAmount: '0', finalAmount: '1000000', expiresAt: at('2026-07-15', '10:15'), promotion: null,
  items: [{ id: 1, itemType: 'GROUP_CLASS', itemNameSnapshot: 'Bơi sáng', unitPrice: '1000000', discountAmount: '0', finalAmount: '1000000' }], payments: [], ...over,
})
const promos = [
  { id: 1, code: 'HE10', name: 'Hè', discountType: 'PERCENTAGE', discountValue: '10', maxDiscount: '50000', minOrderAmount: '200000' },
  { id: 2, code: 'GIAM50', name: 'Giảm thẳng', discountType: 'FIXED_AMOUNT', discountValue: 50000, status: 'ACTIVE' },
  { id: 3, code: 'CU', name: 'Cũ', discountType: 'PERCENTAGE', discountValue: 5, status: 'INACTIVE' },
  { id: 4, code: 'RIENG', name: 'Riêng', discountType: 'PERCENTAGE', discountValue: 5, isPublic: false },
]

describe('Tổng quan hội viên', () => {
  const session = { registrationId: 1, classId: 7, className: 'Bơi sáng', sport, coach: { displayName: 'Trần Bình' }, sessionId: 70, startsAt: at('2026-07-16', '07:00'), endsAt: at('2026-07-16', '08:30'), room: { name: 'Hồ A' } }

  it('hiện buổi kế tiếp, số dư, hoạt động và mở thanh toán đơn đang chờ', async () => {
    openApp('/member', 'MEMBER', {
      '/members/me/home': { profile: {}, nextSession: session, weekSchedule: [session], recommendations: [], privateRecommendations: [], activities: [
        { id: 'a', type: 'X', title: 'Cũ hơn', description: 'x', occurredAt: '2026-07-10T00:00:00Z' }, { id: 'b', type: 'X', title: 'Mới hơn', description: 'y', occurredAt: '2026-07-15T02:30:00Z' },
      ] },
      '/members/me/membership': { current: { endDate: '2026-12-31', plan: { name: 'Gói' } }, validUntil: '2026-12-31', pendingOrder: { id: 5 } }, '/members/me/wallet': { balance: 250000 }, '/orders/5': order(5), '/promotions': [],
    })
    await see('Sẵn sàng tập luyện, An?', 'tại Hồ A', 'Đến 31/12/2026', '250.000 ₫', '30 phút trước', '07:00–08:30')
    expect(text().indexOf('Mới hơn')).toBeLessThan(text().indexOf('Cũ hơn'))
    await click(/đang chờ thanh toán/)
    await see('Mã đơn DH5')
    await click('Đóng')
    await closed()
  })

  it('hội viên mới thấy gợi ý thay vì ô trống', async () => {
    openApp('/member', 'MEMBER', { '/members/me/home': { nextSession: null, weekSchedule: [], activities: [] }, '/members/me/membership': { current: null, validUntil: null, pendingOrder: null } })
    await see('Bạn chưa có buổi học nào', 'Tuần này còn trống', 'Chưa có hoạt động', 'Mua gói')
  })
})

describe('Lớp của tôi', () => {
  const reg = (id: number, status: string, over: object = {}) => ({
    id, status, price: '1200000', registeredAt: '2026-07-01', order: null,
    groupClass: { id, name: `Lớp ${id}`, startDate: '2026-07-10', endDate: '2026-08-30', sport, coach, sessions: [
      { id: id * 10 + 2, startsAt: at('2026-07-20', '18:00'), endsAt: at('2026-07-20', '19:30'), room: { name: 'Sân 2' } }, { id: id * 10 + 1, startsAt: at('2026-07-17', '18:00'), endsAt: at('2026-07-17', '19:30'), room: { name: 'Sân 1' } },
      { id: id * 10, startsAt: at('2026-07-13', '18:00'), endsAt: at('2026-07-13', '19:30'), room: { name: 'Sân 1' } },
    ] }, ...over,
  })
  const wait = (id: number, status: string, over: object = {}) => ({ id, status, position: 2, joinedAt: '2026-07-12T03:00:00Z', classId: id, groupClass: { id, name: `Chờ ${id}`, status: 'OPEN', startDate: '2026-08-01', endDate: '2026-09-01', tuitionFee: '900000', sport: { id: 2, name: 'Yoga' }, coach }, invitations: [], ...over })
  const routes = {
    '/bookings/registrations/me': [reg(1, 'CONFIRMED'), reg(2, 'PENDING_PAYMENT', { order: order(5) }), reg(3, 'CANCELLED')],
    '/waitlist/me': { items: [
      wait(11, 'OFFERED', { invitations: [{ id: 1, status: 'SENT', expiresAt: at('2026-07-15', '22:00'), order: { id: 6, orderNumber: 'DH6', status: 'PENDING_PAYMENT', expiresAt: null } }] }),
      wait(12, 'WAITING', { position: null, groupClass: { id: 12, name: 'Chờ 12', status: 'OPEN' } }),
    ] },
    '/orders/5': order(5), '/orders/6': order(6), '/promotions': [], '/members/me/wallet': { balance: 0 },
  }

  it('lọc, xem buổi sắp tới và hủy đăng ký', async () => {
    openApp('/member/classes', 'MEMBER', routes)
    await see('Còn 2 buổi · Đăng ký 01/07/2026', 'Hạn thanh toán 10:15 · 15/07/2026')
    expect(text()).not.toContain('Lớp 3') // đăng ký đã hủy không hiện ở đây
    await click('Buổi sắp tới')
    await see('Lớp 1 · 2 buổi')
    expect(text(document.querySelector('.modal')).indexOf('Sân 1')).toBeLessThan(text(document.querySelector('.modal')).indexOf('Sân 2'))
    await click('Đóng')
    await closed()

    await click('Lọc')
    expect(await options('Môn')).toEqual(['Tất cả môn', 'Bơi lội', 'Yoga'])
    await fill('Trạng thái', 'CONFIRMED')
    await gone('Lớp 2')
    await fill('Môn', 'Yoga')
    await see('Bạn chưa đăng ký lớp nào')
    await click('Đặt lại')
    await fill('Tìm lớp', 'lớp 2')
    await gone('Lớp 1')
    await click('Hủy đăng ký')
    await see('tối thiểu 48 giờ')
    await click('Hủy đăng ký')
    await sent('POST /bookings/registrations/2/cancel')
    await see('Đã hủy đăng ký. Khoản hoàn')
    await closed()
  })

  it('thanh toán đơn giữ chỗ từ danh sách', async () => {
    openApp('/member/classes', 'MEMBER', routes)
    await click(/^Thanh toán 1.000.000/)
    await see('Mã đơn DH5')
  })

  it('nhận chỗ / từ chối lời mời và xem danh sách chờ', async () => {
    openApp('/member/classes', 'MEMBER', { ...routes, 'POST /group-classes/11/waitlist/respond': ({ body }: { body: unknown }) => ((body as { accept: boolean }).accept ? { orderId: 6 } : {}) })
    await see('phản hồi trước 22:00 · 15/07/2026')
    await click('Nhận chỗ')
    await see('Vui lòng thanh toán để xác nhận')
    await click('Từ chối')
    await see('Đã phản hồi lời mời.')
    expect(await sent('POST /group-classes/11/waitlist/respond')).toEqual({ accept: false })
    await click('Lọc')
    await fill('Hiển thị', 'waitlist')
    await see('#2', 'Hạn phản hồi', 'Tham gia danh sách chờ 10:00 · 12/07/2026')
    await fill('Trạng thái', 'WAITING')
    await waitFor(() => expect(document.querySelectorAll('article')).toHaveLength(1))
    await fill('Trạng thái', '')
    await click('Thanh toán')
    await see('Mã đơn DH6')
  })

  it('không có đăng ký hay danh sách chờ', async () => {
    openApp('/member/classes', 'MEMBER', { '/bookings/registrations/me': [], '/waitlist/me': { items: [] } })
    await see('Hàng chục lớp nhóm')
    await click('Lọc')
    await fill('Hiển thị', 'waitlist')
    await see('Không có danh sách chờ')
  })
})

describe('Thanh toán đơn hàng', () => {
  const open = (over: object = {}, routes: object = {}) => openApp('/member/membership', 'MEMBER', {
    '/members/me/membership': { current: null, upcoming: [], validUntil: null, history: [], pendingOrder: { id: 5, orderNumber: 'DH5', finalAmount: '1000000', expiresAt: '', plan: { name: 'Gói 1 tháng' } } },
    '/memberships/plans': [], '/orders/5': order(5, over), '/promotions': promos, '/members/me/wallet': { balance: 5_000_000 }, ...routes,
  })

  it('áp mã khuyến mãi bằng tay hoặc chọn nhanh; trả bằng ví', async () => {
    open({}, { 'POST /orders/5/promotion': fail(400, 'Mã không hợp lệ'), 'POST /orders/5/wallet-payments': { remainingAmount: 0 } })
    await click('Thanh toán')
    await see('Giảm 10% tối đa 50.000 ₫ · đơn từ 200.000 ₫', 'Giảm 50.000 ₫', 'Chỗ được giữ trong 15:00')
    expect(text()).not.toContain('CU')
    expect(text()).not.toContain('RIENG')
    await click('Áp dụng')
    await see('Nhập mã khuyến mãi')
    await fill('Mã khuyến mãi', 'sai')
    await click('Áp dụng')
    await see('Mã không hợp lệ')
    expect(await sent('POST /orders/5/promotion')).toEqual({ code: 'SAI' })
    on({ 'POST /orders/5/promotion': {}, '/orders/5': order(5, { finalAmount: '950000', discountAmount: '50000', promotion: { code: 'GIAM50', name: 'Giảm thẳng' } }) })
    await click(/^GIAM50/)
    await see('Đã áp dụng mã khuyến mãi', '−50.000 ₫')
    await click('Thanh toán')
    expect(await sent('POST /orders/5/wallet-payments')).toEqual({ amount: 950000 })
    await see('Thanh toán thành công!')
    await closed()
  })

  it('ví không đủ thì mặc định VNPay; đã trả một phần thì chỉ thu phần còn lại', async () => {
    open({ payments: [{ id: 1, amount: '400000', status: 'SUCCESS', channel: 'WALLET', paidAt: null }] }, { '/members/me/wallet': { balance: 100000 }, 'POST /orders/5/payments/vnpay': { paymentUrl: '#vnpay' } })
    await click('Thanh toán')
    await see('Đã thanh toán −400.000 ₫', '600.000 ₫', 'Ví không đủ số dư')
    expect(text()).not.toContain('HE10') // đã trả một phần thì không đổi mã được nữa
    await click(/^Ví Sportigo/)
    expect((await button('Thanh toán')).disabled).toBe(true)
    await click(/^VNPay/)
    await click('Thanh toán')
    await waitFor(() => expect(window.location.hash).toBe('#vnpay'))
    await click('Nạp thêm')
    await atPath('/member/wallet')
  })

  it('ví trả thiếu thì báo số còn lại', async () => {
    open({}, { 'POST /orders/5/wallet-payments': { remainingAmount: 200000 } })
    await click('Thanh toán')
    await see('Mã đơn DH5', '5.000.000 ₫')
    await click('Thanh toán')
    await see('Đã trừ ví. Còn lại 200.000 ₫')
  })

  it('đơn hết hạn bị khóa; đơn không tải được thì báo lỗi', async () => {
    const view = open({ expiresAt: at('2026-07-15', '09:00') })
    await click('Thanh toán')
    await see('Đơn đã hết hạn giữ chỗ.')
    expect((await button('Thanh toán')).disabled).toBe(true)
    view.unmount()
    open({}, { '/orders/5': fail(404, 'Không tìm thấy đơn') })
    await click('Thanh toán')
    await see('Không tìm thấy đơn')
  })

  it('trang kết quả VNPay: thành công, chưa hoàn tất và không hợp lệ', async () => {
    const first = openApp('/member/payments/result?vnp_TxnRef=9', 'MEMBER', {
      '/payments/vnpay/verify': { valid: true, confirmed: true, paymentStatus: 'SUCCESS', orderId: 5 },
      '/orders/5': order(5, { status: 'PAID', payments: [{ id: 1, amount: '1', status: 'SUCCESS', channel: 'ONLINE', paidAt: at('2026-07-15', '09:58') }] }),
    })
    await see('Thanh toán thành công', 'DH5', 'Bơi sáng', '09:58 · 15/07/2026')
    expect(await asked('/payments/vnpay/verify', { vnp_TxnRef: '9' })).toBeTruthy()
    first.unmount()

    const second = openApp('/member/payments/result', 'MEMBER', { '/payments/vnpay/verify': { valid: true, confirmed: false, paymentStatus: 'FAILED', orderId: 5, responseCode: '24' }, '/orders/5': order(5), '/promotions': [], '/members/me/wallet': { balance: 0 } })
    await see('Thanh toán chưa hoàn tất', 'Mã phản hồi VNPay: 24')
    await click('Thử lại')
    await see('Mã đơn DH5')
    await click('Đóng')
    await closed()
    second.unmount()

    const third = openApp('/member/payments/result', 'MEMBER', { '/payments/vnpay/verify': { valid: false, confirmed: false } })
    await see('Giao dịch không hợp lệ')
    third.unmount()
    openApp('/member/payments/result', 'MEMBER', { '/payments/vnpay/verify': fail(400, 'Thiếu tham số') })
    await see('Thiếu tham số', 'Thanh toán chưa hoàn tất')
  })
})

describe('Khóa 1–1 của hội viên', () => {
  const course = (id: number, over: object = {}) => ({ id, name: `Khóa ${id}`, price: '6000000', totalSessions: 12, sessionDurationMinutes: 90, validityDays: 90, status: 'ACTIVE', sport, coaches: [{ customPrice: null, coach }, { customPrice: '7000000', coach: { userId: 21, user: { id: 21, displayName: 'Võ Hà' } } }], ...over })
  const enrollment = (over: object = {}) => ({
    id: 3, status: 'ACTIVE', purchasedSessions: 12, remainingSessions: 9, purchasedPrice: '6000000', startDate: '2026-07-01', expiryDate: '2026-09-30', coach, privateCourse: course(1),
    schedules: [
      { id: 31, dayOfWeek: 5, startTime: '1970-01-01T17:30:00.000Z', endTime: '1970-01-01T19:00:00.000Z', effectiveFrom: '2026-07-01', effectiveTo: '2026-08-07', status: 'ACTIVE', room: { name: 'Phòng 1–1 A' },
        exceptions: [
          { id: 1, sessionDate: '2026-07-17', action: 'CANCELLED', reason: 'Bận việc', changedAt: at('2026-07-14', '08:00') },
          { id: 2, sessionDate: '2026-07-24', action: 'RESCHEDULED', rescheduledStartsAt: at('2026-07-26', '09:00'), rescheduledEndsAt: at('2026-07-26', '10:30'), newRoom: { name: 'Phòng B' }, reason: null },
          { id: 3, sessionDate: '2026-07-03', action: 'RESCHEDULED', rescheduledStartsAt: at('2026-07-05', '09:00') },
        ],
        attendances: [
          { id: 91, sessionDate: '2026-07-10', status: 'PENDING_CONFIRMATION', startsAt: at('2026-07-10', '17:30'), completedAt: at('2026-07-14', '19:00') },
          { id: 92, sessionDate: '2026-07-08', status: 'DISPUTED', startsAt: at('2026-07-08', '17:30'), disputeReason: 'Tôi không học' },
          { id: 93, sessionDate: '2026-07-06', status: 'REJECTED', startsAt: at('2026-07-06', '17:30'), disputeReason: 'HLV vắng', resolutionNote: 'Đã hoàn buổi', resolvedAt: at('2026-07-07', '09:00') },
          { id: 94, sessionDate: '2026-07-04', status: 'CONFIRMED', startsAt: at('2026-07-04', '17:30'), disputeReason: 'Nhầm', resolutionNote: 'Có camera' },
        ] },
      { id: 32, dayOfWeek: 1, startTime: '07:00', endTime: '08:30', effectiveFrom: '2026-08-01', effectiveTo: '2026-08-03', status: 'ACTIVE', room: { name: 'Phòng C' } },
      { id: 33, dayOfWeek: 1, startTime: '07:00', endTime: '08:30', effectiveFrom: '2026-07-01', effectiveTo: '2026-08-30', status: 'CANCELLED', room: { name: 'Phòng D' } },
    ], ...over,
  })

  it('danh sách khóa đang mở, khóa của tôi và nhắc xác nhận buổi', async () => {
    openApp('/member/private-courses', 'MEMBER', {
      '/private-courses': [course(1), course(2, { status: 'INACTIVE' }), course(3, { coaches: undefined, description: 'Mô tả riêng' })],
      '/private-courses/enrollments': [enrollment()], '/private-courses/attendances/pending': { items: [{ id: 91, enrollmentId: 3 }] }, '/private-courses/enrollments/3': enrollment(),
    })
    await see('Khóa 1', 'Mô tả riêng', '0 HLV phụ trách', 'đang chờ bạn xác nhận')
    expect(text()).not.toContain('Khóa 2')
    await click(/^Khóa của tôi/)
    await see('Đã học 3/12 buổi · còn 9', 'T6·17:30–19:00·Phòng 1–1 A')
    expect(text()).not.toContain('Phòng D')
    await click('Xem ngay')
    await atPath('/member/enrollments/3?tab=history')
  })

  it('chưa có khóa nào thì dẫn sang danh sách đang mở', async () => {
    openApp('/member/private-courses?tab=mine', 'MEMBER', { '/private-courses': [], '/private-courses/enrollments': [] })
    await click('Chọn khóa học')
    await see('Chưa có khóa 1–1 mở đăng ký')
  })

  describe('đặt lịch', () => {
    const preview = { price: '7000000', totalSessions: 12, expiryDate: '2026-10-14', occurrences: [{ startsAt: at('2026-07-17', '07:00'), endsAt: at('2026-07-17', '08:30'), shiftCode: 'S1' }] }
    const fillForm = async () => {
      await click(/^Chọn HLV/)
      await click(/Võ Hà/)
      await click('Thứ 6 07:00–08:30')
    }
    it('kiểm tra lịch trống rồi tạo đơn và thanh toán', async () => {
      openApp('/member/private-courses/1', 'MEMBER', { '/private-courses/1': course(1), 'POST /private-courses/1/enroll/preview': fail(409, 'HLV bận ca này'), 'POST /private-courses/1/enroll': { order: { id: 5 }, enrollment: { status: 'PENDING_PAYMENT' } }, '/orders/5': order(5), '/promotions': [], '/members/me/wallet': { balance: 0 }, '/private-courses': [], '/private-courses/enrollments': [] })
      await click('Kiểm tra lịch trống')
      await see('Chọn huấn luyện viên, ngày bắt đầu và ít nhất một ca học.')
      await fillForm()
      await see('7.000.000 ₫') // học phí theo HLV đã chọn
      await click('Chủ nhật 09:00–10:30')
      await see('Đã chọn 2 ca/tuần')
      await click('Chủ nhật 09:00–10:30')
      fireEvent.change(document.querySelector('#start-date')!, { target: { value: '2026-07-17' } })
      await click('Kiểm tra lịch trống')
      await see('HLV bận ca này')
      on({ 'POST /private-courses/1/enroll/preview': preview })
      await click('Kiểm tra lịch trống')
      await see('1/12', '14/10/2026', 'Tháng 7/2026 · Ca S1')
      await click('Đổi lịch')
      await click('Kiểm tra lịch trống')
      await click('Đăng ký & thanh toán')
      expect(await sent('POST /private-courses/1/enroll')).toEqual({ coachId: 21, startDate: '2026-07-17', schedules: [{ dayOfWeek: 5, shiftCode: 'S1' }] })
      await see('Mã đơn DH5')
      await click('Đóng')
      await atPath('/member/private-courses?tab=mine')
    })

    it('khóa miễn phí kích hoạt ngay; lỗi tạo đơn hiện tại chỗ', async () => {
      openApp('/member/private-courses/1', 'MEMBER', { '/private-courses/1': course(1), 'POST /private-courses/1/enroll/preview': preview, 'POST /private-courses/1/enroll': fail(409, 'Vừa có người đặt'), '/private-courses': [], '/private-courses/enrollments': [] })
      await fillForm()
      await click('Kiểm tra lịch trống')
      await click('Đăng ký & thanh toán')
      await see('Vừa có người đặt')
      on({ 'POST /private-courses/1/enroll': { order: { id: 5 }, enrollment: { status: 'ACTIVE' } } })
      await click('Đăng ký & thanh toán')
      await atPath('/member/private-courses?tab=mine')
    })

    it('khóa chưa có HLV không đặt được; khóa không tồn tại báo lỗi và thử lại được', async () => {
      const view = openApp('/member/private-courses/1', 'MEMBER', { '/private-courses/1': course(1, { coaches: [] }) })
      await see('Khóa chưa có huấn luyện viên phụ trách.')
      expect((await button('Kiểm tra lịch trống')).disabled).toBe(true)
      view.unmount()
      openApp('/member/private-courses/9', 'MEMBER', { '/private-courses/9': fail(404, 'Không tìm thấy khóa') })
      await see('Không tìm thấy khóa')
      on({ '/private-courses/9': course(9) })
      await click('Thử lại')
      await see('Khóa 9')
    })
  })

  describe('chi tiết', () => {
    const routes = { '/private-courses/enrollments/3': enrollment(), '/private-enrollments/3/plans': [{ id: 8, status: 'ACTIVE', workoutPlan: { id: 1, name: 'Giáo án bơi', level: 'BEGINNER', durationWeeks: 2 } }, { id: 9 }],
      '/members/me/training': { assessments: [], planAssignments: [{ id: 8, workoutPlan: { items: [{ id: 1, weekNumber: 1, sessionNumber: 1, title: 'Khởi động', content: 'Nhẹ' }] }, completedItems: [{ workoutPlanItemId: 1 }] }] } }

    it('buổi sắp tới gồm buổi hủy, buổi dời; hủy và dời buổi', async () => {
      openApp('/member/enrollments/3', 'MEMBER', routes)
      await see('Đã dời sang 26/07', 'Dời từ 24/07', '07:00 – 08:30')
      expect(document.querySelectorAll('.occ-list li')).toHaveLength(6) // 17, 24, 26 (dời), 31/7, 3/8, 7/8
      fireEvent.click((await row('Đã hủy')).querySelector('button')!)
      await see('Buổi học đã hủy', 'Bận việc', '08:00 · 14/07/2026')
      await click('Đóng')
      await closed()
      fireEvent.click((await row('Đã dời sang')).querySelector('button')!)
      await see('Buổi học đã dời', '09:00–10:30', 'Phòng B')
      await click('Đóng')
      await closed()

      await click('Hủy / dời buổi')
      await fill('Lý do', 'Tôi bận')
      await click('Xác nhận')
      expect(await sent('PATCH /private-courses/enrollments/3/schedules/31/occurrences/2026-07-31')).toEqual({ action: 'CANCELLED', reason: 'Tôi bận' })
      await see('Đã hủy buổi học')
      await closed()
      await click('Hủy / dời buổi')
      await fill('Thao tác', 'RESCHEDULED')
      await fill('Lý do', 'Đi công tác')
      expect((await button('Xác nhận')).disabled).toBe(true)
      await fill('Thời gian mới', '2026-08-02T09:00')
      await click('Xác nhận')
      await see('Đã dời buổi học')
      expect(calls.filter((c) => c.method === 'PATCH').at(-1)!.body).toEqual({ action: 'RESCHEDULED', reason: 'Đi công tác', newStartsAt: at('2026-08-02', '09:00') })
    })

    it('lịch sử: xác nhận, khiếu nại và xem kết quả khiếu nại', async () => {
      openApp('/member/enrollments/3?tab=history', 'MEMBER', routes)
      await see('Hệ thống tự xác nhận lúc 19:00 · 16/07/2026', 'Không tính')
      await click('Đã học')
      await sent('POST /private-courses/attendances/91/confirm')
      await click('Khiếu nại')
      await fill('Lý do', 'Tôi không tham gia')
      await click('Gửi khiếu nại')
      expect(await sent('POST /private-courses/attendances/91/dispute')).toEqual({ reason: 'Tôi không tham gia' })
      await closed()
      for (const [item, ...expected] of [
        ['Thứ Tư', 'Đang chờ quản lý xử lý', 'Tôi không học'], ['Thứ Hai', 'hoàn lại vào gói', 'Đã hoàn buổi', '09:00 · 07/07/2026'], ['Thứ Bảy', 'Giữ buổi', 'Có camera'],
      ]) {
        fireEvent.click([...(await row(item)).querySelectorAll('button')].at(-1)!)
        await see(...expected)
        await click('Đóng')
        await closed()
      }
    })

    it('tab giáo án hiện tiến độ từng tuần', async () => {
      openApp('/member/enrollments/3?tab=plans', 'MEMBER', routes)
      await see('Giáo án bơi', 'Chưa có tiến độ')
      await click('Xem nội dung')
      await see('Khởi động', 'Đã xong')
      await click(/^Tuần 2/)
      await see('Tuần 2 chưa có nội dung')
      await click('Thu gọn')
      await gone('Tuần 2 chưa có nội dung')
    })

    it('khóa mới: chưa có buổi, lịch sử và giáo án; khóa không tồn tại', async () => {
      const view = openApp('/member/enrollments/3', 'MEMBER', { ...routes, '/private-courses/enrollments/3': enrollment({ schedules: [] }), '/private-enrollments/3/plans': [] })
      await see('Không còn buổi sắp tới')
      await click(/^Lịch sử buổi học/)
      await see('Chưa có buổi nào được ghi nhận')
      await click(/^Giáo án/)
      await see('HLV chưa giao giáo án')
      view.unmount()
      openApp('/member/enrollments/4', 'MEMBER', { '/private-courses/enrollments/4': fail(404, 'Không có khóa') })
      await see('Không có khóa')
    })
  })
})

describe('Tài khoản hội viên', () => {
  it('tiến độ tập luyện: lọc theo khóa, xem giáo án và đánh giá', async () => {
    const assignment = (id: number, name: string) => ({ id, status: 'ACTIVE', workoutPlan: { id, name: `Giáo án ${name}`, level: 'ADVANCED', durationWeeks: 1, sport, items: [{ id: 5, weekNumber: 1, sessionNumber: 2, title: 'Bơi sải', content: 'x', sets: 3, repetitions: 10, durationMinutes: 20 }] }, completedItems: [], progress: { totalItems: 4, completedItems: 1, percentage: 25 }, enrollment: { course: { name }, coach: { displayName: 'Trần Bình' } } })
    const view = openApp('/member/training', 'MEMBER', { '/members/me/training': { planAssignments: [assignment(1, 'Khóa A'), assignment(2, 'Khóa B')], assessments: [
      { id: 1, assessmentDate: '2026-07-10', score: 8, coachComment: 'Tốt', recommendation: 'Tăng tải', nextAssessmentDate: '2026-08-10', coach: { displayName: 'Trần Bình' }, metricValues: [{ definitionId: 1, name: 'Cân nặng', unit: 'kg', value: '62.5', direction: 'DOWN' }], context: { name: 'Khóa A' } },
      { id: 2, assessmentDate: '2026-07-11', coachComment: 'Khá', coach: { displayName: 'Võ Hà' }, metricValues: [] },
    ] } })
    await see('Giáo án Khóa A', 'Giáo án Khóa B', 'Hoàn thành 1/4 nội dung · 25%')
    await fill('Khóa học', 'Khóa A')
    await gone('Giáo án Khóa B')
    await click('Xem nội dung')
    await see('3 hiệp', '10 lần', '20 phút', 'Chưa tập')
    await click(/^Đánh giá tiến bộ/)
    await see('62,5 kg', 'Tăng tải', 'Lần tới 10/08/2026')
    expect(text()).not.toContain('Võ Hà')
    view.unmount()
    openApp('/member/training', 'MEMBER', { '/members/me/training': { planAssignments: [], assessments: [] } })
    await see('Chưa có giáo án')
    await click(/^Đánh giá tiến bộ/)
    await see('Chưa có đánh giá')
  })

  it('lịch sử điểm danh: lọc theo lớp, buổi, trạng thái', async () => {
    const session = (id: number, day: string, status = 'COMPLETED') => ({ id, status, startsAt: at(day, '07:00'), endsAt: at(day, '08:30') })
    openApp('/member/attendance', 'MEMBER', {
      '/attendance/classes': [{ id: 7, name: 'Bơi sáng', sport }, { id: 8, name: 'Lớp lẻ' }], '/group-classes/7/sessions': [session(1, '2026-07-06'), session(2, '2026-07-08'), session(3, '2026-07-10', 'CANCELLED'), session(4, '2026-07-20', 'SCHEDULED')],
      '/attendance': { items: [{ id: 1, status: 'PRESENT', note: 'Tới sớm', session: session(1, '2026-07-06'), class: { name: 'Bơi sáng' } }, { id: 2, status: 'ABSENT' }], total: 45 }, '/attendance/summary': { total: 10, present: 8, absent: 2, attendanceRate: 80 },
    })
    await see('80%', 'Tới sớm')
    await click('Trang sau')
    await asked('/attendance', { page: '2' })
    await click('Lọc')
    await fill('Lớp', 7)
    await asked('/attendance', { classId: '7', page: '1' })
    await waitFor(async () => expect(await options('Buổi')).toEqual(['Mọi buổi', expect.stringContaining('8 tháng 7'), expect.stringContaining('6 tháng 7')]))
    await fill('Buổi', 2)
    await asked('/attendance/summary', { classId: '7', sessionId: '2' })
    expect(await options('Trạng thái')).toEqual(['Mọi trạng thái (10)', 'Có mặt (8)', 'Vắng (2)'])
    on({ '/attendance': { items: [], total: 0 } })
    await fill('Trạng thái', 'ABSENT')
    await see('Không có buổi nào')
    await click('Đặt lại')
    await button('Lọc') // hết số đếm bộ lọc
    expect((await field('Lớp')).value).toBe('')
  })

  it('gói hội viên: thẻ đang hiệu lực, gói nối tiếp, mua thêm, gói đã dùng và check-in', async () => {
    const sub = (id: number, over: object = {}) => ({ id, status: 'ACTIVE', price: '500000', startDate: '2026-07-01', endDate: '2026-07-31', plan: { name: `Gói ${id}`, durationMonths: 1 }, ...over })
    const base = { current: sub(1), upcoming: [sub(2, { startDate: '2026-08-01' })], validUntil: '2026-08-31', pendingOrder: null, history: [sub(3, { status: 'EXPIRED' })] }
    openApp('/member/membership', 'MEMBER', { '/members/me/membership': base, '/memberships/plans': [1, 3, 6].map((m) => ({ id: m, name: `Bán ${m}`, durationMonths: m, price: m * 500000, status: 'ACTIVE', description: 'x' })), '/members/me/check-ins': { items: [{ id: 1, checkedInAt: at('2026-07-14', '06:30'), method: 'CODE', checkedInBy: 'Lê Chi' }], total: 25, limit: 20 } })
    await see('MB000010', '31/08/2026', 'Gói 2 (01/08/2026)', 'Phổ biến nhất')
    expect(document.querySelector('[role="progressbar"]')?.getAttribute('aria-label')).toBe('Thời gian đã dùng, còn 16/30 ngày')
    await click(/^Gói đã dùng/)
    await see('Gói 3', 'Hết hạn')
    await click(/^Lịch sử check-in/)
    await see('06:30 · 14/07/2026', 'Lê Chi')
    await click('Trang sau')
    await asked('/members/me/check-ins', { page: '2' })
  })

  it('chưa có gói nào', async () => {
    openApp('/member/membership?tab=history', 'MEMBER', { '/members/me/membership': { current: null, upcoming: [], validUntil: null, pendingOrder: null, history: [] }, '/memberships/plans': [], '/members/me/check-ins': { items: [], total: 0, limit: 20 } })
    await see('Chưa kích hoạt', 'Chưa có gói hiệu lực', 'Chưa có gói đã dùng')
  })

  describe('ví & thanh toán', () => {
    const tx = (id: number, type: string) => ({ id, type, amount: '100000', balanceAfter: '0', description: id === 1 ? 'Nạp qua VNPay' : null, createdAt: '2026-07-14T03:00:00Z' })
    it('giao dịch ví và nạp tiền', async () => {
      openApp('/member/wallet', 'MEMBER', { '/members/me/wallet': { balance: 300000, transactions: [tx(1, 'TOP_UP_CREDIT'), tx(2, 'ORDER_DEBIT'), tx(3, 'ORDER_DEBIT_REVERSAL'), tx(4, 'LA')], total: 20 }, 'POST /wallet/top-ups/vnpay': { paymentUrl: '#topup' } })
      await see('300.000 ₫', '+100.000 ₫', '−100.000 ₫', 'Nạp qua VNPay')
      await click('Trang sau')
      await asked('/members/me/wallet', { page: '2' })
      await click('Nạp tiền')
      await fill('Hoặc nhập số tiền (VND)', '5000')
      await see('Số tiền từ 10.000 đến 50.000.000 VND')
      expect((await button('Tiếp tục với VNPay')).disabled).toBe(true)
      await click('500.000 ₫')
      expect((await field('Hoặc nhập số tiền (VND)')).value).toBe('500.000')
      await click('Tiếp tục với VNPay')
      expect(await sent('POST /wallet/top-ups/vnpay')).toEqual({ amount: 500000 })
      await waitFor(() => expect(window.location.hash).toBe('#topup'))
      await click('Hủy')
      await closed()
    })

    it('ví trống mời nạp lần đầu', async () => {
      openApp('/member/wallet', 'MEMBER', { '/members/me/wallet': { balance: 0, transactions: [], total: 0 } })
      await click('Nạp tiền lần đầu')
      await see('Nạp tiền vào ví')
      await click('Đóng')
      await closed()
    })

    it('thanh toán: tải hóa đơn và gửi yêu cầu hoàn tiền', async () => {
      const pay = (id: number, over: object = {}) => ({ id, amount: '900000', status: 'SUCCESS', channel: 'ONLINE', createdAt: '2026-07-10T03:00:00Z', paidAt: null, reference: 'x', order: { id, orderNumber: `DH${id}`, invoice: { id: id * 10, invoiceNumber: 'HD' }, items: [{ id: id * 100, itemType: 'GROUP_CLASS', itemNameSnapshot: 'Bơi sáng', finalAmount: '900000' }] }, ...over })
      openApp('/member/wallet?tab=payments', 'MEMBER', { '/members/me/wallet': { balance: 0, transactions: [], total: 0 }, '/payments': { items: [pay(1), pay(2, { status: 'FAILED', channel: 'KHAC', order: { id: 2, orderNumber: 'DH2', items: [] } })], total: 16 }, '/invoices/10/pdf': file('hd-10.pdf') })
      await click('Tải hóa đơn')
      await waitFor(() => expect(downloads).toEqual(['hd-10.pdf']))
      on({ '/invoices/10/pdf': fail(404, 'Chưa có hóa đơn') })
      await click('Tải hóa đơn')
      await see('Chưa có hóa đơn')
      await click('Hoàn tiền')
      await see('Lớp nhóm: Bơi sáng', 'Tối đa 900.000 ₫')
      await fill('Số tiền đề nghị hoàn', 1_000_000)
      await see('Vượt quá số tiền có thể hoàn')
      await fill('Số tiền đề nghị hoàn', 500000)
      await fill('Lý do', 'Tôi chuyển nhà')
      await click('Gửi yêu cầu')
      expect(await sent('POST /order-items/100/refund-requests')).toEqual({ requestedAmount: 500000, reason: 'Tôi chuyển nhà' })
      await closed()
      await click('Hoàn tiền')
      await click('Hủy')
      await closed()
      await click('Trang sau')
      await asked('/payments', { page: '2' })
    })

    it('theo dõi yêu cầu hoàn tiền', async () => {
      const refund = (id: number, over: object = {}) => ({ id, status: 'REQUESTED', requestedAmount: '500000', reason: `Lý do ${id}`, requestedAt: '2026-07-14T03:00:00Z', orderItem: { itemType: 'GROUP_CLASS', itemNameSnapshot: 'Bơi', order: { orderNumber: 'DH1' } }, ...over })
      openApp('/member/wallet', 'MEMBER', { '/members/me/wallet': { balance: 0, transactions: [], total: 0 }, '/refund-requests/me': [refund(1), refund(2, { status: 'REJECTED' }), refund(3, { status: 'COMPLETED', approvedAmount: '400000', reviewNote: 'Đã trừ phí' })] })
      await click('Yêu cầu hoàn tiền')
      await see('Chưa duyệt', 'Không duyệt', 'Duyệt 400.000 ₫', 'Phản hồi: Đã trừ phí')
      on({ '/payments': { items: [], total: 0 } })
      await click('Thanh toán & hóa đơn')
      await see('Chưa có thanh toán')
      await atPath('/member/wallet?tab=payments')
      expect(times('/refund-requests/me')).toBe(1)
    })
  })
})
