import { useEffect, useRef, useState, type ReactNode, type UIEvent } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BadgePercent, Banknote, Bell, BookOpen, Building2, CalendarCheck, CalendarClock, CalendarDays, ChevronDown, ClipboardCheck, ClipboardList, Compass, CreditCard, DoorOpen,
  Dumbbell, FileText, Gauge, Globe, HandCoins, Headphones, Home, IdCard, LayoutDashboard, LogOut, Menu, MessageSquareWarning,
  Receipt, Repeat, ScrollText, ShieldCheck, Timer, Trophy, User, UserCog, UserPlus, Users, Wallet, Warehouse, X,
} from 'lucide-react'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Logo } from '@/components/Logo'
import { Avatar, Button, ShellPageContext } from '@/components/ui'
import { ROLE_HOME, useAuth, type Role } from '@/lib/auth'
import { ROLE_LABEL } from '@/lib/labels'
import { useAction } from '@/lib/hooks'
import { api } from '@/lib/api'
import { relative } from '@/lib/format'

type NavItem = { to: string; label: string; icon: ReactNode; end?: boolean }
type NavGroup = { title?: string; items: NavItem[] }

type CurrentPage = { to: string; label: string; icon: ReactNode; group?: string; isSub: boolean }

/** Trang hiện tại: mục menu khớp dài nhất với đường dẫn (kèm nhóm để dựng breadcrumb). */
/** Trang con không nằm dưới đường dẫn của mục menu → gán về mục cha để breadcrumb đúng */
const PARENT_ALIASES: [RegExp, string][] = [
  [/^\/member\/enrollments\//, '/member/private-courses/'],
  [/^\/member\/(checkout|payments)\//, '/member/wallet/'],
  [/^\/coach\/classes\//, '/coach/schedule/'],
]

function currentPage(role: Role, base: string, rawPath: string): CurrentPage | undefined {
  const pathname = PARENT_ALIASES.reduce((p, [re, to]) => p.replace(re, to), rawPath)
  const items: (NavItem & { group?: string })[] = [
    ...NAV[role].flatMap((g) => g.items.map((i) => ({ ...i, group: g.title }))),
    { to: `${base}/profile`, label: 'Hồ sơ & bảo mật', icon: <ClipboardList /> },
  ]
  const hit = items
    .filter((i) => pathname === i.to || (!i.end && pathname.startsWith(`${i.to}/`)))
    .sort((x, y) => y.to.length - x.to.length)[0]
  return hit && { to: hit.to, label: hit.label, icon: hit.icon, group: hit.group, isSub: pathname !== hit.to }
}

function Breadcrumb({ base, page }: { base: string; page?: CurrentPage }) {
  const atHome = page?.to === base && !page.isSub
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <ol>
        <li>{atHome ? <span aria-current="page"><Home />Tổng quan</span> : <Link to={base}><Home />Tổng quan</Link>}</li>
        {page && !atHome && page.group && <li><span>{page.group}</span></li>}
        {page && !atHome && <li>{page.isSub ? <Link to={page.to}>{page.label}</Link> : <span aria-current="page">{page.label}</span>}</li>}
        {page?.isSub && <li><span aria-current="page">Chi tiết</span></li>}
      </ol>
    </nav>
  )
}

const NAV: Record<Role, NavGroup[]> = {
  MEMBER: [
    { items: [
      { to: '/member', label: 'Tổng quan', icon: <Home />, end: true },
      { to: '/member/browse', label: 'Khám phá lớp', icon: <Compass /> },
      { to: '/member/classes', label: 'Lớp của tôi', icon: <CalendarDays /> },
      { to: '/member/private-courses', label: 'Huấn luyện 1–1', icon: <Dumbbell /> },
      { to: '/member/training', label: 'Tiến độ tập luyện', icon: <Trophy /> },
      { to: '/member/attendance', label: 'Lịch sử điểm danh', icon: <CalendarCheck /> },
    ] },
    { title: 'Tài khoản', items: [
      { to: '/member/membership', label: 'Gói hội viên', icon: <IdCard /> },
      { to: '/member/wallet', label: 'Ví & thanh toán', icon: <Wallet /> },
      { to: '/member/support', label: 'Hỗ trợ', icon: <Headphones /> },
    ] },
  ],
  COACH: [
    { items: [
      { to: '/coach', label: 'Tổng quan', icon: <LayoutDashboard />, end: true },
      { to: '/coach/schedule', label: 'Lịch dạy & điểm danh', icon: <CalendarCheck /> },
      { to: '/coach/members', label: 'Học viên', icon: <Users /> },
      { to: '/coach/private', label: 'Khóa 1–1', icon: <Dumbbell /> },
    ] },
    { title: 'Chuyên môn', items: [
      { to: '/coach/plans', label: 'Giáo án', icon: <BookOpen /> },
      { to: '/coach/assessments', label: 'Đánh giá tiến bộ', icon: <ClipboardCheck /> },
    ] },
    { title: 'Công việc', items: [
      { to: '/coach/availability', label: 'Lịch rảnh hằng tháng', icon: <CalendarClock /> },
      { to: '/coach/absences', label: 'Xin nghỉ dạy', icon: <MessageSquareWarning /> },
      { to: '/coach/payroll', label: 'Lương & hiệu suất', icon: <Banknote /> },
    ] },
  ],
  RECEPTIONIST: [
    { items: [{ to: '/staff', label: 'Tổng quan', icon: <Gauge />, end: true }] },
    { title: 'Quầy lễ tân', items: [
      { to: '/staff/check-in', label: 'Check-in', icon: <DoorOpen /> },
      { to: '/staff/members', label: 'Hội viên', icon: <Users /> },
      { to: '/staff/register', label: 'Đăng ký lớp hộ', icon: <UserPlus /> },
      { to: '/staff/cashier', label: 'Thu ngân', icon: <HandCoins /> },
      { to: '/staff/support', label: 'Hỗ trợ hội viên', icon: <Headphones /> },
    ] },
    { title: 'Công việc', items: [
      { to: '/staff/shifts', label: 'Ca làm & chấm công', icon: <Timer /> },
      { to: '/staff/payroll', label: 'Lương & hiệu suất', icon: <Banknote /> },
    ] },
  ],
  CENTER_MANAGER: [
    { items: [{ to: '/manager', label: 'Tổng quan', icon: <Gauge />, end: true }] },
    { title: 'Vận hành', items: [
      { to: '/manager/members', label: 'Hội viên', icon: <Users /> },
      { to: '/manager/classes', label: 'Lớp nhóm', icon: <CalendarDays /> },
      { to: '/manager/private-courses', label: 'Khóa 1–1', icon: <Dumbbell /> },
      { to: '/manager/sports', label: 'Môn thể thao', icon: <Trophy /> },
      { to: '/manager/rooms', label: 'Phòng tập', icon: <Warehouse /> },
      { to: '/manager/plans', label: 'Gói hội viên', icon: <IdCard /> },
    ] },
    { title: 'Nhân sự', items: [
      { to: '/manager/staff', label: 'Nhân sự', icon: <UserCog /> },
      { to: '/manager/availability', label: 'Lịch rảnh HLV', icon: <CalendarClock /> },
      { to: '/manager/session-coaches', label: 'Dạy thay', icon: <Repeat /> },
      { to: '/manager/absences', label: 'Nghỉ dạy', icon: <MessageSquareWarning /> },
      { to: '/manager/shifts', label: 'Ca lễ tân', icon: <Timer /> },
      { to: '/manager/payroll', label: 'Bảng lương', icon: <Banknote /> },
    ] },
    { title: 'Tài chính', items: [
      { to: '/manager/reports', label: 'Báo cáo', icon: <FileText /> },
      { to: '/manager/payments', label: 'Giao dịch', icon: <Receipt /> },
      { to: '/manager/refunds', label: 'Hoàn tiền', icon: <CreditCard /> },
      { to: '/manager/promotions', label: 'Khuyến mãi', icon: <BadgePercent /> },
    ] },
    { title: 'Chăm sóc', items: [
      { to: '/manager/support', label: 'Yêu cầu hỗ trợ', icon: <Headphones /> },
      { to: '/manager/disputes', label: 'Khiếu nại điểm danh', icon: <ShieldCheck /> },
    ] },
    { title: 'Trang chủ', items: [
      { to: '/manager/landing-facilities', label: 'Cơ sở vật chất', icon: <Building2 /> },
    ] },
    { title: 'Hệ thống', items: [
      { to: '/manager/audit', label: 'Nhật ký hệ thống', icon: <ScrollText /> },
    ] },
  ],
}

type NotificationList = { items: { id: number; title: string; content: string; isRead?: boolean; readAt?: string | null; createdAt: string }[]; unreadCount: number; total?: number }
const NOTIF_PAGE = 10

function NotificationBell() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  // Tải dần: mỗi lần cuộn gần cuối danh sách thì lấy thêm một trang
  const query = useInfiniteQuery({
    queryKey: ['/notifications', { infinite: true }],
    queryFn: ({ pageParam, signal }) => api.get<NotificationList>('/notifications', { page: pageParam, pageSize: NOTIF_PAGE }, signal),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0)
      return last.items.length === NOTIF_PAGE && (last.total === undefined || loaded < last.total) ? pages.length + 1 : undefined
    },
    refetchInterval: 60_000,
  })
  const items = query.data?.pages.flatMap((p) => p.items) ?? []
  const onScroll = (e: UIEvent<HTMLUListElement>) => {
    const el = e.currentTarget
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48 && query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage()
  }
  const readAll = useAction(() => api.patch('/notifications/read-all'), { invalidate: ['/notifications'] })
  const readOne = useAction((id: number) => api.patch(`/notifications/${id}/read`), { invalidate: ['/notifications'], silentError: true })
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  const unread = query.data?.pages[0]?.unreadCount ?? 0
  return (
    <div className="pos-rel" ref={ref}>
      <Button variant="ghost" icon aria-label={`Thông báo${unread ? `, ${unread} chưa đọc` : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Bell />
        {unread > 0 && <span className="bell-badge">{unread > 9 ? '9+' : unread}</span>}
      </Button>
      {open && (
        <div className="menu notif-menu" role="dialog" aria-label="Thông báo">
          <div className="row-between notif-head">
            <b>Thông báo</b>
            {unread > 0 && <button type="button" className="link-btn" onClick={() => readAll.mutate()}>Đánh dấu đã đọc</button>}
          </div>
          {items.length === 0 ? <p className="muted small" style={{ padding: '12px 16px 16px' }}>Bạn chưa có thông báo nào.</p> : (
            <ul className="notif-list" onScroll={onScroll}>
              {items.map((n) => {
                const isUnread = n.isRead === false || (n.isRead === undefined && !n.readAt)
                return (
                  <li key={n.id}>
                    <button type="button" className={`notif-item ${isUnread ? 'is-unread' : ''}`} onClick={() => isUnread && readOne.mutate(n.id)}>
                      <b>{n.title}</b><span>{n.content}</span><time className="xs muted">{relative(n.createdAt)}</time>
                    </button>
                  </li>
                )
              })}
              {query.isFetchingNextPage && <li className="notif-more" role="status"><span className="spinner" aria-hidden="true" /> Đang tải thêm…</li>}
              {!query.hasNextPage && items.length > NOTIF_PAGE && <li className="notif-more">Đã hiển thị tất cả thông báo</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function UserMenu({ base }: { base: string }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  if (!user) return null
  return (
    <div className="pos-rel" ref={ref}>
      <button type="button" className="user-chip" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}>
        <Avatar name={user.displayName} src={user.avatarUrl} size="sm" />
        <span className="user-chip-text"><b>{user.displayName}</b></span>
        <ChevronDown className="user-chip-caret" aria-hidden="true" />
      </button>
      {open && (
        <div className="menu" role="menu">
          <Link to={`${base}/profile`} className="menu-item" role="menuitem" onClick={() => setOpen(false)}><User />Hồ sơ cá nhân</Link>
          <Link to="/" className="menu-item" role="menuitem" onClick={() => setOpen(false)}><Globe />Trang chủ Sportigo</Link>
          <hr className="divider" style={{ margin: '6px 0' }} />
          <button type="button" className="menu-item" role="menuitem" onClick={async () => { await logout(); navigate('/login') }}><LogOut />Đăng xuất</button>
        </div>
      )}
    </div>
  )
}

export function AppShell({ role }: { role: Role }) {
  const { user, status } = useAuth()
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)
  useEffect(() => { setDrawer(false); document.querySelector('.app-main')?.scrollTo?.(0, 0) }, [location.pathname])

  if (status === 'loading') return <div className="boot"><Logo /><span className="spinner spinner-lg" /></div>
  if (status === 'guest' || !user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  if (user.role !== role) return <Navigate to={ROLE_HOME[user.role]} replace />

  const base = ROLE_HOME[role]
  const page = currentPage(role, base, location.pathname)
  return (
    <div className={`app ${drawer ? 'drawer-open' : ''}`}>
      <a href="#app-main" className="skip-link">Bỏ qua tới nội dung</a>
      <aside className="sidebar" aria-label="Điều hướng ứng dụng">
        <div className="sidebar-top">
          <Logo to={base} />
          <Button variant="ghost" icon size="sm" className="sidebar-close" onClick={() => setDrawer(false)} aria-label="Đóng menu"><X /></Button>
        </div>
        <span className="sidebar-role">{ROLE_LABEL[role]}</span>
        <nav className="sidebar-nav">
          {NAV[role].map((group, gi) => (
            <div key={gi} className="nav-group">
              {group.title && <span className="nav-group-title">{group.title}</span>}
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  {item.icon}<span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <NavLink to={`${base}/profile`} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><ClipboardList /><span>Hồ sơ & bảo mật</span></NavLink>
        </div>
      </aside>
      <div className="sidebar-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />
      <div className="app-body">
        <header className="topbar">
          <Button variant="ghost" icon className="topbar-burger" onClick={() => setDrawer(true)} aria-label="Mở menu"><Menu /></Button>
          <Breadcrumb base={base} page={page} />
          <div className="topbar-actions">
            <NotificationBell />
            <UserMenu base={base} />
          </div>
        </header>
        <main className="app-main" id="app-main">
          <ShellPageContext.Provider value={{ icon: page?.icon }}><ErrorBoundary resetKey={location.pathname}><Outlet /></ErrorBoundary></ShellPageContext.Provider>
        </main>
      </div>
    </div>
  )
}
