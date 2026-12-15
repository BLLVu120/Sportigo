import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, Eye, Check, CheckCircle2, Info, BadgeCheck, Banknote, Headphones, CalendarCheck, ClipboardCheck, Dumbbell, Star, Timer, Clock, CreditCard, Download, HandCoins, IdCard, LogIn, LogOut, Search, UserPlus, Users, XCircle } from 'lucide-react'
import { Alert, Avatar, Button, Card, Chip, DataTable, Empty, Input, Kv, Modal, PageHeader, Pagination, QueryState, SearchInput, Select, Stat, StatusChip, Tabs, Textarea } from '@/components/ui'
import { Link } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { useAction, useApi, useDebounced } from '@/lib/hooks'
import { ApiError, api, asList, download, errorMessage } from '@/lib/api'
import { useToast } from '@/components/Toast'
import { addDays, addMonths, compactMoney, date, dateLong, dateTime, isoDay, isoMonth, money, monthLabel, number, time, toNumber } from '@/lib/format'
import { isEmail, isPhone, useForm } from '@/lib/form'
import { GENDER, ITEM_TYPE } from '@/lib/labels'
import { MemberProfileModal } from '../coach/CoachPages'
import { SHIFT_WEEK_STATE, WeekGrid, WeekToolbar, weekDays, weekStart, type WeekItem } from '@/components/WeekGrid'
import type { LandingClass, MembershipPlan } from '../public/landing-types'

/* ============================== Payroll (Coach + Receptionist) ============================== */
// note: khớp PayrollEntry (Prisma) + period { month, approvedAt } của BE GET /payroll/me/payslips; Decimal trả về dạng chuỗi
type Payslip = { id: number; periodId: number; staffId: number; role: string; staffName: string; staffCode: string | null; baseSalary: string; scheduledUnits: number; absentUnits: number; absenceDeduction: string; makeupCredit: string; allowanceTotal: string; deductionTotal: string; netAmount: string; lineItems: unknown; workEvidence: unknown; reviewIssues: unknown; period: { month: string; approvedAt: string | null } }

type PerfGroup = { title: string; hint: string; icon: ReactNode; tone: 'blue' | 'lime' | 'sky' | 'orange'; hero: { label: string; value: ReactNode; sub?: ReactNode }; items: [string, ReactNode, ReactNode][] }
const pctOf = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)
// note: gom chỉ số BE thành 2 nhóm công việc; con số phái sinh (tỷ lệ, trung bình) tính ở FE từ chính các field BE
function perfGroups(p: Record<string, unknown>, coach: boolean): PerfGroup[] {
  const n = (k: string) => (p[k] == null ? 0 : toNumber(p[k]))
  const show = (k: string) => (p[k] == null ? '—' : number(p[k]))
  if (coach) {
    const held = n('groupSessionsHeld')
    const rate = p.attendanceRate == null ? null : Math.round(toNumber(p.attendanceRate) * 100)
    return [
      { title: 'Lớp nhóm', hint: 'Buổi dạy và điểm danh trong tháng', icon: <CalendarCheck />, tone: 'blue',
        hero: { label: 'Tỷ lệ chuyên cần', value: rate == null ? '—' : `${rate}%`, sub: 'Lượt có mặt trên tổng lượt điểm danh' },
        items: [['Buổi đã dạy', show('groupSessionsHeld'), <CalendarCheck key="i" />], ['Đã điểm danh', <>{show('groupSessionsMarked')}<small>/{number(held)}</small></>, <ClipboardCheck key="i" />]] },
      { title: 'Huấn luyện cá nhân', hint: 'Khóa 1–1 và theo dõi học viên', icon: <Dumbbell />, tone: 'lime',
        hero: { label: 'Học viên đang theo', value: show('activeTrainees'), sub: 'Hội viên đang học lớp nhóm hoặc 1–1 với bạn' },
        items: [['Buổi 1–1', show('privateSessions'), <Dumbbell key="i" />], ['Đánh giá tiến bộ', show('assessments'), <Star key="i" />]] },
    ]
  }
  const done = n('supportResolved'), doing = n('supportInProgress'), cash = n('cashCollected'), times = n('cashPayments')
  return [
    { title: 'Hỗ trợ hội viên', hint: 'Yêu cầu bạn phụ trách trong tháng', icon: <Headphones />, tone: 'blue',
      hero: { label: 'Tỷ lệ hoàn tất', value: `${pctOf(done, done + doing)}%`, sub: <>{number(done)}/{number(done + doing)} yêu cầu đã xử lý xong</> },
      items: [['Đã xử lý', <>{show('supportResolved')}<small>/{number(done + doing)}</small></>, <BadgeCheck key="i" />], ['Thời gian TB', p.avgResolutionHours == null ? '—' : <>{toNumber(p.avgResolutionHours).toLocaleString('vi-VN')}<small> giờ</small></>, <Timer key="i" />]] },
    { title: 'Quầy lễ tân', hint: 'Thu tiền mặt và tạo hội viên', icon: <HandCoins />, tone: 'lime',
      hero: { label: 'Tiền mặt đã thu', value: money(cash), sub: <>{number(times)} lượt thu tiền mặt</> },
      items: [['Lượt thu', show('cashPayments'), <Banknote key="i" />], ['Hội viên đã tạo', show('membersCreated'), <UserPlus key="i" />]] },
  ]
}
function PerfCard({ title, hint, icon, tone, hero, items }: PerfGroup) {
  return (
    <section className={`card perf-card is-${tone}`}>
      <header className="perf-head"><span className="perf-icon">{icon}</span><div><h3 className="card-title">{title}</h3><span className="xs muted">{hint}</span></div></header>
      <div className="perf-hero">
        <div className="perf-hero-top"><div className="perf-hero-copy"><span className="perf-hero-label">{hero.label}</span>{hero.sub && <span className="xs muted">{hero.sub}</span>}</div><b className="perf-hero-value perf-num">{hero.value}</b></div>
      </div>
      <dl className="perf-metrics">{items.map(([label, value]) => <div key={label} className="perf-metric"><dt>{label}</dt><dd className="perf-num">{value}</dd></div>)}</dl>
    </section>
  )
}

