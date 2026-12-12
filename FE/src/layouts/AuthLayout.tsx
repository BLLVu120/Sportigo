import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Dumbbell, UserRoundCheck, Users } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { useApi } from '@/lib/hooks'
import { IMG } from '@/lib/images'
import type { LandingData } from '@/pages/public/landing-types'

/** Desktop: ảnh thể thao toàn khung bên trái, form bên phải. Mobile: chỉ còn form. */
export function AuthLayout({ children, image = IMG.auth.login, title, subtitle }: { children: ReactNode; image?: string; title: string; subtitle?: ReactNode }) {
  const { data } = useApi<LandingData>('/public/landing')
  const promoTitle = data?.settings?.authPromotionTitle || 'Tập đúng cách, tiến bộ mỗi tuần.'
  // Tách tiêu đề tại dấu phẩy đầu tiên để mỗi vế nằm trọn một dòng
  const comma = promoTitle.indexOf(', ')
  const promoLines = comma > 0 ? [promoTitle.slice(0, comma + 1), promoTitle.slice(comma + 2)] : [promoTitle]
  const promoText = data?.settings?.authPromotionDescription || 'Lớp nhóm, HLV 1–1 và tiến độ tập — tất cả trong một.'
  return (
    <div className="auth">
      <aside className="auth-visual" aria-hidden="true">
        <img src={image} alt="" />
        <div className="auth-visual-shade" />
        <div className="auth-visual-top"><Logo tone="light" /></div>
        <div className="auth-visual-copy">
          <h2>{promoLines.map((l) => <span key={l}>{l}</span>)}</h2>
          <p>{promoText}</p>
          {data?.stats && (
            <div className="auth-stats">
              <div><span className="auth-stat-icon"><Users /></span><p><b>{data.stats.activeMembers}+</b><span>hội viên</span></p></div>
              <div><span className="auth-stat-icon"><UserRoundCheck /></span><p><b>{data.stats.activeCoaches}</b><span>huấn luyện viên</span></p></div>
              <div><span className="auth-stat-icon"><Dumbbell /></span><p><b>{data.stats.activeSports}</b><span>môn thể thao</span></p></div>
            </div>
          )}
        </div>
      </aside>
      <main className="auth-panel" id="main">
        <div className="auth-panel-top">
          <span className="auth-mobile-logo"><Logo /></span>
        </div>
        <div className="auth-form-wrap">
          <Link to="/" className="back-link dark auth-back"><ArrowLeft size={16} />Về trang chủ</Link>
          <header className="auth-head">
            <h1>{title}</h1>
            {subtitle && <p className="muted">{subtitle}</p>}
          </header>
          {children}
        </div>
        <p className="auth-foot xs muted">© {new Date().getFullYear()} Sportigo · Bảo mật thông tin hội viên theo tiêu chuẩn ngành.</p>
      </main>
    </div>
  )
}
