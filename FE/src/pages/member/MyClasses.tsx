import { useState } from 'react'
import { Link } from 'react-router-dom'
import { XCircle, Search, ArrowRight, CalendarDays, Clock, MapPin, CreditCard, ListChecks, UserRound, Wallet } from 'lucide-react'
import { Alert, Button, Chip, ConfirmDialog, Empty, Modal, PageHeader, QueryState, StatusChip } from '@/components/ui'
import { FilterField, FilterMenu } from '@/components/FilterCard'
import { useAction, useApi } from '@/lib/hooks'
import { statusLabel } from '@/lib/labels'
import { api, asList } from '@/lib/api'
import { DAY_SHORT, date, dateLong, dateTime, money, time } from '@/lib/format'
import { sportImage } from '@/lib/images'
import { PayOrderDialog } from './Checkout'

type Registration = {
  id: number; status: string; price: string; registeredAt: string
  groupClass: { id: number; name: string; startDate: string; endDate: string; sport: { name: string; imageUrl?: string | null }; coach: { user: { displayName: string } }; sessions: { id: number; startsAt: string; endsAt: string; room: { name: string } }[] }
  order: { id: number; orderNumber: string; status: string; finalAmount: string; expiresAt: string | null } | null
}
type Waitlist = {
  id: number; status: string; position?: number | null; joinedAt: string; classId: number
  groupClass: { id: number; name: string; status: string; startDate?: string; endDate?: string; tuitionFee?: string; sport?: { id: number; name: string; imageUrl?: string | null }; coach?: { user: { displayName: string } } }
  invitations: { id: number; status: string; expiresAt?: string | null; order?: { id: number; orderNumber: string; status: string; expiresAt: string | null } | null }[]
}