export function MyPayroll() {
  const toast = useToast()
  const payslips = useApi<Payslip[]>('/payroll/me/payslips')
  const thisMonth = isoMonth()
  const [month, setMonth] = useState(thisMonth)
  // note: tháng hiện tại tính tới hôm nay; tháng cũ lấy trọn từ ngày 1 tới ngày cuối tháng
  const range = month === thisMonth ? { from: `${month}-01`, to: isoDay() } : { from: `${month}-01`, to: isoDay(new Date(Date.parse(`${addMonths(month, 1)}-01T00:00:00Z`) - 86_400_000)) }
  const perf = useApi<{ from: string; to: string; performance: Record<string, unknown> | null }>('/payroll/me/performance', range)
  const months = [...new Set([thisMonth, ...(payslips.data ?? []).map((r) => r.period.month)])].sort().reverse()
  const rows = (payslips.data ?? []).filter((r) => r.period.month === month)
  const [open, setOpen] = useState<Payslip | null>(null)
  const [tab, setTab] = useState<'pay' | 'perf'>('pay')
  const pdf = async (month: string) => { try { await download(`/payroll/me/payslips/${month}/pdf`, undefined, `payslip-${month}.pdf`) } catch (e) { toast.error(errorMessage(e)) } }
  const p = perf.data?.performance
  const { user } = useAuth()
  // note: khớp field của BE /payroll/me/performance (staff-performance.service.ts)
  const groups = p ? perfGroups(p, user?.role === 'COACH') : []
  return (
    <>
      <PageHeader title="Lương & hiệu suất" subtitle="Phiếu lương đã được quản lý duyệt và chỉ số làm việc theo từng tháng." />
      <section className="card filter-card" style={{ marginBottom: 24 }} aria-labelledby="pay-filter-title">
        <div className="filter-card-copy">
          <h2 id="pay-filter-title" className="card-title">Lọc theo tháng</h2>
          <p className="muted small">Chọn tháng để xem phiếu lương và chỉ số làm việc của tháng đó.</p>
        </div>
        <select className="select filter-card-select" aria-label="Lọc theo tháng" value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => <option key={m} value={m}>{monthLabel(m)}{m === thisMonth ? ' (tháng này)' : ''}</option>)}
        </select>
      </section>
      <div style={{ marginBottom: 24 }}>
        <Tabs value={tab} onChange={(v) => setTab(v as typeof tab)} items={[{ value: 'pay', label: 'Lương', count: rows.length }, { value: 'perf', label: 'Hiệu suất' }]} />
      </div>
      <div className="stack" style={{ ['--gap' as string]: '28px' }}>
      {tab === 'perf' && <QueryState query={perf} isEmpty={(d) => !d.performance} empty={<Card><Empty icon={<BadgeCheck />} title="Chưa có số liệu hiệu suất" /></Card>}>
        {() => <div className="perf-grid">{groups.map((g) => <PerfCard key={g.title} {...g} />)}</div>}
      </QueryState>}
      {tab === 'pay' && <section className="home-col" style={{ alignSelf: 'stretch' }}>
      <Card pad={false}>
        <QueryState query={payslips} isEmpty={() => !rows.length} empty={<Empty icon={<Banknote />} title={month === thisMonth ? 'Tháng này chưa có phiếu lương' : `${monthLabel(month)} chưa có phiếu lương`}>Phiếu lương xuất hiện sau khi quản lý duyệt bảng lương tháng.</Empty>}>
          {() => <DataTable rows={rows} rowKey={(r) => r.id} onRowClick={setOpen} columns={[
            { key: 'm', header: 'Tháng', render: (r) => <b>{monthLabel(r.period.month)}</b> },
            { key: 'b', header: 'Lương cơ bản', render: (r) => money(r.baseSalary) },
            { key: 'a', header: 'Phụ cấp', render: (r) => <span className="text-lime">+{money(r.allowanceTotal)}</span> },
            { key: 'd', header: 'Khấu trừ', render: (r) => <span className="text-red">−{money(toNumber(r.deductionTotal) + toNumber(r.absenceDeduction))}</span> },
            { key: 'n', header: 'Thực nhận', render: (r) => <b>{money(r.netAmount)}</b> },
            { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); void pdf(r.period.month) }} aria-label="Tải phiếu lương PDF"><Download />Phiếu lương</Button> },
          ]} />}
        </QueryState>
      </Card>
      </section>}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `Phiếu lương ${monthLabel(open.period.month)}` : ''} footer={open && <Button onClick={() => pdf(open.period.month)}><Download />Tải PDF</Button>}>
        {open && <div className="confirm-summary"><Kv items={[['Nhân sự', open.staffName], ['Mã', open.staffCode], [open.role === 'COACH' ? 'Buổi dạy' : 'Ca làm', `${open.scheduledUnits - open.absentUnits}/${open.scheduledUnits}${open.absentUnits ? ` (vắng ${open.absentUnits})` : ''}`], ['Lương cơ bản', money(open.baseSalary)], ['Trừ vắng', `−${money(open.absenceDeduction)}`], ['Bù ca', `+${money(open.makeupCredit)}`], ['Phụ cấp', `+${money(open.allowanceTotal)}`], ['Khấu trừ khác', `−${money(open.deductionTotal)}`], [<b key="n">Thực nhận</b>, <b key="v" style={{ fontSize: '1.2rem', color: 'var(--primary-deep)' }}>{money(open.netAmount)}</b>]]} /></div>}
      </Modal>
    </>
  )
}

/* ============================== Check-in ============================== */
type CheckInResult = { id: number; checkedInAt: string; alreadyCheckedIn: boolean; daysRemaining: number; member: { id: number; displayName: string; memberCode: string; avatarUrl?: string | null }; subscription?: { plan?: { name: string }; endDate?: string } }

