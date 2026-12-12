import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Clock, MapPin, ShieldCheck, Users } from 'lucide-react'
import { Alert, Avatar, Button, Chip, ErrorState, Kv, Loading, Modal, PageHeader, ShellPageContext } from '@/components/ui'
import { useAction, useApi } from '@/lib/hooks'
import { ApiError, api } from '@/lib/api'
import { DAY_NAMES, date, dateLong, money, time } from '@/lib/format'
import { sportImage } from '@/lib/images'
import { useAuth } from '@/lib/auth'
import type { LandingClass } from './landing-types'
import { useContext, useState } from 'react'
import { PayOrderDialog } from '@/pages/member/Checkout'

type Detail = Omit<LandingClass, 'sessions' | 'coach'> & { remainingSeats: number; confirmedCount: number; registrationCloseAt: string; coach?: LandingClass['coach'] & { bio?: string | null; coachSports?: { sport: { id: number; name: string } }[] }; sessions: { id: number; startsAt: string; endsAt: string; status: string; room?: { id: number; name: string; location?: string | null } }[] }

export default function ClassDetail({ back = '/classes' }: { back?: string }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const query = useApi<Detail>(`/bookings/classes/${id}`)
  const [full, setFull] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [payId, setPayId] = useState<number | null>(null)
  const inShell = useContext(ShellPageContext) !== undefined

  const register = useAction(() => api.post<{ orderId: number; status: string }>(`/bookings/classes/${id}/register`), {
    silentError: true,
    invalidate: ['/bookings', '/members/me'],
    onSuccess: (r) => { setConfirming(false); if (r.status === 'CONFIRMED') navigate('/member/classes'); else setPayId(r.orderId) },
  })
  const waitlist = useAction(() => api.post(`/group-classes/${id}/waitlist`), {
    success: 'Đã thêm bạn vào danh sách chờ. Sportigo sẽ thông báo khi có chỗ trống.',
    invalidate: ['/waitlist'],
  })

  if (query.isLoading) return <div className="container" style={{ paddingTop: 120 }}><Loading /></div>
  if (query.error || !query.data) return <div className="container" style={{ paddingTop: 120 }}><ErrorState error={query.error} onRetry={query.refetch} /></div>
  const c = query.data
  const HeroTitle = inShell ? 'h2' : 'h1'
  const soldOut = c.remainingSeats <= 0 || full
  const scheduled = c.sessions.filter((s) => s.status === 'SCHEDULED')
  const weekly = [...new Map(scheduled.map((s) => [`${new Date(s.startsAt).getDay()}-${time(s.startsAt)}`, s])).values()].slice(0, 4)
  const registerError = register.error instanceof ApiError ? register.error : null

  const toLogin = () => navigate(`/login?next=${encodeURIComponent(window.location.pathname)}`)
  const onRegister = () => { if (!user) toLogin(); else { register.reset(); setConfirming(true) } }
  const onConfirm = () => register.mutate(undefined, {
    onError: (e) => { setConfirming(false); if (e instanceof ApiError && e.code === 'CLASS_FULL') setFull(true) },
  })

  return (
    <div className="page-public">
      {inShell && <Link to={back} className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Tất cả lớp</Link>}
      {inShell && <PageHeader title="Chi tiết lớp học" subtitle="Xem giới thiệu, lịch buổi học, huấn luyện viên và đăng ký lớp." />}
      <section className="detail-hero">
        <img src={sportImage(c.sport?.name, c.id, c.sport?.imageUrl)} alt="" />
        <div className="detail-hero-shade" />
        <div className="container detail-hero-copy">
          {!inShell && <Link to={back} className="back-link"><ArrowLeft size={16} />Tất cả lớp</Link>}
          <Chip tone="ink">{c.sport?.name}</Chip>
          <HeroTitle>{c.name}</HeroTitle>
          <div className="detail-hero-meta">
            <span><CalendarDays size={16} />{date(c.startDate)} – {date(c.endDate)}</span>
            {c.totalSessions && <span><Clock size={16} />{c.totalSessions} buổi · {c.sessionsPerWeek} buổi/tuần</span>}
            <span><Users size={16} />Tối đa {c.capacity} học viên</span>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 40 }}>
        <div className="container detail-grid">
          <div className="stack" style={{ ['--gap' as string]: '24px' }}>
            <section className="detail-block" aria-labelledby="intro-title">
              <div className="detail-block-head"><h2 id="intro-title">Giới thiệu lớp</h2></div>
              <div className="card card-pad desc-accent">
                <p className="detail-desc">{c.description || 'Lớp học theo giáo án chuẩn của Sportigo, chia nhóm theo trình độ và có đánh giá tiến bộ định kỳ.'}</p>
              </div>
            </section>

            <section className="detail-block" aria-labelledby="sessions-title">
              <div className="detail-block-head"><h2 id="sessions-title">Lịch buổi học</h2><Chip tone="blue">{scheduled.length} buổi</Chip></div>
              <div className="card session-card">
                <ol className="session-list">
                  {c.sessions.map((s, i) => (
                    <li key={s.id} className={s.status !== 'SCHEDULED' ? 'is-muted' : ''}>
                      <span className="session-no">{String(i + 1).padStart(2, '0')}</span>
                      <div><div className="session-date"><b>{dateLong(s.startsAt)}</b>{s.status !== 'SCHEDULED' && <Chip tone="gray">{s.status === 'CANCELLED' ? 'Đã hủy' : 'Đã học'}</Chip>}</div><span className="muted small">{time(s.startsAt)} – {time(s.endsAt)}</span></div>
                      <span className="muted small"><MapPin size={14} style={{ display: 'inline', verticalAlign: -2 }} /> {s.room?.name}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </section>

            {c.coach && (
              <section className="detail-block" aria-labelledby="coach-title">
                <div className="detail-block-head"><h2 id="coach-title">Huấn luyện viên</h2></div>
                <div className="card card-pad coach-inline">
                  <Avatar name={c.coach.user.displayName} src={c.coach.user.avatarUrl} size="lg" />
                  <div>
                    <h3 style={{ fontSize: 'var(--fs-lg)' }}>{c.coach.user.displayName}</h3>
                    <div className="row" style={{ ['--gap' as string]: '6px', marginTop: 6 }}>{c.coach.coachSports?.map((cs) => <Chip key={cs.sport.id} tone="blue">{cs.sport.name}</Chip>)}</div>
                  </div>
                </div>
              </section>
            )}
          </div>

          <aside className="booking-box" aria-labelledby="booking-title">
            <div className="detail-block-head"><h2 id="booking-title">Đăng ký lớp học</h2></div>
            <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            <div className="card booking-fee">
              <span className="muted small">Học phí trọn khóa</span>
              <b className="booking-price">{money(c.tuitionFee)}</b>
            </div>
            <div className="card card-body stack">
              <div className="stack" style={{ ['--gap' as string]: '10px' }}>
                <div className="row-between small"><span className="muted">Hạn đăng ký</span><b>{date(c.registrationCloseAt)}</b></div>
                <div className="row-between small"><span className="muted">Đã đăng ký</span><b className="tabular">{c.capacity - Math.max(0, c.remainingSeats)}/{c.capacity}</b></div>
              </div>
              {registerError && registerError.code !== 'CLASS_FULL' && <Alert tone="error">{registerError.message}</Alert>}
              {soldOut ? (
                <>
                  <Alert tone="warn">Lớp đã đủ chỗ. Tham gia danh sách chờ để được mời khi có học viên hủy.</Alert>
                  <Button block variant="energy" loading={waitlist.isPending} disabled={waitlist.isSuccess || (!!user && user.role !== 'MEMBER')} onClick={() => (user ? waitlist.mutate() : toLogin())}>
                    {waitlist.isSuccess ? 'Đã vào danh sách chờ' : 'Tham gia danh sách chờ'}
                  </Button>
                </>
              ) : (
                <Button block loading={register.isPending} disabled={!!user && user.role !== 'MEMBER'} onClick={onRegister}>
                  {user && user.role !== 'MEMBER' ? 'Chỉ hội viên được đăng ký' : 'Đăng ký & thanh toán'}
                </Button>
              )}
              <p className="booking-note"><ShieldCheck size={16} aria-hidden="true" /><span>Chỗ được giữ 15 phút để thanh toán sau khi tạo đơn.</span></p>
            </div>
            </div>
          </aside>
        </div>
      </section>

      <Modal open={confirming} onClose={() => { if (!register.isPending) setConfirming(false) }} title="Xác nhận đăng ký lớp" description="Kiểm tra lại thông tin trước khi tạo đơn."
        footer={<>
          <Button variant="secondary" disabled={register.isPending} onClick={() => setConfirming(false)}>Hủy</Button>
          <Button loading={register.isPending} onClick={onConfirm}>Tạo đơn & thanh toán</Button>
        </>}>
        <div className="stack">
          <div className="confirm-summary"><Kv items={[
            ['Lớp', <b key="n">{c.name}</b>],
            ['Môn', c.sport?.name ?? '—'],
            ['Thời gian', `${date(c.startDate)} – ${date(c.endDate)}`],
            ['Lịch học', weekly.length ? weekly.map((s) => `${DAY_NAMES[new Date(s.startsAt).getDay()]} ${time(s.startsAt)}`).join(' · ') : '—'],
            ['Số buổi', `${scheduled.length} buổi`],
            ...(c.coach ? [['Huấn luyện viên', c.coach.user.displayName] as [string, string]] : []),
            ['Học phí', <b key="f" className="tabular">{money(c.tuitionFee)}</b>],
          ]} /></div>
          <p className="booking-note"><ShieldCheck size={16} aria-hidden="true" /><span>Sau khi tạo đơn, chỗ của bạn được giữ 15 phút để thanh toán. Quá hạn, đơn tự hủy và chỗ được trả lại.</span></p>
        </div>
      </Modal>
      <PayOrderDialog orderId={payId} onClose={() => { setPayId(null); navigate('/member/classes') }} />
    </div>
  )
}
