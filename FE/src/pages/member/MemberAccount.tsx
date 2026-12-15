import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, CalendarCheck, CheckCircle2, XCircle, ClipboardCheck, Download, FileText, IdCard, Plus, RotateCcw, Trophy, Wallet } from 'lucide-react'
import { Alert, Button, Card, Chip, DataTable, Empty, Input, Modal, PageHeader, Pagination, Progress, QueryState, Stat, StatusChip, Tabs, Textarea, Note } from '@/components/ui'
import { useAction, useApi } from '@/lib/hooks'
import { api, asList, download, errorMessage, totalOf } from '@/lib/api'
import { date, dateLong, dateTime, money, number, time, toNumber } from '@/lib/format'
import { CHANNEL, ITEM_TYPE, WALLET_TX } from '@/lib/labels'
import { useAuth } from '@/lib/auth'
import { PlanCard } from '../public/Memberships'
import { PayOrderDialog, openPaymentUrl } from './Checkout'
import { DateTile } from './MemberPrivate'
import { PlanAssignCard } from '../shared/PlanAssignCard'
import { AssessmentCard } from '../shared/AssessmentCard'
import { AttendanceModal } from '../shared/AttendanceModal'
import type { MembershipPlan } from '../public/landing-types'
import { useToast } from '@/components/Toast'
import { FilterCard, FilterField } from '@/components/FilterCard'

/* ============================== Training ============================== */
export { PlanStepInfo } from '../shared/PlanAssignCard'

type Assignment = { id: number; status: string; assignedAt?: string; workoutPlan: { id: number; name: string; level: string; durationWeeks: number; sport?: { name: string }; items: { id: number; weekNumber: number; sessionNumber: number; title: string; content: string; sets?: number | null; repetitions?: number | null; durationMinutes?: number | null }[] }; completedItems: { workoutPlanItemId: number; completedAt: string }[]; progress: { totalItems: number; completedItems: number; percentage: number }; enrollment: { course: { name: string }; coach: { displayName: string } } }
type Assessment = { id: number; assessmentDate: string; score?: number | null; coachComment: string; recommendation?: string | null; nextAssessmentDate?: string | null; coach: { displayName: string }; metricValues: { definitionId: number; name: string; unit?: string | null; value: number | string; direction: string }[]; context?: { name?: string } }

