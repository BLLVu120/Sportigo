import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarClock, CalendarDays, Check, CheckCircle2, Clock, Eye, Dumbbell, Info, Search, ShieldAlert, ShieldCheck, Timer, UserRound, Wallet as WalletIcon } from 'lucide-react'
import { Alert, Avatar, Button, Chip, ConfirmDialog, Empty, ErrorState, Input, Kv, Loading, Modal, PageHeader, Progress, QueryState, Select, StatusChip, Tabs, Textarea } from '@/components/ui'
import { PlanAssignCard, type PlanAssignment } from '../shared/PlanAssignCard'
import { useAction, useApi } from '@/lib/hooks'
import { api, asList, errorMessage } from '@/lib/api'
import { DAY_NAMES, DAY_SHORT, addDays, date, dateLong, dateTime, isoDay, money, time } from '@/lib/format'
import { SHIFTS } from '@/lib/labels'
import { sportImage } from '@/lib/images'
import { PayOrderDialog } from './Checkout'

type Course = {
  id: number; name: string; description?: string | null; price: string; totalSessions: number; sessionDurationMinutes: number; validityDays: number; status: string
  sport: { id: number; name: string; imageUrl?: string | null }
  coaches?: { customPrice?: string | null; coach: { userId: number; user: { id: number; displayName: string; avatarUrl?: string | null } } }[]
}
export type Enrollment = {
  id: number; status: string; purchasedSessions: number; remainingSessions: number; purchasedPrice: string; startDate: string; expiryDate: string
  member?: { userId: number; memberCode: string; user?: { displayName: string } }
  coach: { userId: number; user: { id: number; displayName: string } }
  privateCourse: Course
  schedules: { id: number; dayOfWeek: number; startTime: string; endTime: string; effectiveFrom: string; effectiveTo: string; status: string; room: { name: string }; exceptions?: OccurrenceException[]; attendances?: { id: number; sessionDate: string; status: string; startsAt: string; completedAt?: string | null; disputeReason?: string | null; resolutionNote?: string | null; resolvedAt?: string | null }[] }[]
}
type Pending = { id: number; sessionDate: string; startsAt: string; endsAt: string; enrollmentId?: number; courseId?: number; courseName: string; sport?: { id: number; name: string; imageUrl?: string | null } | null; coachName: string; autoConfirmAt: string }

/** Giờ dạng Time(6) của Prisma được trả về "1970-01-01THH:mm:00.000Z" → lấy HH:mm theo UTC */
export const clock = (value: string) => (value?.includes('T') ? value.slice(11, 16) : value?.slice(0, 5))

type OccurrenceException = { id?: number; sessionDate: string; action: string; rescheduledStartsAt?: string | null; rescheduledEndsAt?: string | null; reason?: string | null; changedAt?: string | null; newRoom?: { name: string } | null }
export type Occurrence = { scheduleId: number; date: string; start: string; end: string; room: string; changed?: string; moved?: boolean; exception?: OccurrenceException }

/** Sinh các buổi sắp tới từ lịch cố định: ngày đã hủy/dời giữ lại (mờ) và thêm dòng buổi dời ở giờ mới */
export function upcomingOccurrences(enrollment: Enrollment, limit = 8) {
  const result: Occurrence[] = []
  const today = isoDay()
  for (const s of enrollment.schedules.filter((x) => x.status === 'ACTIVE')) {
    const from = s.effectiveFrom.slice(0, 10) > today ? new Date(s.effectiveFrom) : new Date(today)
    const end = s.effectiveTo.slice(0, 10)
    let cursor = addDays(from, (s.dayOfWeek - from.getUTCDay() + 7) % 7)
    for (let i = 0; i < 20 && isoDay(cursor) <= end; i++) {
      const d = cursor.toISOString().slice(0, 10)
      const exception = s.exceptions?.find((e) => e.sessionDate.slice(0, 10) === d)
      if (d >= today) result.push({ scheduleId: s.id, date: d, start: clock(s.startTime), end: clock(s.endTime), room: s.room.name, changed: exception?.action, exception })
      cursor = addDays(cursor, 7)
    }
    for (const x of s.exceptions ?? []) {
      if (x.action !== 'RESCHEDULED' || !x.rescheduledStartsAt || isoDay(new Date(x.rescheduledStartsAt)) < today) continue
      result.push({ scheduleId: s.id, date: isoDay(new Date(x.rescheduledStartsAt)), start: time(x.rescheduledStartsAt), end: x.rescheduledEndsAt ? time(x.rescheduledEndsAt) : '', room: x.newRoom?.name ?? s.room.name, moved: true, exception: x })
    }
  }
  return result.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, limit)
}