export function ReceptionCheckIn() {
  const [code, setCode] = useState('')
  const [result, setResult] = useState<CheckInResult | null>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [period, setPeriod] = useState('')
  const debouncedQ = useDebounced(q)
  const inputRef = useRef<HTMLInputElement>(null)
  const history = useApi<{ items: (CheckInResult & { method: string; checkedInBy: string })[]; total: number }>('/check-ins', { page, limit: 15, q: debouncedQ.trim() || undefined, period: period || undefined })
  const todayQuery = useApi<{ total: number }>('/check-ins', { page: 1, limit: 1, period: 'today' })
  const action = useAction((memberCode: string) => api.post<CheckInResult>('/check-ins', { memberCode, method: 'MANUAL' }), {
    silentError: true, invalidate: ['/check-ins'],
    onSuccess: (r) => { setResult(r); setError(null); setCode(''); inputRef.current?.focus() },
  })
  // note: mở dialog thì đặt con trỏ vào ô mã; đóng thì xóa kết quả cũ để lần sau bắt đầu sạch
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 50); else { setCode(''); setResult(null); setError(null) } }, [open])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (code.trim().length < 3) { setError(new ApiError(400, 'Mã hội viên gồm ít nhất 3 ký tự')); return }
    setResult(null)
    action.mutate(code.trim().toUpperCase(), { onError: (err) => setError(err instanceof ApiError ? err : new ApiError(0, errorMessage(err))) })
  }
  return (
    <>
      <PageHeader title="Check-in" subtitle="Ghi nhận lượt vào phòng tập bằng mã hội viên và tra cứu lịch sử check-in." actions={<Button onClick={() => setOpen(true)}><BadgeCheck />Check-in</Button>} />
      <div className="stack" style={{ ['--gap' as string]: '24px' }}>
      <div className="grid grid-2 stats-h">
        <Stat icon={<LogIn />} label="Lượt check-in hôm nay" value={todayQuery.data?.total ?? '—'} />
        <Stat icon={<IdCard />} tone="lime" label="Tổng lượt ghi nhận" value={history.data?.total ?? '—'} />
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Check-in hội viên" description="Nhập mã hội viên để ghi nhận lượt vào phòng tập." footer={<Button variant="secondary" onClick={() => setOpen(false)}>Đóng</Button>}>
        <div className="stack" style={{ ['--gap' as string]: '16px' }}>
          <form className="stack checkin-form" style={{ ['--gap' as string]: '8px' }} onSubmit={submit} noValidate>
            <label className="field-label" htmlFor="checkin-code">Mã hội viên</label>
            <div className="checkin-row">
            <div className="checkin-input">
              <span className="checkin-input-icon" aria-hidden="true"><IdCard /></span>
              <input ref={inputRef} className="input" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(null) }} id="checkin-code" placeholder="VD: MB000123" aria-invalid={error ? true : undefined} autoComplete="off" />
            </div>
              <Button type="submit" loading={action.isPending}><BadgeCheck />Check-in</Button>
            </div>
            <span className="xs muted checkin-hint">Nhấn <kbd>Enter</kbd> để check-in nhanh.</span>
          </form>
          {error && (
            <div className="ci-card is-error" role="alert">
              <div className="ci-status"><XCircle /><b>Không thể check-in</b></div>
              <div className="ci-body"><div className="ci-msg"><p className="ci-err">{error.message}</p>{error.code === 'NO_ACTIVE_MEMBERSHIP' || /gói/i.test(error.message) ? <p className="xs muted">Hướng dẫn hội viên mua gói tại mục <b>Hội viên</b>.</p> : null}</div></div>
            </div>
          )}
          {result && (
            <div className={`ci-card ${result.alreadyCheckedIn ? 'is-warn' : 'is-ok'}`} role="status">
              {/* note: hiển thị như thẻ hội viên bên trang Gói hội viên của member */}
              <div className="ci-body">
                <div className="member-card ci-member-card">
                  <div className="row-between"><span className="member-card-brand">SPORTIGO</span><IdCard /></div>
                  <dl className="member-card-rows">
                    <div><dt>Mã hội viên</dt><dd className="member-code">{result.member.memberCode}</dd></div>
                    <div><dt>Chủ thẻ</dt><dd>{result.member.displayName}</dd></div>
                    <div><dt>Gói</dt><dd>{result.subscription?.plan?.name ?? '—'}</dd></div>
                    <div><dt>{result.alreadyCheckedIn ? 'Đã check-in gần đây lúc' : 'Check-in lúc'}</dt><dd>{time(result.checkedInAt)}</dd></div>
                    <div><dt>Hiệu lực đến</dt><dd>{result.subscription?.endDate ? date(result.subscription.endDate) : '—'}<span className="ci-left">còn {result.daysRemaining} ngày</span></dd></div>
                  </dl>
                </div>
              </div>
            </div>
          )}
        </div>
      </Modal>
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Tên hoặc mã hội viên…" />
          <select className="select" value={period} onChange={(e) => { setPeriod(e.target.value); setPage(1) }} aria-label="Lọc thời gian"><option value="">Mọi thời gian</option><option value="today">Hôm nay</option><option value="7d">7 ngày qua</option><option value="30d">30 ngày qua</option></select>
        </div>
        <QueryState query={history} isEmpty={(d) => !d.items.length} empty={<Empty icon={<IdCard />} title={q || period ? 'Không có lượt check-in phù hợp' : 'Chưa có lượt check-in'} />}>
          {(d) => <>
            <DataTable rows={d.items} rowKey={(r) => r.id} columns={[
              { key: 'm', header: 'Hội viên', render: (r) => <span className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={r.member.displayName} size="sm" /><span><b>{r.member.displayName}</b><br /><span className="xs muted">{r.member.memberCode}</span></span></span> },
              { key: 't', header: 'Thời gian', render: (r) => dateTime(r.checkedInAt) },
              { key: 'b', header: 'Lễ tân', render: (r) => r.checkedInBy },
            ]} />
            <Pagination page={page} pageSize={15} total={d.total} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
      </div>
    </>
  )
}

/* ============================== Dashboard (front desk) ============================== */
// note: lễ tân không có quyền /reports/dashboard — gom số liệu từ các API lễ tân đã dùng (check-in, hỗ trợ, hội viên, ca làm)
export function ReceptionDashboard() {
  const { user } = useAuth()
  const checkins = useApi<{ items: (CheckInResult & { checkedInBy: string })[]; total: number }>('/check-ins', { page: 1, limit: 50 })
  const support = useApi<{ items: unknown[]; total: number }>('/support-requests', { status: 'OPEN', page: 1, pageSize: 1 })
  const members = useApi<{ items: unknown[]; total: number }>('/users', { role: 'MEMBER', status: 'ACTIVE', page: 1, pageSize: 1 })
  const shifts = useApi<{ items: Shift[] } | Shift[]>('/staff-shifts/me', { from: isoDay(), to: isoDay() })
  const todayList = (checkins.data?.items ?? []).filter((r) => isoDay(new Date(r.checkedInAt)) === isoDay())
  const shiftList = asList<Shift>(shifts.data)
  const current = shiftList.find((s) => s.canClockIn || s.canClockOut) ?? shiftList[0]
  const todo = [
    { n: support.data?.total ?? 0, label: 'Yêu cầu hỗ trợ mới', to: '/staff/support', icon: <Headphones /> },
    { n: shiftList.filter((s) => s.canClockIn).length, label: 'Ca làm chưa vào ca', to: '/staff/shifts', icon: <Timer /> },
    { n: shiftList.filter((s) => s.canClockOut).length, label: 'Ca làm chưa kết thúc', to: '/staff/shifts', icon: <LogOut /> },
  ]
  return (
    <>
      <div className="stack" style={{ ['--gap' as string]: '24px' }}>
        <section className="welcome">
          <div className="welcome-copy">
            <h1>Chào mừng quay lại, {user?.displayName.split(' ').slice(-1)[0]}!</h1>
            {current ? <p>Ca làm hôm nay: <b>{time(current.startsAt)}–{time(current.endsAt)}</b> — {SHIFT_STATE[current.attendance]?.[0]?.toLowerCase() ?? current.attendance}. Hôm nay đã có <b>{todayList.length}</b> lượt check-in.</p> : <p>Hôm nay bạn không có ca làm. Đã có <b>{todayList.length}</b> lượt check-in tại quầy.</p>}
          </div>
          <div className="row welcome-actions">
            <Link to="/staff/check-in" className="btn btn-light"><BadgeCheck />Check-in <ArrowRight /></Link>
            <Link to="/staff/members" className="btn btn-outline-light">Hội viên</Link>
            <Link to="/staff/cashier" className="btn btn-outline-light">Thu ngân</Link>
          </div>
        </section>
        <div className="grid grid-2 stats-h">
          <Stat icon={<LogIn />} label="Lượt check-in hôm nay" value={number(todayList.length)} />
          <Stat icon={<Users />} tone="lime" label="Hội viên hoạt động" value={members.data ? number(members.data.total) : '—'} />
          <Stat icon={<Headphones />} tone="sky" label="Hỗ trợ chờ xử lý" value={support.data ? number(support.data.total) : '—'} />
          <Stat icon={<Timer />} tone="orange" label="Ca làm hôm nay" value={current ? `${time(current.startsAt)}–${time(current.endsAt)}` : '—'} />
        </div>
        <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' }}>
          <section className="home-col">
            <div className="home-col-head"><h2 className="card-title">Check-in gần đây</h2>{todayList.length > 0 && <Chip tone="blue">{todayList.length} lượt hôm nay</Chip>}</div>
            <Card pad={false} className="agenda-card occ-card">
              <QueryState query={checkins} isEmpty={(d) => !d.items.length} empty={<div className="card-body"><Empty icon={<IdCard />} title="Chưa có lượt check-in" /></div>}>
                {(d) => (
                  <ol className="occ-list">
                    {d.items.slice(0, 6).map((r) => (
                      <li key={r.id}>
                        <Avatar name={r.member.displayName} size="sm" />
                        <span className="occ-info grow"><b>{r.member.displayName}</b><span className="muted xs">{r.member.memberCode}</span></span>
                        <span className="occ-info" style={{ textAlign: 'right' }}><b>{time(r.checkedInAt)}</b><span className="muted xs">{date(r.checkedInAt)}</span></span>
                      </li>
                    ))}
                  </ol>
                )}
              </QueryState>
              <div className="card-link-foot"><Link to="/staff/check-in" className="link small"><IdCard size={15} />Toàn bộ lịch sử check-in<ArrowRight size={14} /></Link></div>
            </Card>
          </section>
          <section className="home-col">
            <div className="home-col-head"><h2 className="card-title">Việc cần xử lý</h2></div>
            <Card pad={false} className="agenda-card">
            <ul className="todo-list is-joined">
              {todo.map((t) => (
                <li key={t.label}><Link to={t.to} className={`todo ${t.n ? '' : 'is-clear'}`}><span className="todo-icon">{t.icon}</span><span className="grow todo-label">{t.label}<b className="todo-count">{t.n}</b></span><ArrowRight className="todo-arrow" /></Link></li>
              ))}
            </ul>
            </Card>
          </section>
        </div>
      </div>
    </>
  )
}

