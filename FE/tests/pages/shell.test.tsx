import { fireEvent, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { atPath, button, click, fail, gone, on, openApp, see, sent, text, times } from '../support/app'

afterEach(() => { vi.useRealTimers() })

const notice = (id: number, over: object = {}) => ({ id, title: `Tin ${id}`, content: `Nội dung ${id}`, isRead: true, createdAt: '2026-07-15T02:00:00Z', ...over })
const page = document.body

describe('Phân quyền theo khu', () => {
  it('khách vào khu hội viên thì về đăng nhập và giữ lại đường dẫn', async () => {
    openApp('/member/wallet?tab=payments', null)
    await atPath('/login?next=%2Fmember%2Fwallet%3Ftab%3Dpayments')
  })

  it('sai vai trò thì về trang chủ của vai trò mình', async () => {
    openApp('/manager/payroll', 'COACH', { '/coaches/me/sessions': [], '/coaches/me/members': { items: [], total: 0 }, '/private-courses/enrollments': [] })
    await atPath('/coach')
  })

  it('phiên hết hạn giữa chừng thì về đăng nhập', async () => {
    openApp('/manager/rooms', 'CENTER_MANAGER', { '/rooms': [] })
    await see('Chưa có phòng')
    on({ '/sports': fail(401, 'Hết hạn'), 'POST /auth/refresh': fail(401, 'Hết hạn') })
    await click('Môn thể thao', page)
    await atPath('/login?next=%2Fmanager%2Fsports')
  })

  it('có token nhưng không tải được hồ sơ thì coi như khách', async () => {
    openApp('/member', 'MEMBER', { '/users/me': fail(500, 'Lỗi') })
    await atPath('/login?next=%2Fmember')
  })

  it.each([
    ['/member/history', 'MEMBER', '/member/membership?tab=checkins'],
    ['/member/classes/7', 'MEMBER', '/member/browse/7'],
    ['/coach/attendance', 'COACH', '/coach/schedule?tab=history'],
    ['/manager/users', 'CENTER_MANAGER', '/manager/members'],
  ] as const)('đường dẫn cũ %s chuyển sang trang mới', async (from, role, to) => {
    openApp(from, role)
    await atPath(to)
  })

  it('đường dẫn lạ hiện trang 404', async () => {
    openApp('/khong-ton-tai', null)
    await see('404', 'Trang này đã rời sân')
  })
})

describe('Khung ứng dụng', () => {
  it('breadcrumb theo trang, kể cả trang con nằm ngoài mục menu', async () => {
    const crumbs = () => text(document.querySelector('.crumbs'))
    const first = openApp('/member/wallet', 'MEMBER')
    await waitFor(() => expect(crumbs()).toBe('Tổng quanTài khoảnVí & thanh toán'))
    first.unmount()
    const second = openApp('/member/enrollments/3', 'MEMBER')
    await waitFor(() => expect(crumbs()).toBe('Tổng quanHuấn luyện 1–1Chi tiết'))
    second.unmount()
    openApp('/manager', 'CENTER_MANAGER')
    await waitFor(() => expect(crumbs()).toBe('Tổng quan'))
  })

  it('mở và đóng menu trên di động', async () => {
    openApp('/manager/rooms', 'CENTER_MANAGER', { '/rooms': [] })
    await click('Mở menu', page)
    expect(document.querySelector('.app.drawer-open')).toBeTruthy()
    await click('Đóng menu', page)
    expect(document.querySelector('.app.drawer-open')).toBeNull()
    await click('Mở menu', page)
    fireEvent.click(document.querySelector('.sidebar-scrim')!)
    expect(document.querySelector('.app.drawer-open')).toBeNull()
  })

  it('menu người dùng: mở hồ sơ, đóng khi bấm ra ngoài, đăng xuất được cả khi API lỗi', async () => {
    openApp('/manager/rooms', 'CENTER_MANAGER', { '/rooms': [], 'POST /auth/logout': fail(500, 'Lỗi') })
    await click(/Phạm Dung/, page)
    await button('Hồ sơ cá nhân', page)
    fireEvent.mouseDown(document.body)
    await gone('Hồ sơ cá nhân')
    await click(/Phạm Dung/, page)
    await click('Hồ sơ cá nhân', page)
    await atPath('/manager/profile')
    await click(/Phạm Dung/, page)
    await click('Đăng xuất', page)
    await sent('POST /auth/logout')
    await waitFor(() => expect(window.location.pathname).toBe('/login'))
  })
})

describe('Chuông thông báo', () => {
  it('hiện số chưa đọc, đánh dấu từng tin và tất cả', async () => {
    openApp('/manager/rooms', 'CENTER_MANAGER', { '/rooms': [], '/notifications': { items: [notice(1, { isRead: false }), notice(2), notice(3, { isRead: undefined, readAt: null })], unreadCount: 12, total: 3 } })
    await click('Thông báo, 12 chưa đọc', page)
    await see('9+', 'Nội dung 3', '1 giờ trước')
    expect(document.querySelectorAll('.notif-item.is-unread')).toHaveLength(2)
    await click(/^Tin 2/, page)
    expect(times('PATCH /notifications/2/read')).toBe(0)
    await click(/^Tin 1/, page)
    await sent('PATCH /notifications/1/read')
    await click('Đánh dấu đã đọc', page)
    await sent('PATCH /notifications/read-all')
    fireEvent.mouseDown(document.body)
    await gone('Nội dung 3')
  })

  it('cuộn tới cuối thì tải trang kế tiếp', async () => {
    const pages: Record<string, unknown[]> = { 1: Array.from({ length: 10 }, (_, i) => notice(i + 1)), 2: [notice(11)] }
    openApp('/manager/rooms', 'CENTER_MANAGER', { '/rooms': [], '/notifications': ({ query }: { query: Record<string, string> }) => ({ items: pages[query.page], unreadCount: 0, total: 11 }) })
    await waitFor(() => expect(times('/notifications')).toBeGreaterThan(0))
    await click('Thông báo', page)
    await see('Tin 10')
    fireEvent.scroll(document.querySelector('.notif-list')!)
    await see('Tin 11', 'Đã hiển thị tất cả thông báo')
  })

  it('chưa có thông báo', async () => {
    openApp('/manager/rooms', 'CENTER_MANAGER', { '/rooms': [] })
    await click('Thông báo', page)
    await see('Bạn chưa có thông báo nào')
  })
})

describe('main.tsx', () => {
  it('gắn ứng dụng vào #root', async () => {
    const root = document.createElement('div')
    root.id = 'root'
    document.body.append(root)
    const view = openApp('/khong-ton-tai', null) // dựng API giả trước khi nạp main
    view.unmount()
    await import('@/main')
    await waitFor(() => expect(text(root)).toContain('Trang này đã rời sân'))
  })
})