export function MemberTraining() {
  const query = useApi<{ planAssignments: Assignment[]; assessments: Assessment[] }>('/members/me/training')
  const [tab, setTab] = useState<'plans' | 'assess'>('plans')
  const [course, setCourse] = useState('')
  return (
    <>
      <PageHeader title="Tiến độ tập luyện" subtitle="Giáo án HLV giao và kết quả đánh giá tiến bộ của bạn." />
      <QueryState query={query}>
        {(data) => {
          // Lọc theo khóa học: áp dụng cho cả giáo án và đánh giá
          const courses = [...new Set([...data.planAssignments.map((a) => a.enrollment.course.name), ...data.assessments.map((a) => a.context?.name).filter((n): n is string => !!n)])]
          const plans = course ? data.planAssignments.filter((a) => a.enrollment.course.name === course) : data.planAssignments
          const assessments = course ? data.assessments.filter((a) => a.context?.name === course) : data.assessments
          return (
            <div className="stack" style={{ ['--gap' as string]: '28px' }}>
              <section>
                <FilterCard title="Lọc theo khóa học" description="Chọn khóa 1–1 để xem giáo án và đánh giá tương ứng." style={{ marginBottom: 20 }}>
                  <select className="select filter-card-select" value={course} onChange={(e) => setCourse(e.target.value)} disabled={!courses.length} aria-label="Khóa học">
                    <option value="">Tất cả khóa học</option>
                    {courses.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </FilterCard>
                <div style={{ marginBottom: 20 }}>
                  <Tabs value={tab} onChange={setTab} items={[{ value: 'plans', label: 'Giáo án đang theo', count: plans.length }, { value: 'assess', label: 'Đánh giá tiến bộ', count: assessments.length }]} />
                </div>
                {tab === 'plans' && (plans.length ? (
                  <div className="stack" style={{ ['--gap' as string]: '16px' }}>
                    {plans.map((a) => <PlanAssignCard key={a.id} a={{ ...a, assignedBy: a.enrollment.coach }} course={a.enrollment.course.name} steps={{ items: a.workoutPlan.items, doneIds: a.completedItems.map((c) => c.workoutPlanItemId) }} />)}
                  </div>
                ) : <Empty icon={<Trophy />} title="Chưa có giáo án">Giáo án được HLV giao khi bạn tham gia khóa 1–1.</Empty>)}
                  {tab === 'assess' && (assessments.length ? (
                    <div className="stack" style={{ ['--gap' as string]: '16px' }}>
                      {assessments.map((a) => (
                        <AssessmentCard key={a.id} a={a} subtitle={<>HLV <b className="assess-member">{a.coach.displayName}</b>{a.context?.name ? ` · ${a.context.name}` : ''}</>} />
                      ))}
                    </div>
                  ) : <Empty icon={<ClipboardCheck />} title="Chưa có đánh giá">HLV sẽ đánh giá sau các buổi học để theo dõi tiến bộ của bạn.</Empty>)}
              </section>
            </div>
          )
        }}
      </QueryState>
    </>
  )
}

/* ============================== Attendance history ============================== */
type AttendanceSummary = { total: number; present: number; absent: number; attendanceRate: number | null }
type AttendanceRecord = { id: number; status: string; note?: string | null; session?: { id: number; startsAt: string; endsAt?: string }; class?: { name: string }; member?: { memberCode: string; displayName: string } }
const ATTENDANCE_FILTERS = [['', 'Tất cả'], ['PRESENT', 'Có mặt'], ['ABSENT', 'Vắng']] as const

/** Lịch sử điểm danh — hội viên xem của mình; HLV xem học viên các lớp mình dạy; quản lý xem toàn trung tâm */
export function MemberAttendance({ view = 'member', embedded = false }: { view?: 'member' | 'coach' | 'manager' | 'reception'; embedded?: boolean } = {}) {
  const coach = view !== 'member'
  const [classId, setClassId] = useState('')
  const classes = useApi<{ id: number; name: string; sport?: { name: string } | null }[]>('/attendance/classes')
  const [status, setStatus] = useState<string>('')
  const [sessionId, setSessionId] = useState('')
  const [page, setPage] = useState(1)
  // note: ô Buổi chỉ mở khi đã chọn lớp; liệt kê các buổi đã diễn ra (không tính buổi hủy), mới nhất trước
  const sessions = useApi<{ id: number; startsAt: string; endsAt: string; status: string }[]>(classId ? `/group-classes/${classId}/sessions` : null)
  const pastSessions = (sessions.data ?? []).filter((x) => x.status !== 'CANCELLED' && new Date(x.startsAt) <= new Date()).sort((a, b) => b.startsAt.localeCompare(a.startsAt))
  const list = useApi<unknown>('/attendance', { status: status || undefined, classId: classId || undefined, sessionId: sessionId || undefined, page, pageSize: 20 })
  const summary = useApi<AttendanceSummary>('/attendance/summary', { classId: classId || undefined, sessionId: sessionId || undefined })
  const sum = summary.data
  // note: lễ tân xem lại cả buổi (chỉ đọc) từ từng dòng lịch sử
  const [roster, setRoster] = useState<AttendanceRecord | null>(null)
  return (
    <>
      {!embedded && <PageHeader title="Lịch sử điểm danh" subtitle={view === 'manager' || view === 'reception' ? "Kết quả điểm danh học viên ở mọi lớp nhóm của trung tâm." : coach ? "Kết quả điểm danh học viên trong các lớp nhóm bạn phụ trách." : "Toàn bộ buổi học lớp nhóm đã được HLV điểm danh."} />}
      <div className="stack" style={{ ['--gap' as string]: '28px' }}>
        <FilterCard title="Lọc điểm danh" description="Chọn lớp, buổi và trạng thái để xem kết quả điểm danh." menu={{ active: (classId ? 1 : 0) + (sessionId ? 1 : 0) + (status ? 1 : 0), onReset: () => { setClassId(''); setSessionId(''); setStatus(''); setPage(1) } }}>
          <FilterField label="Lớp">
            <select className="select" value={classId} onChange={(e) => { setClassId(e.target.value); setSessionId(''); setPage(1) }} disabled={!classes.data?.length}>
              <option value="">Tất cả lớp</option>
              {(classes.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.sport?.name ? ` · ${c.sport.name}` : ''}</option>)}
            </select>
          </FilterField>
          <FilterField label="Buổi">
            <select className="select" value={sessionId} onChange={(e) => { setSessionId(e.target.value); setPage(1) }} disabled={!classId || !pastSessions.length}>
              <option value="">{classId ? 'Mọi buổi' : 'Chọn lớp trước'}</option>
              {pastSessions.map((x) => <option key={x.id} value={x.id}>{dateLong(x.startsAt)} · {time(x.startsAt)}–{time(x.endsAt)}</option>)}
            </select>
          </FilterField>
          <FilterField label="Trạng thái">
            <select className="select" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1) }}>
              {ATTENDANCE_FILTERS.map(([value, label]) => <option key={value} value={value}>{value ? label : 'Mọi trạng thái'}{sum ? ` (${value === '' ? sum.total : value === 'PRESENT' ? sum.present : sum.absent})` : ''}</option>)}
            </select>
          </FilterField>
        </FilterCard>
        <div className="grid grid-3 stats-h">
          <Stat icon={<CalendarCheck />} label="Chuyên cần" value={sum?.attendanceRate != null ? `${sum.attendanceRate}%` : '—'} />
          <Stat icon={<CheckCircle2 />} tone="lime" label="Có mặt" value={sum?.present ?? '—'} />
          <Stat icon={<XCircle />} tone="orange" label="Vắng" value={sum?.absent ?? '—'} />
        </div>
        <section className="home-col" style={{ alignSelf: 'stretch' }}>
          <QueryState query={list} isEmpty={(d) => !asList(d).length} empty={<Empty icon={<IdCard />} title={status ? 'Không có buổi nào' : 'Chưa có dữ liệu điểm danh'}>{status ? 'Thử chọn trạng thái khác.' : (view === 'manager' || view === 'reception' ? 'Kết quả điểm danh các lớp nhóm sẽ hiện ở đây.' : coach ? 'Kết quả điểm danh các lớp bạn dạy sẽ hiện ở đây.' : 'Buổi học được HLV điểm danh sẽ hiện ở đây.')}</Empty>}>
            {(d) => (
              <>
                <div className="card occ-card">
                  <ol className="occ-list">
                    {asList<AttendanceRecord>(d).map((r) => (
                      <li key={r.id}>
                        {r.session?.startsAt ? <DateTile date={r.session.startsAt} /> : <span className="occ-date"><b>—</b></span>}
                        <span className="occ-info"><span className="occ-title"><b>{coach ? (r.member?.displayName ?? '—') : (r.class?.name ?? 'Lớp nhóm')}</b><StatusChip status={r.status} /></span><span className="muted xs">{coach && r.member?.memberCode ? `${r.member.memberCode} · ${r.class?.name ?? 'Lớp nhóm'} · ` : ''}{r.session?.startsAt ? `${dateLong(r.session.startsAt)} · ${time(r.session.startsAt)}` : '—'}{r.note ? ` · ${r.note}` : ''}</span></span>
                        {view === 'reception' && r.session?.id ? <Button size="sm" variant="secondary" onClick={() => setRoster(r)}><ClipboardCheck />Xem buổi</Button> : null}
                      </li>
                    ))}
                  </ol>
                </div>
                <Pagination page={page} pageSize={20} total={totalOf(d) ?? 0} onChange={setPage} />
              </>
            )}
          </QueryState>
        </section>
      </div>
      {roster?.session && <AttendanceModal readOnly session={{ id: roster.session.id, startsAt: roster.session.startsAt, endsAt: roster.session.endsAt ?? roster.session.startsAt, class: { name: roster.class?.name ?? 'Lớp nhóm' } }} onClose={() => setRoster(null)} />}
    </>
  )
}

