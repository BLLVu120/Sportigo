import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bell, CalendarDays, Clock, CreditCard, IdCard, MapPin, Wallet } from 'lucide-react'
import { Card, Chip, Empty, QueryState, Stat } from '@/components/ui'
import { useApi } from '@/lib/hooks'
import { DAY_SHORT, date, dateLong, dayMonth, money, relative, time } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import { PayOrderDialog } from './Checkout'
import type { LandingClass, LandingPrivateCourse } from '../public/landing-types'

type Home = {
  profile: { displayName: string }
  nextSession: Session | null
  weekSchedule: Session[]
  recommendations: LandingClass[]
  privateRecommendations: LandingPrivateCourse[]
  activities: { id: string; type: string; title: string; description: string; occurredAt: string }[]
}
type Session = { registrationId: number; classId: number; className: string; sport: { name: string; imageUrl?: string | null }; coach: { displayName: string }; sessionId: number; startsAt: string; endsAt: string; room: { name: string } }
type Membership = { current: { endDate: string; plan: { name: string } } | null; validUntil: string | null; pendingOrder: { id: number } | null }
type WalletData = { balance: number }

export default function MemberHome() {
  const { user } = useAuth()
  const home = useApi<Home>('/members/me/home')
  const membership = useApi<Membership>('/members/me/membership')
  const [payId, setPayId] = useState<number | null>(null)
  const wallet = useApi<WalletData>('/members/me/wallet', { limit: 1 })

  return (
    <div className="stack" style={{ ['--gap' as string]: '24px' }}>
      <QueryState query={home}>
        {(data) => (
          <>
            <section className="welcome">
              <div className="welcome-copy">
                <h1>Sẵn sàng tập luyện, {user?.displayName.split(' ').slice(-1)[0]}?</h1>
                {data.nextSession ? (
                  <p>Buổi tiếp theo: <b>{data.nextSession.className}</b> — {dateLong(data.nextSession.startsAt)}, {time(data.nextSession.startsAt)} tại {data.nextSession.room.name}.</p>
                ) : <p>Bạn chưa có buổi học nào trong 7 ngày tới. Khám phá lớp mới để giữ nhịp tập nhé!</p>}
              </div>
              <div className="row welcome-actions">
                <Link to="/member/browse" className="btn btn-light">Khám phá lớp <ArrowRight /></Link>
                <Link to="/member/private-courses" className="btn btn-outline-light">Đặt khóa 1–1</Link>
              </div>
            </section>

            <div className="grid grid-2 stats-h">
              <Stat icon={<CalendarDays />} label="Buổi học 7 ngày tới" value={data.weekSchedule.length} meta="Lớp nhóm đã xác nhận" />
              <Stat icon={<IdCard />} tone="lime" label="Gói hội viên" value={membership.data?.current ? 'Đang hiệu lực' : 'Chưa có'} meta={membership.data?.validUntil ? `Đến ${date(membership.data.validUntil)}` : <Link className="link" to="/member/membership">Mua gói</Link>} />
              <Stat icon={<Wallet />} tone="sky" label="Số dư ví" value={wallet.data ? money(wallet.data.balance) : '—'} meta={<Link className="link" to="/member/wallet">Nạp tiền</Link>} />
              <Stat icon={<Bell />} tone="orange" label="Hoạt động mới" value={data.activities.length} meta="Thông báo & thanh toán" />
            </div>

            <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' }}>
              <section className="home-col">
                <div className="home-col-head"><h2 className="card-title">Lịch tuần này</h2></div>
                <Card pad={false} className="agenda-card">
                  <div className="card-body">
                {data.weekSchedule.length ? (
                  <ul className="agenda">
                    {data.weekSchedule.map((s) => {
                      const dm = dayMonth(s.startsAt)
                      return (
                        <li key={`${s.sessionId}`}>
                          <div className="agenda-date"><span>{DAY_SHORT[new Date(s.startsAt).getDay()]}</span><b>{dm.day}</b></div>
                          <div className="agenda-body"><div className="agenda-title"><b>{s.className}</b><Chip tone="blue">{s.sport.name}</Chip></div><span className="muted small agenda-meta"><span><Clock size={13} />{time(s.startsAt)}–{time(s.endsAt)}</span><span><MapPin size={13} />{s.room.name}</span></span></div>
                        </li>
                      )
                    })}
                  </ul>
                ) : <Empty icon={<CalendarDays />} title="Tuần này còn trống">Đăng ký một lớp nhóm để bắt đầu lịch tập.</Empty>}
                  </div>
                  <div className="card-link-foot"><Link to="/member/classes" className="link small"><CalendarDays size={15} />Lớp của tôi<ArrowRight size={14} /></Link></div>
                </Card>
              </section>
              <section className="home-col">
                <div className="home-col-head"><h2 className="card-title">Hoạt động gần đây</h2></div>
                <Card>
                {data.activities.length ? (
                  <ul className="timeline">
                    {[...data.activities].sort((x, y) => new Date(y.occurredAt).getTime() - new Date(x.occurredAt).getTime()).map((a) => <li key={a.id}><div><b className="small">{a.title}</b><p className="muted xs">{a.description}</p><span className="xs muted">{relative(a.occurredAt)}</span></div></li>)}
                  </ul>
                ) : <Empty icon={<Bell />} title="Chưa có hoạt động">Đăng ký lớp, thanh toán hay điểm danh của bạn sẽ hiện ở đây.</Empty>}
                </Card>
              </section>
            </div>

            {membership.data?.pendingOrder && (
              <button type="button" className="alert alert-warn alert-btn" onClick={() => setPayId(membership.data!.pendingOrder!.id)}><CreditCard /><div>Bạn có đơn gói hội viên đang chờ thanh toán. <b>Thanh toán ngay →</b></div></button>
            )}
          </>
        )}
      </QueryState>
    <PayOrderDialog orderId={payId} onClose={() => setPayId(null)} />
    </div>
  )
}