/* ============================== Danh sách ============================== */
export function MemberPrivateCourses() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState<'browse' | 'mine'>(() => (params.get('tab') === 'mine' ? 'mine' : 'browse'))
  const courses = useApi<Course[]>('/private-courses')
  const enrollments = useApi<Enrollment[]>('/private-courses/enrollments')
  const pending = useApi<Pending[]>('/private-courses/attendances/pending')
  const pendingList = asList<Pending>(pending.data)
  const active = (enrollments.data ?? []).filter((e) => ['ACTIVE', 'PENDING_PAYMENT'].includes(e.status))

  return (
    <>
      <PageHeader title="Huấn luyện 1–1" subtitle="Lộ trình riêng với huấn luyện viên, chọn ca học cố định mỗi tuần." />
      {pendingList.length > 0 && (
        <Alert tone="warn" icon={<ShieldAlert />} className="alert-center"><div className="row-between"><span>Có <b>{pendingList.length}</b> buổi 1–1 HLV vừa ghi nhận đang chờ bạn xác nhận.</span><Link className="btn btn-sm btn-primary" to={pendingList[0].enrollmentId ? `/member/enrollments/${pendingList[0].enrollmentId}?tab=history` : '/member/private-courses?tab=mine'}>Xem ngay</Link></div></Alert>
      )}
      <div style={{ margin: '24px 0' }}>
        <Tabs value={tab} onChange={setTab} items={[
          { value: 'browse', label: 'Khóa đang mở' },
          { value: 'mine', label: 'Khóa của tôi', count: active.length },
        ]} />
      </div>
      {tab === 'browse' && (
        <QueryState query={courses} isEmpty={(d) => !d.filter((c) => c.status === 'ACTIVE').length} empty={<Empty icon={<Dumbbell />} title="Chưa có khóa 1–1 mở đăng ký" />}>
          {(list) => (
            <div className="catalog-grid">
              {list.filter((c) => c.status === 'ACTIVE').map((c) => (
                <Link key={c.id} to={`/member/private-courses/${c.id}`} className="catalog-card card-hover">
                  <div className="catalog-media"><img src={sportImage(c.sport.name, c.id, c.sport.imageUrl)} alt="" loading="lazy" /><Chip tone="ink" className="catalog-sport">{c.sport.name}</Chip></div>
                  <div className="catalog-body">
                    <h3>{c.name}</h3>
                    <p className="muted small catalog-desc">{c.description || 'Giáo án cá nhân hóa, đánh giá tiến bộ sau mỗi buổi.'}</p>
                    <div className="catalog-meta"><span><Dumbbell size={15} />{c.totalSessions} buổi</span><span><Timer size={15} />{c.sessionDurationMinutes} phút</span><span><CalendarDays size={15} />{c.validityDays} ngày</span><span><UserRound size={15} />{c.coaches?.length ?? 0} HLV phụ trách</span></div>
                    <div className="catalog-foot"><span className="small muted">Học phí</span><b className="catalog-price">{money(c.price)}</b></div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </QueryState>
      )}
      {tab === 'mine' && (
        <QueryState query={enrollments} isEmpty={(d) => !d.length} empty={<Empty icon={<Dumbbell />} title="Bạn chưa có khóa 1–1" action={<Button onClick={() => setTab('browse')}>Chọn khóa học</Button>} />}>
          {(list) => <div className="stack" style={{ ['--gap' as string]: '16px' }}>{list.map((e) => <EnrollmentCard key={e.id} e={e} to={`/member/enrollments/${e.id}`} />)}</div>}
        </QueryState>
      )}
    </>
  )
}

export function EnrollmentCard({ e, to, who, hideFee = false }: { e: Enrollment; to: string; who?: ReactNode; hideFee?: boolean }) {
  const used = e.purchasedSessions - e.remainingSessions
  const c = e.privateCourse
  const schedules = e.schedules.filter((s) => s.status === 'ACTIVE')
  return (
    <Link to={to} className="reg-card card enroll-card fit-card">
      <div className="reg-media">
        <img src={sportImage(c.sport?.name, c.id, c.sport?.imageUrl)} alt="" loading="lazy" />
        {c.sport?.name && <Chip tone="ink">{c.sport.name}</Chip>}
      </div>
      <div className="reg-body">
        <header className="reg-head">
          <h3>{c.name}</h3>
          <StatusChip status={e.status} />
        </header>
        <ul className="reg-meta">
          <li><UserRound />{who ?? <>HLV {e.coach.user.displayName}</>}</li>
          <li><CalendarDays />{date(e.startDate)} – {date(e.expiryDate)}</li>
          {!hideFee && <li><WalletIcon />Học phí <b>{money(e.purchasedPrice)}</b></li>}
        </ul>
        {schedules.length > 0 && (
          <div className="reg-upcoming">
            <span className="reg-label">Lịch cố định</span>
            <div className="session-pills">
              {schedules.map((s) => <span key={s.id} className="session-pill"><b>{DAY_SHORT[s.dayOfWeek]}</b><i aria-hidden="true">·</i>{clock(s.startTime)}–{clock(s.endTime)}<i aria-hidden="true">·</i>{s.room.name}</span>)}
            </div>
          </div>
        )}
        <footer className="reg-foot">
          <div className="enroll-progress">
            <span className="xs muted">Đã học <b>{used}/{e.purchasedSessions}</b> buổi · còn {e.remainingSessions}</span>
            <Progress value={used} max={e.purchasedSessions} tone="lime" label="Tiến độ khóa học" />
          </div>
          <span className="btn btn-sm btn-secondary">Xem chi tiết <ArrowRight size={14} /></span>
        </footer>
      </div>
    </Link>
  )
}

/* ============================== Chi tiết khóa + đặt lịch ============================== */
type Preview = { price: string | number; totalSessions: number; expiryDate: string; occurrences: { startsAt: string; endsAt: string; shiftCode: string }[] }

export function PrivateCourseBooking() {
  const { id } = useParams()
  const navigate = useNavigate()
  const query = useApi<Course>(`/private-courses/${id}`)
  const [coachId, setCoachId] = useState<number | ''>('')
  const [coachPicker, setCoachPicker] = useState(false)
  const [startDate, setStartDate] = useState(isoDay(addDays(new Date(), 1)))
  const [slots, setSlots] = useState<string[]>([])
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState('')
  const [payId, setPayId] = useState<number | null>(null)

  const schedules = useMemo(() => slots.map((key) => { const [d, code] = key.split(':'); return { dayOfWeek: Number(d), shiftCode: code } }), [slots])
  const body = { coachId: Number(coachId), startDate, schedules }

  const previewAction = useAction(() => api.post<Preview>(`/private-courses/${id}/enroll/preview`, body), { silentError: true, onSuccess: (r) => { setPreview(r); setError('') } })
  const enroll = useAction(() => api.post<{ order: { id: number }; enrollment: { status: string } }>(`/private-courses/${id}/enroll`, body), {
    silentError: true, invalidate: ['/private-courses'],
    onSuccess: (r) => { if (r.enrollment?.status === 'ACTIVE') navigate('/member/private-courses?tab=mine'); else setPayId(r.order.id) },
  })

  if (query.isLoading) return <Loading />
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />
  const c = query.data
  const coaches = c.coaches ?? []
  const coach = coaches.find((cc) => cc.coach.userId === coachId)
  const fee = preview?.price ?? coach?.customPrice ?? c.price
  const toggle = (key: string) => { setPreview(null); setSlots((s) => (s.includes(key) ? s.filter((k) => k !== key) : [...s, key])) }
  const ready = coachId !== '' && slots.length > 0 && !!startDate
  const runPreview = () => { if (!ready) { setError('Chọn huấn luyện viên, ngày bắt đầu và ít nhất một ca học.'); return } previewAction.mutate(undefined, { onError: (e) => setError(errorMessage(e)) }) }

  return (
    <div className="page-public">
      <Link to="/member/private-courses" className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Tất cả khóa</Link>
      <PageHeader title="Chi tiết khóa 1–1" subtitle="Xem giới thiệu, chọn huấn luyện viên và ca học cố định mỗi tuần." />
      <section className="detail-hero">
        <img src={sportImage(c.sport.name, c.id, c.sport.imageUrl)} alt="" />
        <div className="detail-hero-shade" />
        <div className="container detail-hero-copy">
          <Chip tone="ink">{c.sport.name}</Chip>
          <h2>{c.name}</h2>
          <div className="detail-hero-meta">
            <span><Dumbbell size={16} />{c.totalSessions} buổi</span>
            <span><Timer size={16} />{c.sessionDurationMinutes} phút/buổi</span>
            <span><CalendarDays size={16} />Hiệu lực {c.validityDays} ngày</span>
            <span><UserRound size={16} />{coaches.length} HLV phụ trách</span>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 40 }}>
        <div className="container detail-grid">
          <div className="stack" style={{ ['--gap' as string]: '24px' }}>
            <section className="detail-block" aria-labelledby="intro-title">
              <div className="detail-block-head"><h2 id="intro-title">Giới thiệu khóa</h2></div>
              <div className="card card-pad desc-accent">
                <p className="detail-desc">{c.description || 'Huấn luyện cá nhân với giáo án riêng và đánh giá tiến bộ định kỳ.'}</p>
              </div>
            </section>

            <section className="detail-block" aria-labelledby="coach-title">
              <div className="card reg-step-card stack">
                <header className="reg-step"><span className={`reg-step-num${coachId !== '' ? ' is-done' : ''}`}>{coachId !== '' ? <Check /> : 1}</span><div><h2 className="card-title" id="coach-title">Huấn luyện viên</h2><span className="xs muted">{coaches.length} HLV phụ trách · học phí tùy HLV</span></div>{coaches.length > 0 && <Button size="sm" variant="secondary" onClick={() => setCoachPicker(true)}>{coach ? 'Đổi' : <><Search />Chọn HLV</>}</Button>}</header>
                {coaches.length ? (coach && (
                  <div className="reg-member is-selected"><Avatar name={coach.coach.user.displayName} src={coach.coach.user.avatarUrl} /><span className="reg-member-copy"><b>{coach.coach.user.displayName}</b><span className="xs muted">Học phí {money(coach.customPrice ?? c.price)}</span></span></div>
                )) : <Alert tone="warn">Khóa chưa có huấn luyện viên phụ trách.</Alert>}
              </div>
            </section>

            <section className="detail-block" aria-labelledby="shift-title">
              <div className="card reg-step-card">
                <header className="reg-step"><span className={`reg-step-num${!!startDate ? ' is-done' : ''}`}>{!!startDate ? <Check /> : 2}</span><div><h2 className="card-title" id="start-title">Ngày bắt đầu</h2><span className="xs muted">Lịch cố định được xếp từ ngày này trở đi</span></div><input id="start-date" type="date" className="input reg-step-input" aria-labelledby="start-title" value={startDate} min={isoDay()} onChange={(e) => { setStartDate(e.target.value); setPreview(null) }} /></header>
              </div>
              <div className="card reg-step-card stack" style={{ marginTop: 24 }}>
                <header className="reg-step"><span className={`reg-step-num${slots.length > 0 ? ' is-done' : ''}`}>{slots.length > 0 ? <Check /> : 3}</span><div><h2 className="card-title" id="shift-title">Ca học mỗi tuần</h2><span className="xs muted">Đã chọn {slots.length} ca/tuần · mỗi ca 90 phút</span></div></header>
                <div className="shift-grid" role="group" aria-label="Lưới ca học theo tuần">
                  <div className="shift-grid-head" />
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="shift-grid-head">{DAY_SHORT[d]}</div>)}
                  {SHIFTS.map((s) => (
                    <div key={s.code} style={{ display: 'contents' }}>
                      <div className="shift-label"><b>{s.code}</b><span>{s.startTime}</span></div>
                      {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                        const key = `${d}:${s.code}`
                        return <button key={key} type="button" className="shift-cell" aria-pressed={slots.includes(key)} aria-label={`${DAY_NAMES[d]} ${s.startTime}–${s.endTime}`} onClick={() => toggle(key)} />
                      })}
                    </div>
                  ))}
                </div>
                <p className="booking-note"><Info size={16} aria-hidden="true" /><span>Mỗi ca 90 phút. Chọn một hoặc nhiều ca mỗi tuần; lịch lặp lại cho tới khi học hết số buổi.</span></p>
              </div>
            </section>
          </div>

          <aside className="booking-box" aria-labelledby="booking-title">
            <div className="detail-block-head"><h2 id="booking-title">Đặt khóa học</h2></div>
            <div className="stack" style={{ ['--gap' as string]: '16px' }}>
              <div className="card booking-fee">
                <span className="muted small">Học phí trọn khóa</span>
                <b className="booking-price">{money(fee)}</b>
              </div>
              <div className="card card-body stack">
                <div className="stack" style={{ ['--gap' as string]: '10px' }}>
                  <div className="row-between small"><span className="muted">Huấn luyện viên</span><b>{coach?.coach.user.displayName ?? '—'}</b></div>
                  <div className="row-between small"><span className="muted">Ngày bắt đầu</span><b>{startDate ? date(startDate) : '—'}</b></div>
                  <div className="row-between small"><span className="muted">Ca mỗi tuần</span><b className="tabular">{slots.length}</b></div>
                  {preview && <>
                    <div className="row-between small"><span className="muted">Số buổi xếp được</span><b className="tabular">{preview.occurrences.length}/{preview.totalSessions}</b></div>
                    <div className="row-between small"><span className="muted">Hết hạn</span><b>{date(preview.expiryDate)}</b></div>
                  </>}
                </div>
                {error && <Alert tone="error">{error}</Alert>}
                {enroll.error && <Alert tone="error">{errorMessage(enroll.error)}</Alert>}
                {preview ? (
                  <div className="stack" style={{ ['--gap' as string]: '8px' }}>
                    <Button block loading={enroll.isPending} onClick={() => enroll.mutate()}>Đăng ký & thanh toán</Button>
                    <Button variant="secondary" block onClick={() => setPreview(null)}>Đổi lịch</Button>
                  </div>
                ) : <Button block loading={previewAction.isPending} onClick={runPreview} disabled={!coaches.length}>Kiểm tra lịch trống</Button>}
                <p className="booking-note"><ShieldCheck size={16} aria-hidden="true" /><span>Lịch học được giữ 15 phút để thanh toán sau khi tạo đơn.</span></p>
              </div>
              {schedules.length > 0 && (
                <div className="card occ-box">
                  <div className="occ-head"><span>Ca cố định mỗi tuần</span><Chip tone="blue">{schedules.length} ca</Chip></div>
                  <div className="session-pills occ-pills">{[...schedules].sort((a, b) => ((a.dayOfWeek + 6) % 7) - ((b.dayOfWeek + 6) % 7) || a.shiftCode.localeCompare(b.shiftCode)).map((s) => <span key={`${s.dayOfWeek}${s.shiftCode}`} className="session-pill"><b>{DAY_SHORT[s.dayOfWeek]}</b>{SHIFTS.find((x) => x.code === s.shiftCode)?.startTime}</span>)}</div>
                </div>
              )}
              {preview && (
                <div className="card occ-box">
                  <div className="occ-head"><span>Lịch dự kiến</span><Chip tone="blue">{preview.occurrences.length} buổi</Chip></div>
                  <ol className="occ-list occ-scroll" tabIndex={0} aria-label="Lịch dự kiến">
                    {preview.occurrences.map((o, i) => {
                      const d = new Date(o.startsAt)
                      return (
                        <li key={i}>
                          <span className="occ-date"><small>{DAY_SHORT[d.getDay()]}</small><b>{String(d.getDate()).padStart(2, '0')}</b></span>
                          <span className="occ-info"><b>{time(o.startsAt)} – {time(o.endsAt)}</b><span className="muted xs">Tháng {d.getMonth() + 1}/{d.getFullYear()} · Ca {o.shiftCode}</span></span>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>
      <Modal open={coachPicker} onClose={() => setCoachPicker(false)} title="Chọn huấn luyện viên" description="Học phí trọn khóa tùy theo huấn luyện viên.">
        <ul className="reg-members" role="radiogroup" aria-label="Chọn huấn luyện viên">{coaches.map((cc) => <li key={cc.coach.userId}><button type="button" role="radio" aria-checked={coachId === cc.coach.userId} className={`reg-member${coachId === cc.coach.userId ? ' is-selected' : ''}`} onClick={() => { setCoachId(cc.coach.userId); setPreview(null); setCoachPicker(false) }}><Avatar name={cc.coach.user.displayName} src={cc.coach.user.avatarUrl} /><span className="reg-member-copy"><b>{cc.coach.user.displayName}</b><span className="xs muted">Học phí {money(cc.customPrice ?? c.price)}</span></span><ArrowRight className="reg-member-go" /></button></li>)}</ul>
      </Modal>
      <PayOrderDialog orderId={payId} onClose={() => { setPayId(null); navigate('/member/private-courses?tab=mine') }} />
    </div>
  )
}

/* ============================== Chi tiết enrollment ============================== */
/** Ô ngày nhỏ (thứ + ngày) dùng trong danh sách buổi học */
export function DateTile({ date: d }: { date: string }) {
  const x = new Date(d)
  return <span className="occ-date"><small>{DAY_SHORT[x.getDay()]}</small><b>{String(x.getDate()).padStart(2, '0')}</b></span>
}

/** Thẻ tổng quan khóa 1–1 (dùng chung cho hội viên và HLV) */
export function EnrollmentHero({ e, who, aside, hideFee = false }: { e: Enrollment; who: ReactNode; aside?: ReactNode; hideFee?: boolean }) {
  const c = e.privateCourse
  const used = e.purchasedSessions - e.remainingSessions
  const schedules = e.schedules.filter((s) => s.status === 'ACTIVE')
  return (
    <article className="reg-card card enroll-card fit-card enroll-hero">
      <div className="reg-media">
        <img src={sportImage(c.sport?.name, c.id, c.sport?.imageUrl)} alt="" />
        {c.sport?.name && <Chip tone="ink">{c.sport.name}</Chip>}
      </div>
      <div className="reg-body">
        <header className="reg-head">
          <h2 className="enroll-title">{c.name}</h2>
          <StatusChip status={e.status} />
        </header>
        <ul className="reg-meta">
          <li><UserRound />{who}</li>
          <li><CalendarDays />{date(e.startDate)} – {date(e.expiryDate)}</li>
          {!hideFee && <li><WalletIcon />Học phí <b>{money(e.purchasedPrice)}</b></li>}
        </ul>
        {schedules.length > 0 && (
          <div className="reg-upcoming">
            <span className="reg-label">Lịch cố định</span>
            <div className="session-pills">
              {schedules.map((s) => <span key={s.id} className="session-pill"><b>{DAY_SHORT[s.dayOfWeek]}</b><i aria-hidden="true">·</i>{clock(s.startTime)}–{clock(s.endTime)}<i aria-hidden="true">·</i>{s.room.name}</span>)}
            </div>
          </div>
        )}
        <footer className="reg-foot">
          <div className="enroll-progress">
            <span className="xs muted">Đã học <b>{used}/{e.purchasedSessions}</b> buổi · còn {e.remainingSessions}</span>
            <Progress value={used} max={e.purchasedSessions} tone="lime" label="Tiến độ khóa học" />
          </div>
          {aside && <div className="enroll-plan">{aside}</div>}
        </footer>
      </div>
    </article>
  )
}

export function EnrollmentDetail() {
  const { id } = useParams()
  const query = useApi<Enrollment>(`/private-courses/enrollments/${id}`)
  const plans = useApi<unknown>(`/private-enrollments/${id}/plans`)
  // note: nội dung + mục đã xong của giáo án lấy từ trang tiến độ (cùng id phân công)
  const training = useApi<{ planAssignments: { id: number; workoutPlan: { items: { id: number; weekNumber: number; sessionNumber: number; title: string; content: string; sets?: number | null; repetitions?: number | null; durationMinutes?: number | null }[] }; completedItems: { workoutPlanItemId: number }[] }[] }>('/members/me/training')
  const [change, setChange] = useState<{ scheduleId: number; date: string } | null>(null)
  const [action, setAction] = useState<'CANCELLED' | 'RESCHEDULED'>('CANCELLED')
  const [reason, setReason] = useState('')
  const [newStartsAt, setNewStartsAt] = useState('')
  const [search] = useSearchParams()
  const [tab, setTab] = useState<'upcoming' | 'history' | 'plans'>(() => (search.get('tab') === 'history' ? 'history' : search.get('tab') === 'plans' ? 'plans' : 'upcoming'))
  const [disputeView, setDisputeView] = useState<number | null>(null)
  const [occView, setOccView] = useState<Occurrence | null>(null)
  // Xác nhận / khiếu nại buổi HLV vừa ghi nhận ngay trong Lịch sử buổi học
  const [disputeId, setDisputeId] = useState<number | null>(null)
  const confirmAtt = useAction((attId: number) => api.post(`/private-courses/attendances/${attId}/confirm`), { success: 'Đã xác nhận buổi học', invalidate: ['/private-courses'] })
  const disputeAtt = useAction(({ attId, reason }: { attId: number; reason: string }) => api.post(`/private-courses/attendances/${attId}/dispute`, { reason }), {
    success: 'Đã gửi khiếu nại tới quản lý', invalidate: ['/private-courses'], onSuccess: () => setDisputeId(null),
  })
  const submit = useAction(() => api.patch(`/private-courses/enrollments/${id}/schedules/${change!.scheduleId}/occurrences/${change!.date}`, { action, reason, ...(action === 'RESCHEDULED' ? { newStartsAt: new Date(newStartsAt).toISOString() } : {}) }), {
    success: () => (action === 'CANCELLED' ? 'Đã hủy buổi học' : 'Đã dời buổi học'), invalidate: ['/private-courses'], onSuccess: () => setChange(null),
  })

  if (query.isLoading) return <Loading />
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />
  const e = query.data
  const occ = upcomingOccurrences(e, 10)
  const history = e.schedules.flatMap((s) => (s.attendances ?? []).map((a) => ({ ...a, room: s.room.name }))).sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
  const planList = asList<PlanAssignment>(plans.data)


  return (
    <>
      <Link to="/member/private-courses?tab=mine" className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Khóa của tôi</Link>
      <PageHeader title="Chi tiết khóa 1–1" subtitle="Theo dõi tiến độ, lịch cố định và đổi buổi học khi cần." />
      <EnrollmentHero e={e} who={<>HLV {e.coach.user.displayName}</>} />

      <div style={{ marginTop: 28 }}>
        <div style={{ marginBottom: 20 }}>
          <Tabs value={tab} onChange={setTab} items={[
            { value: 'upcoming', label: 'Buổi sắp tới', count: occ.length },
            { value: 'history', label: 'Lịch sử buổi học', count: history.length },
            { value: 'plans', label: 'Giáo án', count: planList.length },
          ]} />
        </div>
        {tab === 'upcoming' && (<>
          <div style={{ marginBottom: 16 }}><Alert tone="info">Bạn có thể hủy hoặc dời từng buổi theo chính sách của trung tâm.</Alert></div>
          <div className="card occ-card">
            {occ.length ? (
              <ol className="occ-list">
                {occ.map((o) => (
                  <li key={`${o.scheduleId}-${o.date}${o.moved ? '-moved' : ''}`} className={o.changed ? 'is-muted' : ''}>
                    <DateTile date={o.date} />
                    <OccurrenceInfo o={o} />
                    {o.exception && <Button size="sm" variant="secondary" onClick={() => setOccView(o)}><Eye />Xem chi tiết</Button>}
                    {!o.changed && !o.moved && e.status === 'ACTIVE' && <Button size="sm" variant="primary-soft" onClick={() => { setChange({ scheduleId: o.scheduleId, date: o.date }); setReason(''); setAction('CANCELLED') }}><CalendarClock />Hủy / dời buổi</Button>}
                  </li>
                ))}
              </ol>
            ) : <Empty icon={<CalendarDays />} title="Không còn buổi sắp tới" />}
          </div>
        </>)}
        {tab === 'history' && (
          <div className="card occ-card">
            {history.length ? (
              <ol className="occ-list">
                {history.map((a) => (
                  <li key={a.id}>
                    <DateTile date={a.sessionDate} />
                    <span className="occ-info"><span className="occ-title"><b>{time(a.startsAt)}</b><StatusChip status={a.status} label={a.status === 'REJECTED' ? 'Không tính' : undefined} /></span><span className="muted xs">{dateLong(a.sessionDate)} · {a.room}</span>{a.status === 'PENDING_CONFIRMATION' && <span className="xs text-orange auto-confirm-note">Hệ thống tự xác nhận lúc <b>{dateTime(new Date(new Date(a.completedAt ?? a.startsAt).getTime() + 48 * 3_600_000).toISOString())}</b> nếu bạn không phản hồi</span>}</span>
                    {a.disputeReason && <Button size="sm" variant="secondary" onClick={() => setDisputeView(a.id)}><Eye />Xem chi tiết</Button>}
                    {a.status === 'PENDING_CONFIRMATION' && (
                      <div className="row" style={{ ['--gap' as string]: '8px', marginLeft: 'auto' }}>
                        <Button size="sm" variant="secondary" onClick={() => setDisputeId(a.id)}><ShieldAlert />Khiếu nại</Button>
                        <Button size="sm" loading={confirmAtt.isPending && confirmAtt.variables === a.id} onClick={() => confirmAtt.mutate(a.id)}><CheckCircle2 />Đã học</Button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            ) : <Empty icon={<Clock />} title="Chưa có buổi nào được ghi nhận" />}
          </div>
        )}
        {tab === 'plans' && (
          planList.length ? (
            <div className="stack" style={{ ['--gap' as string]: '16px' }}>
              {planList.map((p) => { const t = training.data?.planAssignments.find((x) => x.id === p.id); return <PlanAssignCard key={p.id} a={p} course={e.privateCourse.name} steps={t ? { items: t.workoutPlan.items, doneIds: t.completedItems.map((c) => c.workoutPlanItemId) } : undefined} action={<Link to="/member/training" className="btn btn-secondary btn-sm">Xem nội dung</Link>} /> })}
            </div>
          ) : <div className="card"><Empty icon={<Dumbbell />} title="HLV chưa giao giáo án">Giáo án sẽ hiện ở đây khi HLV giao cho khóa này.</Empty></div>
        )}
      </div>
      <DisputeDetail a={history.find((x) => x.id === disputeView)} onClose={() => setDisputeView(null)} />
      <OccurrenceChangeDialog o={occView} onClose={() => setOccView(null)} />
      <ConfirmDialog open={disputeId !== null} onClose={() => setDisputeId(null)} tone="danger" title="Khiếu nại buổi học" confirmLabel="Gửi khiếu nại" loading={disputeAtt.isPending}
        message="Buổi học sẽ chưa bị trừ cho tới khi quản lý xử lý khiếu nại." reason={{ label: 'Lý do', min: 5, placeholder: 'VD: Tôi không tham gia buổi này…' }}
        onConfirm={(reason) => disputeId && disputeAtt.mutate({ attId: disputeId, reason: reason ?? '' })} />
      <Modal open={!!change} onClose={() => setChange(null)} title="Hủy / dời buổi học" description={change ? dateLong(change.date) : ''}
        footer={<><Button variant="secondary" onClick={() => setChange(null)}>Đóng</Button><Button loading={submit.isPending} disabled={reason.trim().length < 3 || (action === 'RESCHEDULED' && !newStartsAt)} onClick={() => submit.mutate()}><Check />Xác nhận</Button></>}>
        <div className="stack">
          <Select label="Thao tác" value={action} onChange={(ev) => setAction(ev.target.value as typeof action)} options={[{ value: 'CANCELLED', label: 'Hủy buổi này' }, { value: 'RESCHEDULED', label: 'Dời sang thời gian khác' }]} />
          {action === 'RESCHEDULED' && <Input type="datetime-local" label="Thời gian mới" value={newStartsAt} onChange={(ev) => setNewStartsAt(ev.target.value)} />}
          <Textarea label="Lý do" required value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="VD: Tôi bận công tác…" />
        </div>
      </Modal>
    </>
  )
}

type HistoryItem = { id: number; sessionDate: string; status: string; startsAt: string; room: string; disputeReason?: string | null; resolutionNote?: string | null; resolvedAt?: string | null }

/** Chi tiết khiếu nại một buổi 1–1: lý do hội viên gửi và phản hồi của quản lý */
function DisputeDetail({ a, onClose }: { a?: HistoryItem; onClose: () => void }) {
  const resolved = !!a?.resolutionNote
  return (
    <Modal open={!!a} onClose={onClose} title={<span className="row" style={{ gap: 10 }}>Chi tiết khiếu nại{a && <StatusChip status={a.status} label={a.status === 'REJECTED' ? 'Không tính' : undefined} />}</span>}
      footer={<Button variant="secondary" onClick={onClose}>Đóng</Button>}>
      {a && (
        <div className="stack">
          <div className="confirm-summary"><Kv items={[
            ['Ngày học', dateLong(a.sessionDate)],
            ['Giờ học', time(a.startsAt)],
            ['Phòng', a.room],
            ['Kết quả', a.status === 'DISPUTED' ? 'Đang chờ quản lý xử lý' : a.status === 'CONFIRMED' ? 'Giữ buổi — trừ vào gói' : 'Không tính — hoàn lại vào gói'],
            ...(a.resolvedAt ? [['Xử lý lúc', dateTime(a.resolvedAt)] as [string, string]] : []),
          ]} /></div>
          <p className="assess-comment"><b className="text-primary-strong">Lý do khiếu nại:</b> {a.disputeReason}</p>
          {resolved
            ? <p className={`assess-comment ${a.status === 'CONFIRMED' ? 'is-rec' : 'is-reject'}`}><b>Phản hồi của quản lý:</b> {a.resolutionNote}</p>
            : <Alert tone="info" icon={<Info />}>Buổi học chưa bị trừ cho tới khi quản lý xử lý. Bạn sẽ nhận thông báo khi có kết quả.</Alert>}
        </div>
      )}
    </Modal>
  )
}

/** Giờ + nhãn của một buổi trong danh sách sắp tới (dùng chung hội viên và HLV) */
export function OccurrenceInfo({ o }: { o: Occurrence }) {
  return (
    <span className="occ-info">
      <span className="occ-title"><b>{o.start}{o.end ? ` – ${o.end}` : ''}</b>
        {o.changed && <Chip tone="gray">{o.changed === 'CANCELLED' ? 'Đã hủy' : o.exception?.rescheduledStartsAt ? `Đã dời sang ${date(o.exception.rescheduledStartsAt).slice(0, 5)}` : 'Đã dời'}</Chip>}
        {o.moved && <Chip tone="violet">{`Dời từ ${date(o.exception!.sessionDate).slice(0, 5)}`}</Chip>}
      </span>
      <span className="muted xs">{dateLong(o.date)} · {o.room}</span>
    </span>
  )
}

/** Chi tiết buổi đã hủy/dời: thao tác, ngày cũ, giờ mới, lý do */
export function OccurrenceChangeDialog({ o, onClose }: { o: Occurrence | null; onClose: () => void }) {
  const x = o?.exception
  const cancelled = x?.action === 'CANCELLED'
  return (
    <Modal open={!!x} onClose={onClose} title={<span className="row" style={{ gap: 10 }}>{cancelled ? 'Buổi học đã hủy' : 'Buổi học đã dời'}<Chip tone={cancelled ? 'gray' : 'violet'}>{cancelled ? 'Đã hủy' : 'Đã dời'}</Chip></span>}
      footer={<Button variant="secondary" onClick={onClose}>Đóng</Button>}>
      {x && (
        <div className="stack">
          <div className="confirm-summary"><Kv items={[
            ['Buổi gốc', dateLong(x.sessionDate)],
            ...(!cancelled && x.rescheduledStartsAt ? [['Chuyển sang', `${dateLong(x.rescheduledStartsAt)} · ${time(x.rescheduledStartsAt)}${x.rescheduledEndsAt ? `–${time(x.rescheduledEndsAt)}` : ''}`] as [string, string]] : []),
            ...(!cancelled && x.newRoom ? [['Phòng', x.newRoom.name] as [string, string]] : []),
            ...(x.changedAt ? [['Thực hiện lúc', dateTime(x.changedAt)] as [string, string]] : []),
          ]} /></div>
          {x.reason && <p className="assess-comment"><b className="text-primary-strong">Lý do:</b> {x.reason}</p>}
        </div>
      )}
    </Modal>
  )
}