/* ============================== Membership ============================== */
type Sub = { id: number; status: string; price: string; startDate: string | null; endDate: string | null; plan: { name: string; durationMonths: number } }
type MyMembership = { current: Sub | null; upcoming: Sub[]; validUntil: string | null; pendingOrder: { id: number; orderNumber: string; finalAmount: string; expiresAt: string; plan: { name: string } } | null; history: Sub[] }

export function MemberMembership() {
  const { user } = useAuth()
  const query = useApi<MyMembership>('/members/me/membership')
  const plans = useApi<MembershipPlan[]>('/memberships/plans')
  const [payId, setPayId] = useState<number | null>(null)
  const [search] = useSearchParams()
  const [tab, setTab] = useState<'buy' | 'history' | 'checkins'>(() => (search.get('tab') === 'checkins' ? 'checkins' : search.get('tab') === 'history' ? 'history' : 'buy'))
  return (
    <>
      <PageHeader title="Gói hội viên" subtitle="Thẻ thành viên, thời hạn sử dụng và các gói đang bán." />
      <QueryState query={query}>
        {(m) => (
          <div className="stack" style={{ ['--gap' as string]: '24px' }}>
            {m.pendingOrder && <Alert tone="warn" className="alert-center"><div className="row-between"><span>Đơn <b>{m.pendingOrder.plan.name}</b> đang chờ thanh toán {money(m.pendingOrder.finalAmount)}</span><Button size="sm" variant="energy" onClick={() => setPayId(m.pendingOrder!.id)}>Thanh toán</Button></div></Alert>}
            <div className="member-card-row">
              <div className={`member-card ${m.current ? '' : 'is-inactive'}`}>
                <div className="row-between"><span className="member-card-brand">SPORTIGO</span><IdCard /></div>
                <dl className="member-card-rows">
                  <div><dt>Mã hội viên</dt><dd className="member-code">{user?.member?.memberCode ?? '—'}</dd></div>
                  <div><dt>Chủ thẻ</dt><dd>{user?.displayName}</dd></div>
                  <div><dt>Hiệu lực đến</dt><dd>{m.validUntil ? date(m.validUntil) : <span className="text-none">Chưa kích hoạt</span>}</dd></div>
                </dl>
              </div>
              <div className="card status-card">
                {m.current ? (() => {
                  const start = new Date(m.current.startDate ?? '').getTime(); const end = new Date(m.current.endDate ?? '').getTime()
                  const total = Math.max(1, Math.round((end - start) / 86400000)); const left = Math.max(0, Math.ceil((end - Date.now()) / 86400000))
                  return <>
                    <header className="status-head">
                      <h2>{m.current.plan.name}</h2>
                      <StatusChip status="ACTIVE" label="Đang hiệu lực" />
                    </header>
                    <div className="status-days">
                      <Progress value={total - left} max={total} tone="lime" label={`Thời gian đã dùng, còn ${left}/${total} ngày`} />
                      <div className="row-between xs muted"><span>Bắt đầu <b className="ink">{date(m.current.startDate)}</b></span><span>Hết hạn <b className="ink">{date(m.current.endDate)}</b></span></div>
                    </div>
                    {m.upcoming.length > 0 && <dl className="metric-box"><div><dt>Gói nối tiếp</dt><dd>{m.upcoming.map((u) => `${u.plan.name} (${date(u.startDate)})`).join(', ')}</dd></div></dl>}
                    <Note>Đưa mã hội viên cho lễ tân để check-in mỗi lần đến tập.</Note>
                  </>
                })() : <Empty icon={<IdCard />} title="Chưa có gói hiệu lực">Chọn một gói bên dưới để bắt đầu tập luyện.</Empty>}
              </div>
            </div>
            <section style={{ marginTop: 4 }}>
              <div style={{ marginBottom: 20 }}>
                <Tabs value={tab} onChange={setTab} items={[{ value: 'buy', label: m.current ? 'Gia hạn hoặc mua thêm' : 'Chọn gói hội viên', count: plans.data?.length }, { value: 'history', label: 'Gói đã dùng', count: m.history.length }, { value: 'checkins', label: 'Lịch sử check-in' }]} />
              </div>
              {tab === 'buy' && (
                <QueryState query={plans} isEmpty={(d) => !d.length}>
                  {(list) => <div className="plan-grid">{list.map((p, i) => <PlanCard key={p.id} plan={p} index={i} featured={list.length >= 3 ? i === 1 : false} />)}</div>}
                </QueryState>
              )}
              {tab === 'history' && (m.history.length ? (
                <Card pad={false}>
                  <DataTable rows={m.history} rowKey={(r) => r.id} caption="Gói hội viên đã dùng" columns={[
                    { key: 'p', header: 'Gói', render: (r) => <b>{r.plan.name}</b> },
                    { key: 'd', header: 'Thời gian', render: (r) => <span className="small">{date(r.startDate)} – {date(r.endDate)}</span> },
                    { key: 'm', header: 'Thời hạn', render: (r) => <span className="small muted">{r.plan.durationMonths} tháng</span> },
                    { key: 'v', header: 'Giá', render: (r) => <b className="tabular">{money(r.price)}</b> },
                    { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
                  ]} />
                </Card>
              ) : <div className="card"><Empty icon={<IdCard />} title="Chưa có gói đã dùng">Các gói đã hết hạn hoặc đã hủy sẽ hiện ở đây.</Empty></div>)}
              {tab === 'checkins' && <MemberCheckIns embedded />}
            </section>
          </div>
        )}
      </QueryState>
      <PayOrderDialog orderId={payId} onClose={() => setPayId(null)} />
    </>
  )
}

function MemberCheckIns({ embedded = false }: { embedded?: boolean } = {}) {
  const [page, setPage] = useState(1)
  const query = useApi<{ items: { id: number; checkedInAt: string; method: string; checkedInBy: string }[]; total: number; limit: number }>('/members/me/check-ins', { page, limit: 20 })
  return (
    <>
      {!embedded && <PageHeader title="Lịch sử check-in" subtitle="Các lượt vào phòng tập bằng gói hội viên." />}
      <Card pad={false}>
        <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<Empty icon={<IdCard />} title="Chưa có lượt check-in" />}>
          {(d) => <>
            <DataTable rows={d.items} rowKey={(r) => r.id} columns={[
              { key: 't', header: 'Thời gian', render: (r) => <b>{dateTime(r.checkedInAt)}</b> },
              { key: 'b', header: 'Lễ tân', render: (r) => r.checkedInBy },
            ]} />
            <Pagination page={page} pageSize={20} total={d.total} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
    </>
  )
}

/* ============================== Wallet & payments ============================== */
type Payment = { id: number; amount: string; status: string; channel: string; createdAt: string; paidAt: string | null; reference: string; order: { id: number; orderNumber: string; invoice?: { id: number; invoiceNumber: string } | null; items: { id: number; itemType: string; itemNameSnapshot: string; finalAmount: string }[] } }

export function MemberWallet() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as 'wallet' | 'payments' | 'refunds') ?? 'wallet'
  const [page, setPage] = useState(1)
  const wallet = useApi<{ balance: number; transactions: { id: number; type: string; amount: string; balanceAfter: string; description?: string | null; createdAt: string }[]; total: number }>('/members/me/wallet', { page, limit: 15 })
  const [topUp, setTopUp] = useState(false)
  return (
    <>
      <PageHeader title="Ví & thanh toán" subtitle="Nạp tiền, theo dõi giao dịch, tải hóa đơn và yêu cầu hoàn tiền." actions={<Button onClick={() => setTopUp(true)}><Plus />Nạp tiền</Button>} />
      <div className="wallet-hero">
        <span className="wallet-tile" aria-hidden="true"><Wallet /></span>
        <div className="wallet-copy"><b>Số dư khả dụng</b><span>Dùng để thanh toán lớp học, khóa 1–1 và gói hội viên</span></div>
        <b className="wallet-balance tabular">{wallet.data ? money(wallet.data.balance) : '—'}</b>
      </div>
      <div style={{ margin: '24px 0' }}>
        <Tabs value={tab} onChange={(v) => setParams({ tab: v })} items={[{ value: 'wallet', label: 'Giao dịch ví' }, { value: 'payments', label: 'Thanh toán & hóa đơn' }, { value: 'refunds', label: 'Yêu cầu hoàn tiền' }]} />
      </div>
      {tab === 'wallet' ? (
        <Card pad={false}>
          <QueryState query={wallet} isEmpty={(d) => !d.transactions.length} empty={<Empty icon={<Wallet />} title="Chưa có giao dịch ví" action={<Button onClick={() => setTopUp(true)}>Nạp tiền lần đầu</Button>} />}>
            {(d) => <>
              <DataTable rows={d.transactions} rowKey={(r) => r.id} columns={[
                { key: 't', header: 'Loại', render: (r) => { const credit = r.type.endsWith('CREDIT') || r.type === 'ORDER_DEBIT_REVERSAL'; return <span className="row" style={{ flexWrap: 'nowrap' }}><span className={`tx-icon ${credit ? 'in' : 'out'}`}>{credit ? <ArrowDownLeft /> : <ArrowUpRight />}</span><Chip tone={WALLET_TX[r.type]?.[1]}>{WALLET_TX[r.type]?.[0] ?? r.type}</Chip></span> } },
                { key: 'd', header: 'Mô tả', render: (r) => <span className="small">{r.description ?? '—'}</span> },
                { key: 'a', header: 'Số tiền', render: (r) => <b className={r.type.endsWith('CREDIT') || r.type === 'ORDER_DEBIT_REVERSAL' ? 'text-lime' : ''}>{r.type.endsWith('CREDIT') || r.type === 'ORDER_DEBIT_REVERSAL' ? '+' : '−'}{money(r.amount)}</b> },
                { key: 'c', header: 'Thời gian', render: (r) => <span className="small muted">{dateTime(r.createdAt)}</span> },
              ]} />
              <Pagination page={page} pageSize={15} total={d.total} onChange={setPage} />
            </>}
          </QueryState>
        </Card>
      ) : tab === 'refunds' ? <MemberRefunds /> : <MemberPayments />}
      <TopUpModal open={topUp} onClose={() => setTopUp(false)} />
    </>
  )
}

function TopUpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [amount, setAmount] = useState('200000')
  const value = Number(amount.replace(/\D/g, ''))
  const invalid = value < 10000 || value > 50000000
  const action = useAction(() => api.post<{ paymentUrl: string }>('/wallet/top-ups/vnpay', { amount: value }), { onSuccess: (r) => openPaymentUrl(r.paymentUrl) })
  return (
    <Modal open={open} onClose={onClose} title="Nạp tiền vào ví" description="Thanh toán qua cổng VNPay. Số dư được cộng ngay sau khi giao dịch thành công."
      footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={action.isPending} disabled={invalid} onClick={() => action.mutate()}>Tiếp tục với VNPay</Button></>}>
      <div className="stack">
        <span className="field-label" id="quick-amounts">Nạp nhanh</span>
        <div className="row" role="group" aria-labelledby="quick-amounts" style={{ ['--gap' as string]: '8px', marginTop: -6 }}>{[100000, 200000, 500000, 1000000, 2000000].map((v) => <button key={v} type="button" className="chip chip-lg" aria-pressed={value === v} onClick={() => setAmount(String(v))}>{money(v)}</button>)}</div>
        <Input label="Hoặc nhập số tiền (VND)" inputMode="numeric" value={value ? number(value) : ''} onChange={(e) => setAmount(e.target.value)} error={amount && invalid ? 'Số tiền từ 10.000 đến 50.000.000 VND' : undefined} />
      </div>
    </Modal>
  )
}