/* ============================== Members (front desk) ============================== */
type UserRow = { id: number; displayName: string; email: string; phone: string | null; role: string; status: string; code: string | null; emailVerified: boolean; createdAt: string }

function useUserSearch(role?: string) {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const debounced = useDebounced(q)
  const query = useApi<{ items: UserRow[]; total: number }>('/users', { q: debounced || undefined, role, status: status || undefined, page, pageSize: 20 })
  return { q, setQ: (v: string) => { setQ(v); setPage(1) }, status, setStatus: (v: string) => { setStatus(v); setPage(1) }, page, setPage, query }
}

export function ReceptionMembers() {
  const { q, setQ, status, setStatus, page, setPage, query } = useUserSearch('MEMBER')
  const [creating, setCreating] = useState(false)
  const [profile, setProfile] = useState<number | null>(null)
  const [selling, setSelling] = useState<UserRow | null>(null)
  return (
    <>
      <PageHeader title="Hội viên" subtitle="Tạo tài khoản tại quầy, tra cứu hồ sơ và bán gói hội viên." actions={<Button onClick={() => setCreating(true)}><UserPlus />Tạo hội viên</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Tên, email, SĐT hoặc mã hội viên…" />
          {/* note: khớp enum UserStatus của BE (ACTIVE | LOCKED | INACTIVE) */}
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái"><option value="">Mọi trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="LOCKED">Đã khóa</option><option value="INACTIVE">Ngưng hoạt động</option></select>
        </div>
        <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<Empty icon={<Users />} title="Không tìm thấy hội viên" />}>
          {(d) => <>
            <DataTable rows={d.items} rowKey={(r) => r.id} onRowClick={(r) => setProfile(r.id)} columns={[
              { key: 'n', header: 'Hội viên', render: (r) => <span className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={r.displayName} size="sm" /><span><b>{r.displayName}</b><br /><span className="xs muted">{r.code}</span></span></span> },
              { key: 'c', header: 'Liên hệ', render: (r) => <span className="small">{r.email}<br /><span className="muted">{r.phone}</span></span> },
              { key: 's', header: 'Trạng thái', render: (r) => <span className="row" style={{ ['--gap' as string]: '4px' }}><StatusChip status={r.status} />{!r.emailVerified && <Chip tone="orange">Chưa xác minh</Chip>}</span> },
              { key: 'j', header: 'Tham gia', render: (r) => <span className="small muted">{date(r.createdAt)}</span> },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setSelling(r) }}><IdCard />Bán gói</Button> },
            ]} />
            <Pagination page={page} pageSize={20} total={d.total} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
      {creating && <CreateMemberModal onClose={() => setCreating(false)} />}
      {profile && <MemberProfileModal id={profile} reception onClose={() => setProfile(null)} />}
      {selling && <SellMembershipModal member={selling} onClose={() => setSelling(null)} />}
    </>
  )
}

