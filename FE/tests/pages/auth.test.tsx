import { act, fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { atPath, click, fail, field, fill, on, openApp, see, sent, text, times } from '../support/app'

afterEach(() => { vi.useRealTimers() })

const otp = async (code: string) => {
  const box = await vi.waitUntil(() => document.querySelector('.otp'))
  fireEvent.paste(box!, { clipboardData: { getData: () => code } })
}
const MEMBER = { id: 10, email: 'an@example.com', phone: null, displayName: 'Nguyễn Văn An', role: 'MEMBER' }

describe('Đăng nhập', () => {
  it('báo lỗi từng ô và không gọi API khi nhập thiếu', async () => {
    openApp('/login', null)
    await click('Đăng nhập')
    await see('Nhập email hoặc số điện thoại', 'Mật khẩu có ít nhất 8 ký tự')
    expect(times('POST /auth/login')).toBe(0)
  })

  it('đăng nhập đúng thì vào khu của vai trò, gửi cả lựa chọn ghi nhớ', async () => {
    openApp('/login', null, { 'POST /auth/login': { accessToken: 't', user: MEMBER }, '/users/me': MEMBER })
    await fill('Email hoặc số điện thoại', ' an@example.com ')
    await fill('Mật khẩu', 'matkhau123')
    fireEvent.click(await field('Ghi nhớ đăng nhập'))
    await click('Đăng nhập')
    expect(await sent('POST /auth/login')).toEqual({ identifier: 'an@example.com', password: 'matkhau123', remember: false })
    await atPath('/member')
  })

  it('quay lại đúng trang ở ?next, nhưng bỏ qua địa chỉ ngoài', async () => {
    const routes = { 'POST /auth/login': { accessToken: 't', user: MEMBER }, '/users/me': MEMBER }
    const first = openApp('/login?next=/member/wallet', null, routes)
    await fill('Email hoặc số điện thoại', '0901234567')
    await fill('Mật khẩu', 'matkhau123')
    await click('Đăng nhập')
    await atPath('/member/wallet')
    first.unmount()

    openApp('/login?next=//evil.example', null, routes)
    await fill('Email hoặc số điện thoại', '0901234567')
    await fill('Mật khẩu', 'matkhau123')
    await click('Đăng nhập')
    await atPath('/member')
  })

  it('không tải được /users/me thì dùng người dùng trả về từ đăng nhập', async () => {
    openApp('/login', null, { 'POST /auth/login': { accessToken: 't', user: MEMBER }, '/users/me': fail(500, 'Lỗi') })
    await fill('Email hoặc số điện thoại', 'an@example.com')
    await fill('Mật khẩu', 'matkhau123')
    await click('Đăng nhập')
    await atPath('/member')
  })

  it('tài khoản chưa xác minh: hiện liên kết xác minh với email BE trả về hoặc email đã gõ', async () => {
    openApp('/login', null, { 'POST /auth/login': fail(403, 'Email chưa xác minh', 'EMAIL_NOT_VERIFIED', { email: 'that@example.com' }) })
    await fill('Email hoặc số điện thoại', '0901234567')
    await fill('Mật khẩu', 'matkhau123')
    await click('Đăng nhập')
    await see('Email chưa xác minh')
    expect(document.querySelector('a[href="/verify-email?email=that%40example.com"]')).toBeTruthy()

    on({ 'POST /auth/login': fail(403, 'Email chưa xác minh', 'EMAIL_NOT_VERIFIED') })
    await fill('Email hoặc số điện thoại', 'go@example.com')
    await click('Đăng nhập')
    await vi.waitFor(() => expect(document.querySelector('a[href="/verify-email?email=go%40example.com"]')).toBeTruthy())
  })

  it('bật/tắt hiện mật khẩu', async () => {
    openApp('/login', null)
    const input = await field('Mật khẩu')
    expect((input as HTMLInputElement).type).toBe('password')
    await click('Hiện mật khẩu')
    expect((input as HTMLInputElement).type).toBe('text')
    await click('Ẩn mật khẩu')
    expect((input as HTMLInputElement).type).toBe('password')
  })

  it('khung bên trái dùng nội dung quảng bá và số liệu từ API', async () => {
    openApp('/login', null, { '/public/landing': { settings: { authPromotionTitle: 'Khỏe hơn, vui hơn', authPromotionDescription: 'Mô tả riêng' }, stats: { activeMembers: 321, activeCoaches: 12, activeSports: 7 }, facilities: [], featured: { groupClasses: [], privateCourses: [] }, coaches: [] } })
    await see('321+', 'Mô tả riêng')
    expect([...document.querySelectorAll('.auth-visual-copy h2 span')].map((s) => s.textContent)).toEqual(['Khỏe hơn,', 'vui hơn'])
  })
})

describe('Đăng ký', () => {
  const fillAll = async () => {
    await fill('Họ và tên', ' Lê Mới ')
    await fill('Số điện thoại', '0912345678')
    await fill('Email', 'moi@example.com')
    await fill('Mật khẩu', 'matkhau123')
    await fill('Xác nhận mật khẩu', 'matkhau123')
    fireEvent.click(document.querySelector('input[name="agree"]')!)
  }

  it('kiểm tra mọi ô trước khi gửi', async () => {
    openApp('/register', null)
    await fill('Mật khẩu', 'matkhau123')
    await fill('Xác nhận mật khẩu', 'khac')
    await click('Tạo tài khoản')
    await see('Họ tên cần ít nhất 2 ký tự', 'Số điện thoại bắt đầu bằng 0', 'Email không hợp lệ', 'Mật khẩu xác nhận không khớp', 'Bạn cần đồng ý')
    await fill('Xác nhận mật khẩu', '')
    await click('Tạo tài khoản')
    await see('Nhập lại mật khẩu')
    expect(times('POST /auth/register')).toBe(0)
  })

  it('thành công thì sang bước xác minh; không gửi ô đồng ý lên BE', async () => {
    openApp('/register', null, { 'POST /auth/register': { email: 'moi@example.com', emailSent: true, message: 'ok' } })
    await fillAll()
    await click('Tạo tài khoản')
    expect(await sent('POST /auth/register')).toEqual({ displayName: 'Lê Mới', phone: '0912345678', email: 'moi@example.com', password: 'matkhau123', confirmPassword: 'matkhau123' })
    await atPath('/verify-email?email=moi%40example.com')
  })

  it('email chưa gửi được thì trang xác minh nhắc gửi lại mã', async () => {
    openApp('/register', null, { 'POST /auth/register': { email: 'moi@example.com', emailSent: false, message: 'ok' } })
    await fillAll()
    await click('Tạo tài khoản')
    await see('email xác minh chưa gửi được')
  })

  it('gắn lỗi trùng email của BE vào đúng ô', async () => {
    openApp('/register', null, { 'POST /auth/register': fail(409, 'Email đã được sử dụng', 'EMAIL_TAKEN', { field: 'email' }) })
    await fillAll()
    await click('Tạo tài khoản')
    await see('Email đã được sử dụng')
    expect((await field('Email')).getAttribute('aria-invalid')).toBe('true')
  })
})

describe('Xác minh email', () => {
  it('thiếu email trên URL thì chỉ dẫn về đăng nhập', async () => {
    openApp('/verify-email', null)
    await see('Không xác định được email cần xác minh')
    await click('Đến trang đăng nhập')
    await atPath('/login')
  })

  it('bắt đủ 6 số, sai mã thì báo lỗi, đúng mã thì về đăng nhập kèm thông báo', async () => {
    openApp('/verify-email?email=an@example.com', null, { 'POST /auth/verify-email': fail(400, 'Mã OTP không đúng') })
    await click('Xác minh tài khoản')
    await see('Mã OTP gồm đúng 6 chữ số')
    await otp('12 34 56')
    await click('Xác minh tài khoản')
    await see('Mã OTP không đúng')
    on({ 'POST /auth/verify-email': { message: 'Xác minh thành công' } })
    await click('Xác minh tài khoản')
    expect(await sent('POST /auth/verify-email')).toEqual({ email: 'an@example.com', code: '123456' })
    await atPath('/login?email=an%40example.com')
    await see('Xác minh thành công')
    expect((await field('Email')).value).toBe('an@example.com')
  })

  it('gửi lại mã thì khóa nút đếm ngược; lỗi thì báo bằng toast', async () => {
    openApp('/verify-email?email=an@example.com', null, { 'POST /auth/resend-verification': fail(429, 'Thử lại sau') })
    await click('Gửi lại mã')
    await see('Thử lại sau')
    on({ 'POST /auth/resend-verification': { message: 'Đã gửi lại mã' } })
    await click('Gửi lại mã')
    await see('Đã gửi lại mã', 'Gửi lại sau 60s')
    await act(() => new Promise((r) => setTimeout(r, 1100)))
    expect(text()).toContain('Gửi lại sau 59s')
  })
})

describe('Quên và đặt lại mật khẩu', () => {
  it('quên mật khẩu: kiểm tra email, báo lỗi BE rồi chuyển sang đặt lại', async () => {
    openApp('/forgot-password', null, { 'POST /auth/forgot-password': fail(429, 'Quá nhiều yêu cầu') })
    await fill('Email', 'sai')
    await click('Gửi mã khôi phục')
    await see('Email không hợp lệ')
    await fill('Email', 'an@example.com')
    await click('Gửi mã khôi phục')
    await see('Quá nhiều yêu cầu')
    on({ 'POST /auth/forgot-password': { message: 'ok' } })
    await click('Gửi mã khôi phục')
    await atPath('/reset-password?email=an%40example.com')
  })

  it('đặt lại: thiếu email thì đưa về Quên mật khẩu', async () => {
    openApp('/reset-password', null)
    await click('Đến trang Quên mật khẩu')
    await atPath('/forgot-password')
  })

  it('đặt lại: phân biệt lỗi mã OTP với lỗi chung, thành công thì về đăng nhập', async () => {
    openApp('/reset-password?email=an@example.com', null, { 'POST /auth/reset-password': fail(400, 'Mã đã hết hạn', 'INVALID_RESET_CODE') })
    await click('Cập nhật mật khẩu')
    await see('Mã OTP gồm đúng 6 chữ số', 'Mật khẩu dài từ 8 đến 72 ký tự', 'Nhập lại mật khẩu')
    await otp('654321')
    await fill('Mật khẩu mới', 'matkhau123')
    await fill('Xác nhận mật khẩu mới', 'lech')
    await click('Cập nhật mật khẩu')
    await see('Mật khẩu xác nhận không khớp')
    expect(times('POST /auth/reset-password')).toBe(0)

    await fill('Xác nhận mật khẩu mới', 'matkhau123')
    await click('Cập nhật mật khẩu')
    await see('Mã đã hết hạn')
    on({ 'POST /auth/reset-password': fail(500, 'Máy chủ bận') })
    await click('Cập nhật mật khẩu')
    await see('Máy chủ bận')
    on({ 'POST /auth/reset-password': { message: 'Đã đổi mật khẩu' } })
    await click('Cập nhật mật khẩu')
    expect(await sent('POST /auth/reset-password')).toEqual({ email: 'an@example.com', code: '654321', password: 'matkhau123', confirmPassword: 'matkhau123' })
    await see('Đã đổi mật khẩu')
  })
})