type MyRefund = { id: number; status: string; requestedAmount: string; approvedAmount?: string | null; reason: string; reviewNote?: string | null; requestedAt: string; reviewedAt?: string | null; completedAt?: string | null; orderItem: { itemType: string; itemNameSnapshot: string; order: { orderNumber: string } } }
const REFUND_STEP: Record<string, string> = { REQUESTED: 'Đã gửi, chờ tiếp nhận', UNDER_REVIEW: 'Đang được xem xét', APPROVED: 'Đã duyệt, chờ hoàn tiền vào ví', REJECTED: 'Không được chấp nhận', COMPLETED: 'Đã hoàn tiền vào ví' }

/** Hội viên xem lại các yêu cầu hoàn tiền đã gửi: trạng thái, số tiền được duyệt và ghi chú của quản lý */
function MemberRefunds() {
  const query = useApi<MyRefund[]>('/refund-requests/me')
  return (
    <QueryState query={query} isEmpty={(d) => !asList(d).length} empty={<Card><Empty icon={<FileText />} title="Chưa có yêu cầu hoàn tiền">Bạn có thể gửi yêu cầu ở tab Thanh toán &amp; hóa đơn.</Empty></Card>}>
      {(d) => (
        <Card pad={false}>
          <DataTable rows={asList<MyRefund>(d)} rowKey={(r) => r.id} columns={[
            { key: 'i', header: 'Dịch vụ', render: (r) => <div className="nowrap"><b>{r.orderItem.itemNameSnapshot}</b><div className="xs muted">{ITEM_TYPE[r.orderItem.itemType] ?? r.orderItem.itemType} · {r.orderItem.order.orderNumber}</div></div> },
            { key: 'a', header: 'Số tiền', render: (r) => <div className="nowrap"><b>{money(r.requestedAmount)}</b><div className="xs">{r.approvedAmount ? <span className="text-lime">Duyệt {money(r.approvedAmount)}</span> : <span className="muted">{r.status === 'REJECTED' ? 'Không duyệt' : 'Chưa duyệt'}</span>}</div></div> },
            { key: 'r', header: 'Lý do · phản hồi', render: (r) => <div className="small">{r.reason}<div className="xs muted">{r.reviewNote ? <>Phản hồi: <span className="text-ink">{r.reviewNote}</span></> : 'Chưa có phản hồi'}</div></div> },
            { key: 't', header: 'Gửi lúc', render: (r) => <div className="nowrap"><b>{time(r.requestedAt)}</b><div className="xs muted">{date(r.requestedAt)}</div></div> },
            { key: 's', header: 'Trạng thái', render: (r) => <span title={REFUND_STEP[r.status]}><StatusChip status={r.status} /></span> },
          ]} />
        </Card>
      )}
    </QueryState>
  )
}