function CreateMemberModal({ onClose }: { onClose: () => void }) {
  const form = useForm({ displayName: '', email: '', phone: '', dateOfBirth: '', gender: '', emergencyContact: '' }, (v) => ({
    displayName: v.displayName.trim().length < 2 ? 'Họ tên cần ít nhất 2 ký tự' : undefined,
    email: !isEmail(v.email) ? 'Email không hợp lệ' : undefined,
    phone: !isPhone(v.phone) ? 'Số điện thoại không hợp lệ' : undefined,
  }))
  const action = useAction(() => {
    const v = form.values
    return api.post('/members', { displayName: v.displayName.trim(), email: v.email.trim(), phone: v.phone.trim(), ...(v.dateOfBirth ? { dateOfBirth: v.dateOfBirth } : {}), ...(v.gender ? { gender: v.gender } : {}), ...(v.emergencyContact.trim() ? { emergencyContact: v.emergencyContact.trim() } : {}) })
  }, { success: 'Đã tạo hội viên. Email kích hoạt đã được gửi để hội viên tự đặt mật khẩu.', invalidate: ['/users'], silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title="Tạo hội viên tại quầy" description="Hội viên nhận email xác minh và tự đặt mật khẩu."
      footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={action.isPending} onClick={() => { if (form.check()) action.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Tạo tài khoản</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <Input label="Họ và tên" required {...form.bind('displayName')} />
        <div className="form-grid">
          <Input label="Email" type="email" required {...form.bind('email')} />
          <Input label="Số điện thoại" required {...form.bind('phone')} />
          <Input label="Ngày sinh" type="date" {...form.bind('dateOfBirth')} />
          <Select label="Giới tính" placeholder="Chưa chọn" options={Object.entries(GENDER).map(([value, label]) => ({ value, label }))} {...form.bind('gender')} />
        </div>
        <Input label="Liên hệ khẩn cấp" {...form.bind('emergencyContact')} />
      </div>
    </Modal>
  )
}

function SellMembershipModal({ member, onClose }: { member: UserRow; onClose: () => void }) {
  const plans = useApi<MembershipPlan[]>('/memberships/plans')
  const [planId, setPlanId] = useState<number | null>(null)
  const chosen = plans.data?.find((p) => p.id === planId)
  const [order, setOrder] = useState<{ orderId: number; orderNumber: string; amount: string } | null>(null)
  const create = useAction(() => api.post<{ orderId: number; orderNumber: string; amount: string }>(`/members/${member.id}/memberships`, { planId }), { silentError: true, onSuccess: setOrder, invalidate: ['/orders'] })
  const pay = useAction(() => api.post(`/orders/${order!.orderId}/payments/cash`, { amount: toNumber(order!.amount) }), { success: 'Đã thu tiền mặt. Gói hội viên đã kích hoạt.', invalidate: ['/check-ins', '/orders'], onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title="Bán gói hội viên" description={`${member.displayName} · ${member.code ?? ''}`}
      footer={order ? <><Button variant="secondary" onClick={onClose}>Hội viên tự thanh toán</Button><Button loading={pay.isPending} onClick={() => pay.mutate()}><HandCoins />Thu tiền</Button></>
        : <><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={create.isPending} disabled={!planId} onClick={() => create.mutate()}>{chosen ? <>Tạo đơn · {money(chosen.price)}</> : 'Tạo đơn'}</Button></>}>
      {create.error && <Alert tone="error">{errorMessage(create.error)}</Alert>}
      {order ? <Alert tone="success">Đã tạo đơn <b>{order.orderNumber}</b> – {money(order.amount)}. Thu tiền ngay hoặc hội viên tự thanh toán online trong 24 giờ.</Alert> : (
        <QueryState query={plans} isEmpty={(d) => !d.length}>
          {(list) => <div className="plan-picks" role="radiogroup" aria-label="Chọn gói">{list.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={planId === p.id} className="plan-pick" onClick={() => setPlanId(p.id)}>
              <span className="plan-pick-check" aria-hidden="true"><Check /></span>
              <span className="plan-pick-copy"><b className="plan-pick-name">{p.name}</b><span className="xs muted">≈ {compactMoney(toNumber(p.price) / Math.max(1, p.durationMonths))}/tháng</span></span>
              <b className="plan-pick-price">{money(p.price)}</b>
            </button>
          ))}</div>}
        </QueryState>
      )}
    </Modal>
  )
}

/* ============================== Register on behalf ============================== */
export function ReceptionRegister() {
  const classes = useApi<{ data: LandingClass[] }>('/bookings/classes', { limit: 100 })
  const { q, setQ, query } = useUserSearch('MEMBER')
  const [member, setMember] = useState<UserRow | null>(null)
  const [classId, setClassId] = useState<number | null>(null)
  const [picker, setPicker] = useState<'member' | 'class' | null>(null)
  const [done, setDone] = useState<{ orderId?: number; orderNumber?: string; amount?: string; status?: string } | null>(null)
  const register = useAction(() => api.post<{ orderId?: number; orderNumber?: string; amount?: string; status?: string }>(`/group-classes/${classId}/register-on-behalf`, { memberId: member!.id }), { success: 'Đã đăng ký lớp cho hội viên', invalidate: ['/bookings'], onSuccess: setDone })
  const pay = useAction(() => api.post(`/orders/${done!.orderId}/payments/cash`, { amount: toNumber(done!.amount) }), { success: 'Đã thu tiền. Chỗ học đã được xác nhận.', onSuccess: () => finish() })
  // Xong một lượt (thu tiền hoặc để sau): về trạng thái mặc định để đăng ký lượt mới
  const finish = () => { setDone(null); setMember(null); setClassId(null); setQ('') }
  const list = classes.data?.data ?? []
  const chosen = list.find((c) => c.id === classId)
  return (
    <>
      <PageHeader title="Đăng ký lớp hộ hội viên" subtitle="Chọn hội viên và lớp đang mở, sau đó thu tiền tại quầy." />
      <div className="booking-layout">
        <div className="stack" style={{ ['--gap' as string]: '20px' }}>
          <section className="card reg-step-card stack">
            <header className="reg-step"><span className={`reg-step-num${member ? ' is-done' : ''}`}>{member ? <Check /> : 1}</span><div><h2 className="card-title">Hội viên</h2><span className="xs muted">Người được đăng ký vào lớp</span></div><Button size="sm" variant="secondary" onClick={() => setPicker('member')}>{member ? 'Đổi' : <><Search />Chọn hội viên</>}</Button></header>
            {member ? (
              <div className="reg-member is-selected"><Avatar name={member.displayName} /><span className="reg-member-copy"><b>{member.displayName}</b><span className="xs muted">{member.code} · {member.phone}</span></span></div>
            ) : null}
          </section>
          <section className="card reg-step-card stack">
            <header className="reg-step"><span className={`reg-step-num${chosen ? ' is-done' : ''}`}>{chosen ? <Check /> : 2}</span><div><h2 className="card-title">Lớp nhóm</h2><span className="xs muted">Lớp đang mở đăng ký · {list.length} lớp</span></div><Button size="sm" variant="secondary" onClick={() => setPicker('class')}>{chosen ? 'Đổi' : <><Search />Chọn lớp</>}</Button></header>
            {chosen ? (
              <div className="reg-member is-selected">
                <span className="reg-member-copy"><span className="reg-class-title"><b>{chosen.name}</b><Chip tone="gray">Còn {chosen.capacity - (chosen._count?.registrations ?? 0)}/{chosen.capacity} chỗ</Chip></span><span className="xs muted">{[chosen.sport?.name, chosen.coach?.user.displayName, `khai giảng ${date(chosen.startDate)}`].filter(Boolean).join(' · ')}</span></span>
                <b className="plan-pick-price">{money(chosen.tuitionFee)}</b>
              </div>
            ) : null}
          </section>
        </div>
        <aside className="booking-box">
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            <div className="card booking-fee"><span className="muted small">Học phí</span><b className="booking-price">{chosen ? money(chosen.tuitionFee) : '—'}</b></div>
            <div className="card card-body stack">
              <div className="stack" style={{ ['--gap' as string]: '10px' }}>
                <div className="row-between small"><span className="muted">Hội viên</span><b>{member?.displayName ?? '—'}</b></div>
                <div className="row-between small"><span className="muted">Lớp</span><b>{chosen?.name ?? '—'}</b></div>
                <div className="row-between small"><span className="muted">Khai giảng</span><b>{chosen ? date(chosen.startDate) : '—'}</b></div>
                <div className="row-between small"><span className="muted">Số buổi</span><b className="tabular">{chosen?.totalSessions ?? '—'}</b></div>
              </div>
              <Button block disabled={!member || !chosen} loading={register.isPending} onClick={() => register.mutate()}><UserPlus />Đăng ký</Button>
              <p className="booking-note"><Info size={16} aria-hidden="true" /><span>Sau khi đăng ký, thu tiền mặt tại quầy hoặc hội viên tự thanh toán online.</span></p>
            </div>
          </div>
        </aside>
      </div>
      <Modal open={picker === 'member'} onClose={() => setPicker(null)} title="Chọn hội viên" description="Tìm theo tên, email, SĐT hoặc mã hội viên.">
        <div className="stack">
          <SearchInput value={q} onChange={setQ} placeholder="Tìm hội viên…" />
          <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<p className="muted small">Không tìm thấy hội viên</p>}>
            {(d) => <ul className="reg-members">{d.items.slice(0, 20).map((u) => <li key={u.id}><button type="button" className={`reg-member${member?.id === u.id ? ' is-selected' : ''}`} onClick={() => { setMember(u); setPicker(null) }}><Avatar name={u.displayName} /><span className="reg-member-copy"><b>{u.displayName}</b><span className="xs muted">{u.code} · {u.phone}</span></span><ArrowRight className="reg-member-go" /></button></li>)}</ul>}
          </QueryState>
        </div>
      </Modal>
      <Modal open={picker === 'class'} onClose={() => setPicker(null)} size="lg" title="Chọn lớp nhóm" description="Lớp đang mở đăng ký. Lớp đã đủ người không chọn được.">
        <QueryState query={classes} isEmpty={() => !list.length} empty={<Empty title="Không có lớp mở đăng ký" />}>
          {() => <div className="plan-picks" role="radiogroup" aria-label="Chọn lớp">{list.map((c) => {
            const taken = c._count?.registrations ?? 0
            const full = taken >= c.capacity
            return (
              <button key={c.id} type="button" role="radio" aria-checked={classId === c.id} disabled={full} className="plan-pick" onClick={() => { setClassId(c.id); setPicker(null) }}>
                <span className="plan-pick-check" aria-hidden="true"><Check /></span>
                <span className="plan-pick-copy"><span className="reg-class-title"><b className="plan-pick-name">{c.name}</b>{full ? <Chip tone="red">Hết chỗ</Chip> : <Chip tone="gray">Còn {c.capacity - taken}/{c.capacity} chỗ</Chip>}</span><span className="xs muted">{[c.sport?.name, c.coach?.user.displayName, `khai giảng ${date(c.startDate)}`].filter(Boolean).join(' · ')}</span></span>
                <b className="plan-pick-price">{money(c.tuitionFee)}</b>
              </button>
            )
          })}</div>}
        </QueryState>
      </Modal>
      <Modal open={!!done} onClose={() => finish()} title="Đăng ký thành công" footer={done?.orderId && done.status !== 'CONFIRMED' ? <><Button variant="secondary" onClick={() => finish()}>Để sau</Button><Button loading={pay.isPending} onClick={() => pay.mutate()}><HandCoins />Thu tiền</Button></> : <Button onClick={() => finish()}>Xong</Button>}>
        <Alert tone="success" icon={<CheckCircle2 />}>{done?.orderNumber ? <>Đơn <b>{done.orderNumber}</b> – <b>{money(done.amount)}</b> đã được tạo. {done.status !== 'CONFIRMED' && 'Thu tiền ngay hoặc để hội viên tự thanh toán online trong 15 phút.'}</> : 'Đăng ký đã được ghi nhận.'}</Alert>
      </Modal>
    </>
  )
}

/* ============================== Cashier ============================== */
type CashOrder = { id: number; orderNumber: string; memberName: string; memberEmail: string; memberCode: string; itemNames: string[]; itemTypes?: string[]; finalAmount: number; remainingAmount: number; expiresAt: string | null }

export function ReceptionCashier() {
  const [q, setQ] = useState('')
  const [itemType, setItemType] = useState('')
  const debounced = useDebounced(q)
  const term = debounced.trim()
  // note: chưa nhập gì thì liệt kê các đơn chờ thanh toán mới nhất; BE chỉ nhận q từ 2 ký tự
  const query = useApi<CashOrder[]>('/orders/cashier/search', { q: term.length >= 2 ? term : undefined, itemType: itemType || undefined })
  const [confirm, setConfirm] = useState<CashOrder | null>(null)
  const pay = useAction((o: CashOrder) => api.post(`/orders/${o.id}/payments/cash`, { amount: o.remainingAmount }), { success: 'Đã ghi nhận thanh toán tiền mặt', invalidate: ['/orders'], onSuccess: () => setConfirm(null) })
  return (
    <>
      <PageHeader title="Thu ngân" subtitle="Tìm đơn chờ thanh toán theo mã đơn, mã hội viên hoặc tên để thu tiền mặt." />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Mã đơn, mã hội viên hoặc tên hội viên…" />
          <select className="select" value={itemType} onChange={(e) => setItemType(e.target.value)} aria-label="Lọc loại dịch vụ"><option value="">Mọi dịch vụ</option>{['MEMBERSHIP', 'GROUP_CLASS', 'PRIVATE_COURSE'].map((k) => <option key={k} value={k}>{ITEM_TYPE[k]}</option>)}</select>
        </div>
        <div>
          {(
            <QueryState query={query} isEmpty={(d) => !d.length} empty={<Empty icon={<CreditCard />} title={term.length >= 2 || itemType ? 'Không có đơn chờ thanh toán phù hợp' : 'Chưa có đơn chờ thanh toán'}>Hội viên có thể đọc mã đơn trên màn hình thanh toán của họ.</Empty>}>
              {(list) => <DataTable rows={list} rowKey={(r) => r.id} columns={[
                { key: 'o', header: 'Đơn hàng', render: (r) => <div><b>{r.orderNumber}</b><div className="xs muted">{r.itemNames.join(', ')}</div></div> },
                { key: 'm', header: 'Hội viên', render: (r) => <div><b>{r.memberName}</b><div className="xs muted">{r.memberCode}</div></div> },
                { key: 'a', header: 'Còn phải thu', render: (r) => <b className="cash-amount">{money(r.remainingAmount)}</b> },
                { key: 'e', header: 'Hạn thanh toán', render: (r) => <div><b>{time(r.expiresAt)}</b><div className="xs muted">{date(r.expiresAt)}</div></div> },
                { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <Button size="sm" onClick={() => setConfirm(r)}><HandCoins />Thu tiền</Button> },
              ]} />}
            </QueryState>
          )}
        </div>
      </Card>
      <Modal open={!!confirm} onClose={() => setConfirm(null)} title="Xác nhận thu tiền" description="Chỉ xác nhận sau khi đã nhận đủ tiền từ hội viên." footer={<><Button variant="secondary" onClick={() => setConfirm(null)}>Hủy</Button><Button loading={pay.isPending} onClick={() => confirm && pay.mutate(confirm)}><HandCoins />Xác nhận đã thu</Button></>}>
        {confirm && (
          <div className="cash-confirm">
            <div className="cash-hero">
              <span className="cash-hero-copy"><span className="cash-hero-label">Số tiền cần thu</span>{toNumber(confirm.finalAmount) !== toNumber(confirm.remainingAmount) ? <span className="xs muted">Tổng đơn {money(confirm.finalAmount)}</span> : <span className="xs muted">Thanh toán đủ một lần</span>}</span>
              <b className="cash-hero-value">{money(confirm.remainingAmount)}</b>
            </div>
            <div className="confirm-summary"><Kv items={[
              ['Họ tên', confirm.memberName],
              ['Mã hội viên', confirm.memberCode],
              ['Đơn hàng', confirm.orderNumber],
              ['Dịch vụ', confirm.itemNames.join(', ') || '—'],
              ['Hạn thanh toán', confirm.expiresAt ? dateTime(confirm.expiresAt) : '—'],
              ['Hình thức', 'Thu tiền tại quầy'],
            ]} /></div>
          </div>
        )}
      </Modal>
    </>
  )
}

/* ============================== My shifts ============================== */
type Shift = { id: number; startsAt: string; endsAt: string; status: string; note?: string | null; clockInAt?: string | null; clockOutAt?: string | null; attendance: string; canClockIn: boolean; canClockOut: boolean; lateMinutes: number; earlyLeaveMinutes: number; workedMinutes: number | null; pendingAdjustment: Adjustment | null; adjustments?: Adjustment[] }
// note: khớp adjustmentSelect của BE staff-shift.service.ts
type Adjustment = { id: number; clockInAt: string | null; clockOutAt: string | null; oldClockInAt: string | null; oldClockOutAt: string | null; reason: string; status: string; reviewNote: string | null; reviewedAt: string | null; createdAt: string; reviewedBy: { id: number; displayName: string } | null }
const ADJ_STATE: Record<string, [string, 'violet' | 'lime' | 'red' | 'gray']> = { PENDING: ['Chờ quản lý duyệt', 'violet'], APPROVED: ['Đã duyệt', 'lime'], REJECTED: ['Từ chối', 'red'], CANCELLED: ['Đã hủy', 'gray'] }

const SHIFT_STATE: Record<string, [string, 'blue' | 'lime' | 'orange' | 'red' | 'gray' | 'sky']> = {
  UPCOMING: ['Sắp tới', 'blue'], WORKING: ['Đang làm', 'sky'], COMPLETED: ['Hoàn thành', 'lime'], NOT_CLOCKED_IN: ['Chưa vào ca', 'orange'], ABSENT: ['Vắng', 'red'], MISSING_CLOCK_OUT: ['Thiếu giờ ra', 'orange'], CANCELLED: ['Đã hủy', 'gray'],
}

type MyAdjustment = { id: number; status: string; reason: string; clockInAt: string | null; clockOutAt: string | null; oldClockInAt: string | null; oldClockOutAt: string | null; createdAt: string; reviewNote?: string | null; reviewedAt?: string | null; reviewedBy?: { displayName: string } | null; shift: { startsAt: string; endsAt: string } }

export function ReceptionShifts() {
  const [start, setStart] = useState(() => weekStart(new Date()))
  const days = weekDays(start)
  const query = useApi<{ items: Shift[]; summary?: Record<string, number> } | Shift[]>('/staff-shifts/me', { from: isoDay(start), to: isoDay(addDays(start, 6)) })
  const [adjust, setAdjust] = useState<Shift | null>(null)
  const [open, setOpen] = useState<Shift | null>(null)
  const [tab, setTab] = useState<'board' | 'adjust'>('board')
  const myAdj = useApi<{ items: MyAdjustment[] }>('/staff-shifts/adjustments/me')
  const [adjView, setAdjView] = useState<MyAdjustment | null>(null)
  const clockIn = useAction((id: number) => api.post(`/staff-shifts/${id}/clock-in`), { success: 'Đã vào ca', invalidate: ['/staff-shifts'] })
  const clockOut = useAction((id: number) => api.post(`/staff-shifts/${id}/clock-out`), { success: 'Đã kết thúc ca', invalidate: ['/staff-shifts'] })
  const list = asList<Shift>(query.data)
  const current = list.find((s) => s.canClockIn || s.canClockOut)
  return (
    <>
      <PageHeader title="Ca làm & chấm công" subtitle="Vào/ra ca đúng giờ. Quên chấm công? Gửi yêu cầu điều chỉnh để quản lý duyệt." />
      {current && (
        <div className="clock-card">
          <div><span className="small"><span style={{ opacity: 0.85 }}>Ca hiện tại</span> · {date(current.startsAt)}{current.clockInAt ? ` · Đã vào ca lúc ${time(current.clockInAt)}` : ''}</span><b>{time(current.startsAt)} – {time(current.endsAt)}</b></div>
          {current.canClockIn ? <Button size="lg" variant="light" loading={clockIn.isPending} onClick={() => clockIn.mutate(current.id)}><LogIn />Vào ca</Button> : <Button size="lg" variant="light" loading={clockOut.isPending} onClick={() => clockOut.mutate(current.id)}><LogOut />Kết thúc ca</Button>}
        </div>
      )}
      <div className={current ? 'mt-20' : undefined} style={{ marginBottom: 16 }}>
        <Tabs value={tab} onChange={setTab} items={[{ value: 'board', label: 'Lịch ca' }, { value: 'adjust', label: 'Yêu cầu sửa công', count: myAdj.data?.items?.length }]} />
      </div>
      {tab === 'adjust' && (
        <Card pad={false}>
          <QueryState query={myAdj} isEmpty={(d) => !d.items.length} empty={<Empty icon={<Clock />} title="Chưa có yêu cầu sửa công">Quên chấm công? Mở ca trên lịch và gửi yêu cầu điều chỉnh.</Empty>}>
            {(d) => <DataTable rows={d.items} rowKey={(r) => r.id} columns={[
              { key: 's', header: 'Ca làm', render: (r) => <div className="nowrap"><b>{date(r.shift.startsAt)}</b><div className="xs muted">{time(r.shift.startsAt)}–{time(r.shift.endsAt)}</div></div> },
              { key: 'i', header: 'Giờ vào', render: (r) => r.clockInAt ? <span className="adj-change nowrap">{r.oldClockInAt ? time(r.oldClockInAt) : '—'}<ArrowRight />{<b>{time(r.clockInAt)}</b>}</span> : <span className="muted">—</span> },
              { key: 'o', header: 'Giờ ra', render: (r) => r.clockOutAt ? <span className="adj-change nowrap">{r.oldClockOutAt ? time(r.oldClockOutAt) : '—'}<ArrowRight />{<b>{time(r.clockOutAt)}</b>}</span> : <span className="muted">—</span> },
              { key: 'r', header: 'Lý do', render: (r) => <span className="small">{r.reason}</span> },
              { key: 'st', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => r.status !== 'PENDING' ? <Button size="sm" variant="secondary" onClick={() => setAdjView(r)}><Eye />Xem phản hồi</Button> : null },
            ]} />}
          </QueryState>
        </Card>
      )}
      {tab === 'board' && <div>
        <WeekToolbar start={start} onChange={setStart} note={query.data ? `${list.length} ca làm` : undefined} />
        <QueryState query={query}>
          {() => <WeekGrid days={days} items={list.map((r): WeekItem => ({
            id: r.id, startsAt: r.startsAt, endsAt: r.endsAt, state: SHIFT_WEEK_STATE[r.attendance] ?? 'is-upcoming', title: r.note || 'Ca lễ tân', onClick: () => setOpen(r),
            meta: `Vào ${r.clockInAt ? time(r.clockInAt) : '—'} · Ra ${r.clockOutAt ? time(r.clockOutAt) : '—'}`,
            status: r.pendingAdjustment ? 'Chờ duyệt sửa' : `${SHIFT_STATE[r.attendance]?.[0] ?? r.attendance}${r.lateMinutes ? ` · trễ ${r.lateMinutes}′` : ''}`,
          }))} />}
        </QueryState>
      </div>}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? <span className="row" style={{ ['--gap' as string]: '10px' }}>Ca {time(open.startsAt)} – {time(open.endsAt)}<Chip tone={SHIFT_STATE[open.attendance]?.[1] ?? 'gray'} dot>{SHIFT_STATE[open.attendance]?.[0] ?? open.attendance}</Chip></span> : ''} description={open ? dateLong(open.startsAt) : undefined}
        footer={open && <>
          <Button variant="secondary" onClick={() => setOpen(null)}>Đóng</Button>
          {!open.pendingAdjustment && ['ABSENT', 'MISSING_CLOCK_OUT', 'COMPLETED', 'NOT_CLOCKED_IN'].includes(open.attendance) && <Button variant="violet-soft" onClick={() => { setAdjust(open); setOpen(null) }}><Clock />Điều chỉnh</Button>}
          {open.canClockIn && <Button loading={clockIn.isPending} onClick={() => clockIn.mutate(open.id, { onSuccess: () => setOpen(null) })}><LogIn />Vào ca</Button>}
          {open.canClockOut && <Button loading={clockOut.isPending} onClick={() => clockOut.mutate(open.id, { onSuccess: () => setOpen(null) })}><LogOut />Kết thúc ca</Button>}
        </>}>
        {open && <div className="stack">
          <div className="confirm-summary"><Kv items={[
          ['Giờ vào', open.clockInAt ? time(open.clockInAt) : '—'],
          ['Giờ ra', open.clockOutAt ? time(open.clockOutAt) : '—'],
          ['Đi trễ / về sớm', open.lateMinutes || open.earlyLeaveMinutes ? `${open.lateMinutes ? `Trễ ${open.lateMinutes} phút` : ''}${open.lateMinutes && open.earlyLeaveMinutes ? ' · ' : ''}${open.earlyLeaveMinutes ? `Sớm ${open.earlyLeaveMinutes} phút` : ''}` : '—'],
          ['Giờ làm', open.workedMinutes != null ? `${Math.floor(open.workedMinutes / 60)} giờ ${open.workedMinutes % 60} phút` : '—'],
          ...(open.note ? [['Ghi chú', open.note] as [string, string]] : []),
          ]} /></div>
          {(() => {
            const adj = open.pendingAdjustment ?? open.adjustments?.[0]
            if (!adj) return null
            const st = ADJ_STATE[adj.status] ?? [adj.status, 'gray']
            const change = (oldAt: string | null, newAt: string | null) => <span className="adj-change">{oldAt ? time(oldAt) : '—'}<ArrowRight />{newAt ? <b>{time(newAt)}</b> : '—'}</span>
            return (
              <section className="adj-box">
                <div className="adj-box-head"><b>Yêu cầu điều chỉnh</b><span className={`adj-badge is-${st[1]}`}>{st[0]}</span></div>
                <div className="adj-box-body"><Kv items={[
                  ...(adj.clockInAt ? [['Giờ vào', change(adj.oldClockInAt, adj.clockInAt)] as [string, ReactNode]] : []),
                  ...(adj.clockOutAt ? [['Giờ ra', change(adj.oldClockOutAt, adj.clockOutAt)] as [string, ReactNode]] : []),
                  ['Lý do', <span key="r" className="adj-reason">{adj.reason}</span>],
                  ['Gửi lúc', dateTime(adj.createdAt)],
                  ...(adj.reviewNote ? [['Phản hồi', <span key="n" className="adj-reason">{adj.reviewNote}{adj.reviewedBy ? <span className="muted"> — {adj.reviewedBy.displayName}</span> : null}</span>] as [string, ReactNode]] : []),
                ]} /></div>
              </section>
            )
          })()}
          <p className="booking-note"><Info size={16} aria-hidden="true" /><span>{open.pendingAdjustment ? 'Yêu cầu điều chỉnh đang chờ quản lý duyệt. Giờ công sẽ cập nhật sau khi được duyệt.' : open.canClockIn || open.canClockOut ? 'Giờ vào/ra được ghi nhận đúng lúc bạn bấm nút. Vào trễ hoặc về sớm sẽ được tính vào bảng lương.' : 'Chấm công sai hoặc quên chấm? Bấm Điều chỉnh để gửi yêu cầu sửa giờ cho quản lý duyệt.'}</span></p>
        </div>}
      </Modal>
      {adjust && <AdjustmentModal shift={adjust} onClose={() => setAdjust(null)} />}
      <Modal open={!!adjView} onClose={() => setAdjView(null)} title={<span className="row" style={{ ['--gap' as string]: '10px' }}>Phản hồi yêu cầu sửa công{adjView && <StatusChip status={adjView.status} />}</span>} description={adjView ? `Ca ${date(adjView.shift.startsAt)} · ${time(adjView.shift.startsAt)}–${time(adjView.shift.endsAt)}` : undefined}
        footer={<Button variant="secondary" onClick={() => setAdjView(null)}>Đóng</Button>}>
        {adjView && <div className="confirm-summary"><Kv items={[
          ['Giờ vào', adjView.clockInAt ? `${adjView.oldClockInAt ? time(adjView.oldClockInAt) : '—'} → ${time(adjView.clockInAt)}` : '—'],
          ['Giờ ra', adjView.clockOutAt ? `${adjView.oldClockOutAt ? time(adjView.oldClockOutAt) : '—'} → ${time(adjView.clockOutAt)}` : '—'],
          ['Lý do', adjView.reason],
          [adjView.status === 'REJECTED' ? 'Lý do từ chối' : 'Ghi chú', adjView.reviewNote || '—'],
          ['Người duyệt', adjView.reviewedBy?.displayName ?? '—'],
          ['Thời điểm', adjView.reviewedAt ? dateTime(adjView.reviewedAt) : '—'],
        ]} /></div>}
      </Modal>
    </>
  )
}

