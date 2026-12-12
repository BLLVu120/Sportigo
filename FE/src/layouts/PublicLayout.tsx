import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { ArrowRight, Clock, Mail, MapPin, Menu, Phone, X } from 'lucide-react'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Logo } from '@/components/Logo'
import { Avatar, Button } from '@/components/ui'
import { ROLE_HOME, useAuth } from '@/lib/auth'
import { useApi } from '@/lib/hooks'
import type { LandingData } from '@/pages/public/landing-types'

const NAV = [
  { to: '/classes', label: 'Lớp nhóm' },
  { to: '/private-courses', label: 'Huấn luyện 1–1' },
  { to: '/memberships', label: 'Gói hội viên' },
  { to: '/#coaches', label: 'Huấn luyện viên' },
  { to: '/#facilities', label: 'Cơ sở vật chất' },
]

function PublicHeader() {
  const { pathname, hash } = useLocation()
  const { user, status } = useAuth()
  const overHero = pathname === '/'
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => setOpen(false), [pathname, hash])
  useEffect(() => {
    if (!hash) return
    const el = document.getElementById(hash.slice(1))
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 60)
  }, [hash, pathname])

  const solid = !overHero || scrolled || open
  return (
    <header className={`site-header ${solid ? 'is-solid' : 'is-clear'}`}>
      <div className="container site-header-inner">
        <Logo tone={solid ? 'dark' : 'light'} />
        <nav className="site-nav" aria-label="Điều hướng chính">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `site-nav-link ${isActive && !item.to.includes('#') ? 'active' : ''}`}>{item.label}</NavLink>
          ))}
        </nav>
        <div className="site-actions">
          {status === 'authed' && user ? (
            <Link to={ROLE_HOME[user.role]} className="site-user">
              <Avatar name={user.displayName} src={user.avatarUrl} size="sm" />
              <span>Không gian của tôi</span>
              <ArrowRight size={16} />
            </Link>
          ) : (
            <>
              <Link to="/login" className={`btn btn-sm ${solid ? 'btn-secondary' : 'btn-outline-light'}`}>Đăng nhập</Link>
              <Link to="/register" className={`btn btn-sm ${solid ? 'btn-primary' : 'btn-light'}`}>Đăng ký</Link>
            </>
          )}
          <Button variant={solid ? 'ghost' : 'outline-light'} icon size="sm" className="site-burger" aria-expanded={open} aria-label={open ? 'Đóng menu' : 'Mở menu'} onClick={() => setOpen((o) => !o)}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {open && (
        <nav className="site-mobile" aria-label="Menu di động">
          {NAV.map((item) => <Link key={item.to} to={item.to} className="site-mobile-link">{item.label}</Link>)}
          {status !== 'authed' && <div className="row" style={{ padding: '12px 20px 4px' }}><Link to="/login" className="btn btn-secondary">Đăng nhập</Link><Link to="/register" className="btn btn-primary">Đăng ký</Link></div>}
        </nav>
      )}
    </header>
  )
}


function PublicFooter() {
  const { data } = useApi<LandingData>('/public/landing')
  const s = data?.settings
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo />
          <p className="muted">{s?.brandDescription || 'Sportigo là trung tâm thể thao đa môn — lớp nhóm năng động, huấn luyện 1–1 cá nhân hóa và hệ thống cơ sở vật chất chuẩn thi đấu.'}</p>
        </div>
        <div>
          <h3 className="footer-heading">Khám phá</h3>
          <ul className="footer-links">
            <li><Link to="/classes">Lịch lớp nhóm</Link></li>
            <li><Link to="/private-courses">Huấn luyện 1–1</Link></li>
            <li><Link to="/memberships">Gói hội viên</Link></li>
            <li><Link to="/#coaches">Đội ngũ huấn luyện</Link></li>
            <li><Link to="/#facilities">Cơ sở vật chất</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="footer-heading">Tài khoản</h3>
          <ul className="footer-links">
            <li><Link to="/register">Đăng ký hội viên</Link></li>
            <li><Link to="/login">Đăng nhập</Link></li>
            <li><Link to="/forgot-password">Quên mật khẩu</Link></li>
            <li><Link to="/member/support">Trung tâm hỗ trợ</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="footer-heading">Liên hệ</h3>
          <ul className="footer-contact">
            <li><Phone /><a href={`tel:${(s?.hotline ?? '1900 6868').replace(/\s/g, '')}`}>{s?.hotline ?? '1900 6868'}</a></li>
            <li><Clock /><span>{s?.openingHours ?? '05:30 – 22:00, tất cả các ngày'}</span></li>
            <li><MapPin /><span>{s?.location ?? 'TP. Hồ Chí Minh'}</span></li>
            <li><Mail /><a href="mailto:hello@sportigo.vn">hello@sportigo.vn</a></li>
          </ul>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Sportigo. Bảo lưu mọi quyền.</span>
        <span className="muted">Dự án cá nhân</span>
      </div>
    </footer>
  )
}

export function PublicLayout() {
  const { pathname } = useLocation()
  return (
    <>
      <a href="#main" className="skip-link">Bỏ qua tới nội dung</a>
      <PublicHeader />
      <main id="main"><ErrorBoundary resetKey={pathname}><Outlet /></ErrorBoundary></main>
      <PublicFooter />
    </>
  )
}