function MemberPayments() {
  const toast = useToast()
  const [page, setPage] = useState(1)
  const query = useApi<{ items: Payment[]; total: number }>('/payments', { page, limit: 15 })
  const [refund, setRefund] = useState<{ itemId: number; name: string; max: number } | null>(null)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const action = useAction(() => api.post(`/order-items/${refund!.itemId}/refund-requests`, { requestedAmount: Number(amount), reason }), {
    success: 'Đã gửi yêu cầu hoàn tiền. Quản lý sẽ xem xét trong 1–3 ngày làm việc.', invalidate: ['/payments', '/refund-requests'], onSuccess: () => setRefund(null),
  })
  const invoice = async (id: number) => { try { await download(`/invoices/${id}/pdf`, undefined, `invoice-${id}.pdf`) } catch (e) { toast.error(errorMessage(e)) } }
  return (
    <Card pad={false}>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<Empty icon={<FileText />} title="Chưa có thanh toán" />}>
        {(d) => <>
          <DataTable rows={d.items} rowKey={(r) => r.id} columns={[
            { key: 'o', header: 'Đơn hàng', render: (r) => <div><b>{r.order.orderNumber}</b><div className="muted xs">{r.order.items.map((i) => i.itemNameSnapshot).join(', ')}</div></div> },
            { key: 'c', header: 'Kênh', render: (r) => <Chip tone="gray">{CHANNEL[r.channel] ?? r.channel}</Chip> },
            { key: 'a', header: 'Số tiền', render: (r) => <b>{money(r.amount)}</b> },
            { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
            { key: 't', header: 'Thời gian', render: (r) => <span className="small muted">{dateTime(r.paidAt ?? r.createdAt)}</span> },
            { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => (
              <div className="row">
                {r.order.invoice && <Button size="sm" variant="secondary" onClick={() => invoice(r.order.invoice!.id)} aria-label="Tải hóa đơn"><Download />Hóa đơn</Button>}
                {r.status === 'SUCCESS' && r.order.items.filter((i) => i.itemType !== 'WALLET_TOP_UP').slice(0, 1).map((i) => (
                  <Button key={i.id} size="sm" variant="secondary" onClick={() => { setRefund({ itemId: i.id, name: `${ITEM_TYPE[i.itemType]}: ${i.itemNameSnapshot}`, max: toNumber(i.finalAmount) }); setAmount(String(toNumber(i.finalAmount))); setReason('') }}><RotateCcw />Hoàn tiền</Button>
                ))}
              </div>
            ) },
          ]} />
          <Pagination page={page} pageSize={15} total={totalOf(d)} onChange={setPage} />
        </>}
      </QueryState>
      <Modal open={!!refund} onClose={() => setRefund(null)} title="Yêu cầu hoàn tiền" description={refund?.name}
        footer={<><Button variant="secondary" onClick={() => setRefund(null)}>Hủy</Button><Button loading={action.isPending} disabled={!Number(amount) || Number(amount) > (refund?.max ?? 0) || reason.trim().length < 5} onClick={() => action.mutate()}>Gửi yêu cầu</Button></>}>
        <div className="stack">
          <Input label="Số tiền đề nghị hoàn" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} hint={`Tối đa ${money(refund?.max)}`} error={Number(amount) > (refund?.max ?? 0) ? 'Vượt quá số tiền có thể hoàn' : undefined} />
          <Textarea label="Lý do" required value={reason} onChange={(e) => setReason(e.target.value)} hint="Tối thiểu 5 ký tự" />
          <Note>Khoản được duyệt sẽ hoàn vào ví Sportigo hoặc theo kênh thanh toán ban đầu.</Note>
        </div>
      </Modal>
    </Card>
  )
}