export default function MyClasses() {
  const [tab, setTab] = useState<'active' | 'waitlist'>('active')
  const [sport, setSport] = useState('')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const regsAll = useApi<Registration[]>('/bookings/registrations/me')
  const regs = { ...regsAll, data: regsAll.data?.filter((r) => ['PENDING_PAYMENT', 'CONFIRMED'].includes(r.status)) } as typeof regsAll
  const waits = useApi<{ items: Waitlist[] }>('/waitlist/me')
  const [cancelId, setCancelId] = useState<number | null>(null)
  const [payId, setPayId] = useState<number | null>(null)
  const [sessionsOf, setSessionsOf] = useState<Registration | null>(null)
  const cancel = useAction((id: number) => api.post(`/bookings/registrations/${id}/cancel`), {
    success: 'Đã hủy đăng ký. Khoản hoàn (nếu có) sẽ được cộng vào ví.', invalidate: ['/bookings', '/members/me'], onSuccess: () => setCancelId(null),
  })
  const respond = useAction(({ classId, accept }: { classId: number; accept: boolean }) => api.post<{ order?: { id: number }; orderId?: number }>(`/group-classes/${classId}/waitlist/respond`, { accept }), {
    success: (r) => (r?.orderId || r?.order ? 'Đã nhận chỗ. Vui lòng thanh toán để xác nhận.' : 'Đã phản hồi lời mời.'), invalidate: ['/waitlist', '/bookings'],
  })

  const waitItems = asList<Waitlist>(waits.data)
  const offers = waitItems.filter((w) => w.status === 'OFFERED')
  // note: lọc theo môn + trạng thái; trạng thái đổi theo chế độ hiển thị (đăng ký / danh sách chờ)
  const sports = [...new Set([...(regs.data ?? []).map((r) => r.groupClass.sport?.name), ...waitItems.map((w) => w.groupClass.sport?.name)].filter(Boolean) as string[])].sort()
  const statusOptions = tab === 'active' ? ['CONFIRMED', 'PENDING_PAYMENT'] : [...new Set(waitItems.map((w) => w.status))]
  const match = (g: { name: string; sport?: { name: string } | null; coach?: { user: { displayName: string } } | null }) => !q || `${g.name} ${g.sport?.name ?? ''} ${g.coach?.user.displayName ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())
  const regsShown = { ...regs, data: regs.data?.filter((r) => match(r.groupClass) && (!sport || r.groupClass.sport?.name === sport) && (!status || r.status === status)) } as typeof regs
  const waitShown = waitItems.filter((w) => match(w.groupClass) && (!sport || w.groupClass.sport?.name === sport) && (!status || w.status === status))
  const active = (tab !== 'active' ? 1 : 0) + (sport ? 1 : 0) + (status ? 1 : 0)

  return (
    <>
      <PageHeader title="Lớp của tôi" subtitle="Theo dõi lớp đã đăng ký, buổi học sắp tới và danh sách chờ." />
      {offers.map((w) => (
        <Alert key={w.id} tone="info" icon={<ListChecks />} className="alert-center">
          <div className="row-between">
            <span>Lớp <b>{w.groupClass.name}</b> vừa có chỗ trống dành cho bạn{w.invitations[0]?.expiresAt ? ` — phản hồi trước ${dateTime(w.invitations[0].expiresAt)}` : ''}.</span>
            <span className="row">
              <Button size="sm" loading={respond.isPending && respond.variables?.accept} onClick={() => respond.mutate({ classId: w.groupClass.id, accept: true })}>Nhận chỗ</Button>
              <Button size="sm" variant="secondary" onClick={() => respond.mutate({ classId: w.groupClass.id, accept: false })}>Từ chối</Button>
            </span>
          </div>
        </Alert>
      ))}
      <div className="catalog-filters card" style={{ margin: '24px 0' }}>
        <div className="input-wrap">
          <Search />
          <input className="input" type="search" placeholder="Tìm theo tên lớp, HLV, môn…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm lớp" />
        </div>
        <FilterMenu active={active} onReset={() => { setTab('active'); setSport(''); setStatus('') }}>
        <FilterField label="Hiển thị">
          <select className="select" value={tab} onChange={(e) => { setTab(e.target.value as typeof tab); setStatus('') }}><option value="active">Đang theo học{regs.data ? ` (${regs.data.length})` : ''}</option><option value="waitlist">Danh sách chờ ({waitItems.length})</option></select>
        </FilterField>
        <FilterField label="Môn">
          <select className="select" value={sport} onChange={(e) => setSport(e.target.value)} disabled={!sports.length}>
            <option value="">Tất cả môn</option>
            {sports.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </FilterField>
        <FilterField label="Trạng thái">
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Mọi trạng thái</option>
            {statusOptions.map((st) => <option key={st} value={st}>{statusLabel(st)}</option>)}
          </select>
        </FilterField>
        </FilterMenu>
      </div>

      {tab === 'active' ? (
        <QueryState query={regsShown} isEmpty={(d) => !d.length} empty={<Empty icon={<CalendarDays />} title="Bạn chưa đăng ký lớp nào" action={<Link to="/member/browse" className="btn btn-primary">Khám phá lớp</Link>}>Hàng chục lớp nhóm đang mở đăng ký mỗi tuần.</Empty>}>
          {(list) => (
            <div className="stack">
              {list.map((r) => {
                const active = ['PENDING_PAYMENT', 'CONFIRMED'].includes(r.status)
                const upcoming = active ? r.groupClass.sessions.filter((s) => new Date(s.startsAt) > new Date()) : []
                const order = r.order
                return (
                  <article key={r.id} className={`reg-card card fit-card reg-tight ${active ? '' : 'is-ended'}`}>
                    <div className="reg-media">
                      <img src={sportImage(r.groupClass.sport.name, r.groupClass.id, r.groupClass.sport.imageUrl)} alt="" loading="lazy" />
                      <Chip tone="ink">{r.groupClass.sport.name}</Chip>
                    </div>
                    <div className="reg-body">
                      <header className="reg-head">
                        <h3>{r.groupClass.name}</h3>
                        <StatusChip status={r.status} />
                      </header>
                      <ul className="reg-meta">
                        <li><UserRound />HLV {r.groupClass.coach.user.displayName}</li>
                        <li><CalendarDays />{date(r.groupClass.startDate)} – {date(r.groupClass.endDate)}</li>
                        <li><Wallet />Học phí <b>{money(r.price)}</b></li>
                      </ul>
                      <footer className="reg-foot">
                        <span className="muted xs">
                          {r.status === 'PENDING_PAYMENT' && order?.expiresAt ? <>Hạn thanh toán <b className="text-warn">{dateTime(order.expiresAt)}</b></> : active ? `Còn ${upcoming.length} buổi · Đăng ký ${date(r.registeredAt)}` : `Đăng ký ${date(r.registeredAt)}${r.status === 'REFUNDED' ? ' · Đã hoàn tiền' : ' · Đã hủy đăng ký'}`}
                        </span>
                        <div className="row" style={{ ['--gap' as string]: '8px' }}>
                          {upcoming.length > 0 && <Button size="sm" variant="secondary" onClick={() => setSessionsOf(r)}><CalendarDays />Buổi sắp tới</Button>}
                          {active && <Button size="sm" variant="secondary" className="reg-cancel" onClick={() => setCancelId(r.id)}><XCircle />Hủy đăng ký</Button>}
                          {!active && <Link className="btn btn-sm btn-secondary" to={`/member/browse/${r.groupClass.id}`}>Xem lớp <ArrowRight size={14} /></Link>}
                          {r.status === 'PENDING_PAYMENT' && order && <Button size="sm" variant="energy" onClick={() => setPayId(order.id)}><CreditCard />Thanh toán {money(order.finalAmount)}</Button>}
                        </div>
                      </footer>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </QueryState>
      ) : (
        <QueryState query={waits} isEmpty={() => !waitShown.length} empty={<Empty icon={<ListChecks />} title="Không có danh sách chờ">Khi lớp hết chỗ, bạn có thể tham gia danh sách chờ để được mời khi có người hủy.</Empty>}>
          {() => (
            <div className="stack">
              {waitShown.map((w) => {
                const inv = w.invitations[0]
                const payable = inv?.order && ['PENDING_PAYMENT', 'CART'].includes(inv.order.status)
                return (
                  <article key={w.id} className={`reg-card card fit-card reg-tight ${w.status === 'OFFERED' ? 'is-offered' : ''}`}>
                    <div className="reg-media">
                      <img src={sportImage(w.groupClass.sport?.name, w.groupClass.id, w.groupClass.sport?.imageUrl)} alt="" loading="lazy" />
                      {w.groupClass.sport?.name && <Chip tone="ink">{w.groupClass.sport.name}</Chip>}
                      {w.position ? <span className="wait-badge" aria-label={`Vị trí ${w.position}`}>Vị trí <b>#{w.position}</b></span> : null}
                    </div>
                    <div className="reg-body">
                      <header className="reg-head"><h3>{w.groupClass.name}</h3><StatusChip status={w.status} /></header>
                      <ul className="reg-meta">
                        {w.groupClass.coach && <li><UserRound />HLV {w.groupClass.coach.user.displayName}</li>}
                        {w.groupClass.startDate && <li><CalendarDays />{date(w.groupClass.startDate)} – {date(w.groupClass.endDate)}</li>}
                        {w.groupClass.tuitionFee && <li><Wallet />Học phí <b>{money(w.groupClass.tuitionFee)}</b></li>}
                      </ul>
                      <footer className="reg-foot">
                        <span className="muted xs">
                          {inv?.expiresAt ? <>Hạn phản hồi <b className="text-warn">{dateTime(inv.expiresAt)}</b></> : <>Tham gia danh sách chờ {dateTime(w.joinedAt)}</>}
                        </span>
                        <div className="row" style={{ ['--gap' as string]: '8px' }}>
                          <Link className="btn btn-sm btn-secondary" to={`/member/browse/${w.groupClass.id}`}>Xem lớp <ArrowRight size={14} /></Link>
                          {payable && <Button size="sm" variant="energy" onClick={() => setPayId(inv!.order!.id)}><CreditCard />Thanh toán</Button>}
                        </div>
                      </footer>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </QueryState>
      )}

      <UpcomingSessionsDialog reg={sessionsOf} onClose={() => setSessionsOf(null)} />
      <PayOrderDialog orderId={payId} onClose={() => setPayId(null)} />
      <ConfirmDialog open={cancelId !== null} onClose={() => setCancelId(null)} onConfirm={() => cancelId && cancel.mutate(cancelId)} loading={cancel.isPending} tone="danger"
        title="Hủy đăng ký lớp?" confirmLabel="Hủy đăng ký"
        message="Theo chính sách, bạn cần hủy trước buổi học đầu tiên tối thiểu 48 giờ để được hoàn tiền. Chỗ của bạn sẽ được mời cho người trong danh sách chờ." />
    </>
  )
}

/** Danh sách buổi sắp tới của một lớp đã đăng ký */
function UpcomingSessionsDialog({ reg, onClose }: { reg: Registration | null; onClose: () => void }) {
  const list = reg ? reg.groupClass.sessions.filter((s) => new Date(s.startsAt) > new Date()).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) : []
  return (
    <Modal open={!!reg} onClose={onClose} title="Buổi sắp tới" description={reg ? `${reg.groupClass.name} · ${list.length} buổi` : undefined}
      footer={<Button variant="secondary" onClick={onClose}>Đóng</Button>}>
      <ul className="agenda">
        {list.map((s) => {
          const d = new Date(s.startsAt)
          return (
            <li key={s.id}>
              <div className="agenda-date"><span>{DAY_SHORT[d.getDay()]}</span><b>{String(d.getDate()).padStart(2, '0')}</b></div>
              <div className="agenda-body">
                <div className="agenda-title"><b>{dateLong(s.startsAt)}</b></div>
                <span className="muted small agenda-meta"><span><Clock size={13} />{time(s.startsAt)}–{time(s.endsAt)}</span><span><MapPin size={13} />{s.room.name}</span></span>
              </div>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