function AdjustmentModal({ shift, onClose }: { shift: Shift; onClose: () => void }) {
  const day = isoDay(new Date(shift.startsAt))
  const [inAt, setInAt] = useState(shift.clockInAt ? time(shift.clockInAt) : '')
  const [outAt, setOutAt] = useState(shift.clockOutAt ? time(shift.clockOutAt) : '')
  const [reason, setReason] = useState('')
  const iso = (t: string) => new Date(`${day}T${t}:00+07:00`).toISOString()
  const action = useAction(() => api.post(`/staff-shifts/${shift.id}/adjustments`, { ...(inAt ? { clockInAt: iso(inAt) } : {}), ...(outAt ? { clockOutAt: iso(outAt) } : {}), reason: reason.trim() }), { success: 'Đã gửi yêu cầu điều chỉnh', invalidate: ['/staff-shifts'], onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title="Điều chỉnh chấm công" description={`${date(shift.startsAt)} · ${time(shift.startsAt)}–${time(shift.endsAt)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={action.isPending} disabled={(!inAt && !outAt) || reason.trim().length < 3} onClick={() => action.mutate()}>Gửi yêu cầu</Button></>}>
      <div className="stack">
        <div className="form-grid"><Input label="Giờ vào đúng" type="time" value={inAt} onChange={(e) => setInAt(e.target.value)} /><Input label="Giờ ra đúng" type="time" value={outAt} onChange={(e) => setOutAt(e.target.value)} /></div>
        <Textarea label="Lý do" required value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  )
}

