import { fireEvent, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { asked, at, button, click, closed, dialog, downloads, fail, field, file, fill, gone, on, openApp, options, row, see, sent, text, times } from '../support/app'

afterEach(() => { vi.useRealTimers() })

const today = (hm: string) => at('2026-07-15', hm)

describe('Lương & hiệu suất', () => {
  const slip = (id: number, month: string, over: object = {}) => ({ id, periodId: id, staffId: 20, role: 'COACH', staffName: 'Trần Bình', staffCode: 'HLV01', baseSalary: '10000000', scheduledUnits: 20, absentUnits: 2, absenceDeduction: '500000', makeupCredit: '100000', allowanceTotal: '300000', deductionTotal: '200000', netAmount: '9700000', period: { month, approvedAt: null }, ...over })

  it('HLV xem phiếu lương theo tháng, tải PDF và hiệu suất', async () => {
    openApp('/coach/payroll', 'COACH', { '/payroll/me/payslips': [slip(1, '2026-06')], '/payroll/me/performance': { performance: { groupSessionsHeld: 12, groupSessionsMarked: 10, attendanceRate: 0.875, activeTrainees: 30, privateSessions: 4 } }, '/payroll/me/payslips/2026-06/pdf': file() })
    await see('Tháng này chưa có phiếu lương')
    await asked('/payroll/me/performance', { from: '2026-07-01', to: '2026-07-15' })
    expect(await options('Lọc theo tháng')).toEqual(['Tháng 7/2026 (tháng này)', 'Tháng 6/2026'])
    await fill('Lọc theo tháng', '2026-06')
    await asked('/payroll/me/performance', { from: '2026-06-01', to: '2026-06-30' })
    await see('−700.000 ₫', '9.700.000 ₫') // khấu trừ gồm cả trừ vắng
    await click('Tải phiếu lương PDF')
    await waitFor(() => expect(downloads).toEqual(['payslip-2026-06.pdf']))
    expect(dialog()).toBeNull() // bấm nút không mở chi tiết
    fireEvent.click(await row('9.700.000'))
    await see('Phiếu lương Tháng 6/2026', '18/20 (vắng 2)', 'Buổi dạy')
    on({ '/payroll/me/payslips/2026-06/pdf': fail(404, 'Chưa có tệp') })
    await click('Tải PDF')
    await see('Chưa có tệp')
    await click('Đóng')
    await closed()
    await click('Hiệu suất')
    await see('88%', '10/12', 'Học viên đang theo', 'Đánh giá tiến bộ—')
  })

  it('lễ tân có bộ chỉ số riêng; chưa có số liệu thì báo trống', async () => {
    const view = openApp('/staff/payroll', 'RECEPTIONIST', { '/payroll/me/payslips': [], '/payroll/me/performance': { performance: { supportResolved: 3, supportInProgress: 1, avgResolutionHours: 2.5, cashCollected: '5000000', cashPayments: 7, membersCreated: 2 } } })
    await click('Hiệu suất')
    await see('75%', '3/4 yêu cầu đã xử lý xong', '2,5 giờ', '5.000.000 ₫', '7 lượt thu tiền mặt')
    view.unmount()
    const none = openApp('/staff/payroll', 'RECEPTIONIST', { '/payroll/me/payslips': [], '/payroll/me/performance': { performance: {} } })
    await click('Hiệu suất')
    await see('0%', 'Thời gian TB—')
    none.unmount()
    openApp('/coach/payroll', 'COACH', { '/payroll/me/payslips': [], '/payroll/me/performance': { performance: null } })
    await click('Hiệu suất')
    await see('Chưa có số liệu hiệu suất')
  })
})

describe('Check-in', () => {
  const member = { id: 10, displayName: 'Nguyễn An', memberCode: 'MB000010' }
  const result = (over: object = {}) => ({ id: 1, checkedInAt: today('09:59'), alreadyCheckedIn: false, daysRemaining: 20, member, subscription: { plan: { name: 'Gói 1 tháng' }, endDate: '2026-08-04' }, ...over })

  it('check-in bằng mã, báo lỗi và tra cứu lịch sử', async () => {
    openApp('/staff/check-in', 'RECEPTIONIST', { '/check-ins': { items: [{ ...result(), method: 'MANUAL', checkedInBy: 'Lê Chi' }], total: 31 }, 'POST /check-ins': fail(409, 'Hội viên chưa có hiệu lực', 'NO_ACTIVE_MEMBERSHIP') })
    await see('09:59 · 15/07/2026', 'Lê Chi')
    await click('Check-in')
    const submit = () => fireEvent.submit(document.querySelector('.checkin-form')!)
    await fill('Mã hội viên', 'mb')
    submit()
    await see('Mã hội viên gồm ít nhất 3 ký tự')
    await fill('Mã hội viên', 'mb000010')
    submit()
    await see('Không thể check-in', 'Hướng dẫn hội viên mua gói')
    on({ 'POST /check-ins': result() })
    submit()
    await see('còn 20 ngày', '04/08/2026', 'Check-in lúc')
    expect(await sent('POST /check-ins')).toEqual({ memberCode: 'MB000010', method: 'MANUAL' })
    expect((await field('Mã hội viên')).value).toBe('')
    on({ 'POST /check-ins': result({ alreadyCheckedIn: true, subscription: undefined }) })
    await fill('Mã hội viên', 'MB000010')
    submit()
    await see('Đã check-in gần đây lúc')
    await new Promise((r) => setTimeout(r, 60))
    expect(document.activeElement).toBe(await field('Mã hội viên'))
    await click('Đóng')
    await closed()
    await click('Check-in')
    await gone('Đã check-in gần đây lúc') // mở lại thì sạch kết quả cũ
    fireEvent.keyDown(document, { key: 'Escape' })
    await closed()

    await click('Trang 3')
    await asked('/check-ins', { page: '3' })
    on({ '/check-ins': { items: [], total: 0 } })
    await fill('Lọc thời gian', '7d')
    await fill('Tên hoặc mã hội viên…', 'an')
    await asked('/check-ins', { period: '7d', q: 'an', page: '1' })
    await see('Không có lượt check-in phù hợp')
  })
})

const shift = (id: number, day: string, over: object = {}) => ({ id, startsAt: at(day, '08:00'), endsAt: at(day, '12:00'), status: 'SCHEDULED', attendance: 'UPCOMING', canClockIn: false, canClockOut: false, lateMinutes: 0, earlyLeaveMinutes: 0, workedMinutes: null, pendingAdjustment: null, ...over })

describe('Tổng quan lễ tân', () => {
  it('gom check-in hôm nay, hỗ trợ mới và ca làm', async () => {
    openApp('/staff', 'RECEPTIONIST', {
      '/check-ins': { items: [{ id: 1, checkedInAt: today('07:00'), member: { displayName: 'Nguyễn An', memberCode: 'MB1' } }, { id: 2, checkedInAt: at('2026-07-14', '07:00'), member: { displayName: 'Lý Bảo', memberCode: 'MB2' } }], total: 2 },
      '/support-requests': { items: [], total: 4 }, '/users': { items: [], total: 1250 }, '/staff-shifts/me': { items: [shift(1, '2026-07-15'), shift(2, '2026-07-15', { canClockOut: true, attendance: 'WORKING' })] },
    })
    await see('Chào mừng quay lại, Chi!', 'đang làm. Hôm nay đã có 1 lượt check-in', '1.250', 'Yêu cầu hỗ trợ mới4', 'Ca làm chưa kết thúc1', 'Lý Bảo')
  })

  it('ngày không có ca và chưa ai check-in', async () => {
    openApp('/staff', 'RECEPTIONIST', { '/check-ins': { items: [], total: 0 }, '/staff-shifts/me': [] })
    await see('Hôm nay bạn không có ca làm', 'Chưa có lượt check-in')
  })
})

const user = (id: number, over: object = {}) => ({ id, displayName: `Hội viên ${id}`, email: `hv${id}@example.com`, phone: `090000000${id}`, role: 'MEMBER', status: 'ACTIVE', code: `MB${id}`, emailVerified: id === 1, createdAt: '2026-07-01', ...over })

describe('Hội viên tại quầy', () => {
  it('tìm, xem hồ sơ rút gọn và tạo hội viên', async () => {
    openApp('/staff/members', 'RECEPTIONIST', { '/users': { items: [user(1), user(2)], total: 2 }, '/members/1': { id: 1, displayName: 'Hội viên 1', email: 'hv1@example.com', phone: null, status: 'ACTIVE', memberCode: 'MB1', dateOfBirth: '1999-01-02', gender: null, emergencyContact: null, trainingGoal: 'Giảm cân', joinedAt: '2026-07-01', payments: [] }, 'POST /members': fail(409, 'Dữ liệu đã tồn tại', 'X', { fieldErrors: { email: ['Email đã được dùng'] } }) })
    await see('Chưa xác minh')
    await fill('Tên, email, SĐT hoặc mã hội viên…', 'hv')
    await fill('Lọc trạng thái', 'LOCKED')
    await asked('/users', { q: 'hv', role: 'MEMBER', status: 'LOCKED' })
    fireEvent.click(await row('Hội viên 1'))
    await see('02/01/1999', 'Liên hệ khẩn cấp')
    expect(text(dialog())).not.toMatch(/Giảm cân|Lớp nhóm/)
    await click('Đóng')
    await closed()

    await click('Tạo hội viên')
    await click('Tạo tài khoản')
    await see('Họ tên cần ít nhất 2 ký tự', 'Email không hợp lệ', 'Số điện thoại không hợp lệ')
    await fill('Họ và tên', ' Đỗ Mai ')
    await fill('Email', 'mai@example.com')
    await fill('Số điện thoại', '0912345678')
    await fill('Ngày sinh', '2000-02-03')
    await fill('Giới tính', 'FEMALE')
    await fill('Liên hệ khẩn cấp', 'Bố')
    await click('Tạo tài khoản')
    await see('Email đã được dùng')
    on({ 'POST /members': {} })
    await click('Tạo tài khoản')
    expect(await sent('POST /members')).toEqual({ displayName: 'Đỗ Mai', email: 'mai@example.com', phone: '0912345678', dateOfBirth: '2000-02-03', gender: 'FEMALE', emergencyContact: 'Bố' })
    await closed()
  })

  it('bán gói: tạo đơn rồi thu tiền mặt', async () => {
    openApp('/staff/members', 'RECEPTIONIST', { '/users': { items: [user(1)], total: 1 }, '/memberships/plans': [{ id: 3, name: 'Gói 3 tháng', durationMonths: 3, price: '1200000' }], 'POST /members/1/memberships': fail(409, 'Đã có đơn chờ') })
    await click('Bán gói')
    expect((await button('Tạo đơn')).disabled).toBe(true)
    await click(/^Gói 3 tháng/)
    await see('≈ 400 N ₫/tháng')
    await click(/^Tạo đơn · 1.200.000/)
    await see('Đã có đơn chờ')
    on({ 'POST /members/1/memberships': { orderId: 9, orderNumber: 'DH9', amount: '1200000' } })
    await click(/^Tạo đơn/)
    await see('Đã tạo đơn DH9')
    expect(await sent('POST /members/1/memberships')).toEqual({ planId: 3 })
    await click('Thu tiền')
    expect(await sent('POST /orders/9/payments/cash')).toEqual({ amount: 1200000 })
    await closed()
  })
})

describe('Đăng ký lớp hộ', () => {
  const klass = (id: number, taken: number) => ({ id, name: `Lớp ${id}`, capacity: 10, tuitionFee: '1500000', startDate: '2026-08-01', totalSessions: 16, sport: { id: 1, name: 'Bơi lội' }, coach: { userId: 20, user: { id: 20, displayName: 'Trần Bình' } }, _count: { registrations: taken } })
  const routes = { '/bookings/classes': { data: [klass(1, 4), klass(2, 10)] }, '/users': { items: [user(1), user(2)], total: 2 } }
  const choose = async () => {
    await click('Chọn hội viên')
    await fill('Tìm hội viên…', 'hội')
    await click(/Hội viên 2/)
    await click('Chọn lớp')
    expect((await button(/^Lớp 2/)).disabled).toBe(true) // lớp đầy
    await click(/^Lớp 1/)
  }

  it('đăng ký rồi thu tiền, xong thì về trạng thái ban đầu', async () => {
    openApp('/staff/register', 'RECEPTIONIST', { ...routes, 'POST /group-classes/1/register-on-behalf': { orderId: 9, orderNumber: 'DH9', amount: '1500000', status: 'PENDING_PAYMENT' } })
    await see('2 lớp')
    expect((await button('Đăng ký')).disabled).toBe(true)
    await choose()
    await see('Bơi lội · Trần Bình · khai giảng 01/08/2026', 'Còn 6/10 chỗ')
    await click('Đăng ký')
    expect(await sent('POST /group-classes/1/register-on-behalf')).toEqual({ memberId: 2 })
    await see('Đơn DH9')
    await click('Thu tiền')
    expect(await sent('POST /orders/9/payments/cash')).toEqual({ amount: 1500000 })
    await closed()
    await button('Chọn hội viên')
    await choose()
    await click('Đăng ký')
    await click('Để sau')
    await closed()
    await button('Chọn lớp')
  })

  it('lớp miễn phí xác nhận ngay, không cần thu tiền', async () => {
    openApp('/staff/register', 'RECEPTIONIST', { ...routes, 'POST /group-classes/1/register-on-behalf': { status: 'CONFIRMED' } })
    await see('2 lớp')
    await choose()
    await click('Đăng ký')
    await see('Đăng ký đã được ghi nhận.')
    await click('Xong')
    await closed()
  })

  it('không có lớp mở, không tìm thấy hội viên', async () => {
    openApp('/staff/register', 'RECEPTIONIST', { '/bookings/classes': { data: [] }, '/users': { items: [], total: 0 } })
    await click('Chọn hội viên')
    await see('Không tìm thấy hội viên')
    await click('Đóng')
    await closed()
    await click('Chọn lớp')
    await see('Không có lớp mở đăng ký')
    await click('Đóng')
    await closed()
  })
})

describe('Thu ngân', () => {
  const order = (id: number, over: object = {}) => ({ id, orderNumber: `DH${id}`, memberName: 'Nguyễn An', memberEmail: 'x', memberCode: 'MB1', itemNames: ['Bơi sáng'], finalAmount: 900000, remainingAmount: 900000, expiresAt: today('11:00'), ...over })
  it('tìm đơn và xác nhận thu tiền', async () => {
    openApp('/staff/cashier', 'RECEPTIONIST', { '/orders/cashier/search': [order(1), order(2, { remainingAmount: 400000, expiresAt: null, itemNames: [] })] })
    await see('DH1', '400.000 ₫')
    fireEvent.click((await row('DH2')).querySelector('button')!)
    await see('Tổng đơn 900.000 ₫')
    await click('Hủy')
    await closed()
    await click('Thu tiền')
    await see('Thanh toán đủ một lần', '11:00 · 15/07/2026')
    await click('Xác nhận đã thu')
    expect(await sent('POST /orders/1/payments/cash')).toEqual({ amount: 900000 })
    await closed()
    const before = times('/orders/cashier/search')
    await fill('Mã đơn, mã hội viên hoặc tên hội viên…', 'D') // BE chỉ nhận từ 2 ký tự
    await new Promise((r) => setTimeout(r, 450))
    expect(times('/orders/cashier/search')).toBe(before)
    on({ '/orders/cashier/search': [] })
    await fill('Mã đơn, mã hội viên hoặc tên hội viên…', 'DH')
    await fill('Lọc loại dịch vụ', 'MEMBERSHIP')
    await asked('/orders/cashier/search', { q: 'DH', itemType: 'MEMBERSHIP' })
    await see('Không có đơn chờ thanh toán phù hợp')
  })
})

describe('Ca làm & chấm công', () => {
  const adj = (over: object = {}) => ({ id: 1, clockInAt: at('2026-07-13', '08:00'), clockOutAt: at('2026-07-13', '12:00'), oldClockInAt: null, oldClockOutAt: at('2026-07-13', '11:00'), reason: 'Quên bấm', status: 'PENDING', reviewNote: null, reviewedAt: null, createdAt: at('2026-07-13', '13:00'), reviewedBy: null, ...over })

  it('vào ca, kết thúc ca từ thẻ ca hiện tại', async () => {
    openApp('/staff/shifts', 'RECEPTIONIST', { '/staff-shifts/me': { items: [shift(1, '2026-07-15', { canClockIn: true, attendance: 'NOT_CLOCKED_IN' })] }, '/staff-shifts/adjustments/me': { items: [] } })
    await click('Vào ca')
    await sent('POST /staff-shifts/1/clock-in')
    on({ '/staff-shifts/me': { items: [shift(1, '2026-07-15', { canClockOut: true, attendance: 'WORKING', clockInAt: today('08:05'), lateMinutes: 5 })] } })
    await see('Đã vào ca')
    await click('Tuần sau')
    await asked('/staff-shifts/me', { from: '2026-07-20', to: '2026-07-26' })
    await see('Đã vào ca lúc 08:05')
    await click('Kết thúc ca')
    await sent('POST /staff-shifts/1/clock-out')
    await see('Đã kết thúc ca')
    await click('Yêu cầu sửa công0')
    await see('Chưa có yêu cầu sửa công')
  })

  it('mở ca trên lịch: chấm công, xem yêu cầu đang chờ, gửi điều chỉnh', async () => {
    openApp('/staff/shifts', 'RECEPTIONIST', { '/staff-shifts/me': { items: [
      shift(1, '2026-07-15', { canClockIn: true, attendance: 'NOT_CLOCKED_IN', note: 'Ca sáng' }),
      shift(2, '2026-07-13', { attendance: 'COMPLETED', note: 'Ca hai', clockInAt: at('2026-07-13', '08:10'), clockOutAt: at('2026-07-13', '11:30'), lateMinutes: 10, earlyLeaveMinutes: 30, workedMinutes: 200, pendingAdjustment: adj() }),
      shift(3, '2026-07-14', { attendance: 'ABSENT', note: 'Ca ba', adjustments: [adj({ status: 'REJECTED', clockOutAt: null, reviewNote: 'Không đủ bằng chứng', reviewedBy: { id: 40, displayName: 'Phạm Dung' } })] }),
      shift(4, '2026-07-16', { attendance: 'LA', note: 'Ca bốn', canClockOut: true }),
    ] }, '/staff-shifts/adjustments/me': { items: [] } })
    await click(/Ca hai/)
    await see('Trễ 10 phút · Sớm 30 phút', '3 giờ 20 phút', 'Chờ quản lý duyệt', 'đang chờ quản lý duyệt')
    expect(text(dialog())).not.toContain('Điều chỉnh chấm công')
    fireEvent.keyDown(document, { key: 'Escape' })
    await closed()
    await click(/Ca sáng/)
    await see('Giờ vào/ra được ghi nhận đúng lúc bạn bấm nút')
    await click('Vào ca')
    await closed()
    await sent('POST /staff-shifts/1/clock-in')
    await click(/Ca bốn/)
    await click('Kết thúc ca')
    await closed()
    await sent('POST /staff-shifts/4/clock-out')

    await click(/Ca ba/)
    await see('Không đủ bằng chứng — Phạm Dung', 'Từ chối')
    await click('Điều chỉnh')
    await fill('Lý do', 'Máy chấm công hỏng')
    expect((await button('Gửi yêu cầu')).disabled).toBe(true)
    await fill('Giờ vào đúng', '08:00')
    await fill('Giờ ra đúng', '12:00')
    await click('Gửi yêu cầu')
    expect(await sent('POST /staff-shifts/3/adjustments')).toEqual({ clockInAt: at('2026-07-14', '08:00'), clockOutAt: at('2026-07-14', '12:00'), reason: 'Máy chấm công hỏng' })
    await closed()
  })

  it('xem phản hồi yêu cầu sửa công', async () => {
    const s = { startsAt: at('2026-07-13', '08:00'), endsAt: at('2026-07-13', '12:00') }
    openApp('/staff/shifts', 'RECEPTIONIST', { '/staff-shifts/me': { items: [] }, '/staff-shifts/adjustments/me': { items: [{ ...adj(), shift: s }, { ...adj({ id: 2, status: 'REJECTED', clockInAt: null, reviewNote: 'Sai giờ', reviewedBy: { displayName: 'Phạm Dung' }, reviewedAt: at('2026-07-14', '09:00') }), shift: s }, { ...adj({ id: 3, status: 'APPROVED', clockOutAt: null }), shift: s }] } })
    await click(/^Yêu cầu sửa công/)
    fireEvent.click((await row('Từ chối')).querySelector('button')!)
    await see('11:00 → 12:00', 'Lý do từ chối', 'Sai giờ', '09:00 · 14/07/2026')
    await click('Đóng')
    await closed()
    fireEvent.click((await row('Đã duyệt')).querySelector('button')!)
    await see('— → 08:00', 'Ghi chú—')
    await click('Đóng')
    await closed()
  })
})
