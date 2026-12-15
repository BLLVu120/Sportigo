import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, Settings2, SlidersHorizontal, Undo2, Eye, Calculator, RefreshCw, ArrowRight, Banknote, Check, CalendarCheck, CalendarRange, Users, Download, FileCheck2, Pencil, Plus, Repeat2, UserX, X } from 'lucide-react'
import { Alert, Avatar, Button, Card, Chip, ConfirmDialog, DataTable, Empty, Input, Kv, Modal, PageHeader, QueryState, SearchInput, Select, Stat, StatusChip, Tabs, Textarea } from '@/components/ui'
import { FilterCard, FilterField, FilterMenu } from '@/components/FilterCard'
import { useAction, useApi } from '@/lib/hooks'
import { api, asList, download } from '@/lib/api'
import { DAY_NAMES, DAY_SHORT, addDays, addMonths, compactMoney, date, dateTime, isoDay, isoMonth, isoToLocal, money, monthLabel, number, time } from '@/lib/format'
import { SHIFTS } from '@/lib/labels'
import { useRooms } from './ManagerOps'
import { MonthToolbar, SHIFT_WEEK_STATE, WeekGrid, WeekToolbar, weekStart, type WeekItem } from '@/components/WeekGrid'

/* ============================== Availability ============================== */
/** Quy định lịch rảnh tối thiểu (trước đây ở trang Cài đặt trung tâm) */
function AvailabilityRulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const query = useApi<{ minimumShifts: number; updatedAt?: string }>('/center-settings')
  const [value, setValue] = useState('')
  useEffect(() => { if (open && query.data) setValue(String(query.data.minimumShifts)) }, [open, query.data])
  const save = useAction(() => api.put('/center-settings', { minimumShifts: Number(value) }), { success: 'Đã cập nhật quy định', invalidate: ['/center-settings'], onSuccess: onClose })
  const n = Number(value)
  const valid = n >= 1 && n <= 49
  return (
    <Modal open={open} onClose={onClose} title="Quy định lịch rảnh" description="Số ca (90 phút) mỗi tuần HLV phải đăng ký khi gửi lịch rảnh tháng."
      footer={<>{query.data?.updatedAt && <span className="xs muted" style={{ marginRight: 'auto' }}>Cập nhật lần cuối {dateTime(query.data.updatedAt)}</span>}<Button variant="secondary" onClick={onClose}>Hủy</Button><Button disabled={!valid || n === query.data?.minimumShifts} loading={save.isPending} onClick={() => save.mutate()}><Check />Lưu</Button></>}>
      <QueryState query={query}>
        {() => (
          <div className="stack">
            <Input label="Số ca tối thiểu/tuần" type="number" min={1} max={49} value={value} onChange={(e) => setValue(e.target.value)} error={!valid ? 'Từ 1 đến 49 ca' : undefined} />
            <Alert tone="info" icon={<Settings2 />}>Thay đổi áp dụng cho các lần gửi lịch tiếp theo; lịch đã duyệt không bị ảnh hưởng.</Alert>
          </div>
        )}
      </QueryState>
    </Modal>
  )
}

type Submission = { id: number; coachId: number; month: string; revision: number; status: string; submittedAt?: string | null; rejectionReason?: string | null; coach: { user: { displayName: string; email: string; avatarUrl?: string | null } }; selections: { dayOfWeek: number; shiftCode: string }[] }
type ChangeReq = { id: number; status: string; oldDayOfWeek: number; oldShiftCode: string; newDayOfWeek: number; newShiftCode: string; reason: string; submittedAt: string; rejectionReason?: string | null; reviewedAt?: string | null; reviewer?: { displayName: string } | null; coach: { user: { displayName: string } }; submission?: { month: string } }

export function ManagerAvailability() {
  const [tab, setTab] = useState<'submissions' | 'changes'>('submissions')
  const [rulesOpen, setRulesOpen] = useState(false)
  const [month, setMonth] = useState(addMonths(isoMonth(), 1))
  const [status, setStatus] = useState('SUBMITTED')
  const subs = useApi<Submission[]>('/coach-availability-submissions', { month, status: status || undefined })
  const changes = useApi<ChangeReq[]>('/coach-availability-change-requests', { status: status === 'SUBMITTED' ? 'SUBMITTED' : undefined })
  const [review, setReview] = useState<{ kind: 'sub' | 'change'; id: number; decision: 'APPROVE' | 'REJECT'; label: string } | null>(null)
  const [rejected, setRejected] = useState<ChangeReq | null>(null)
  const [view, setView] = useState<Submission | null>(null)
  const settings = useApi<{ minimumShifts: number; rules?: AvailRules }>('/center-settings')
  const act = useAction(({ kind, id, decision, reason }: { kind: 'sub' | 'change'; id: number; decision: string; reason?: string }) =>
    api.post(`/${kind === 'sub' ? 'coach-availability-submissions' : 'coach-availability-change-requests'}/${id}/review`, { decision, ...(reason ? { reason } : {}) }),
  { success: 'Đã ghi nhận quyết định', invalidate: ['/coach-availability'], onSuccess: () => { setReview(null); setView(null) } })
  return (
    <>
      <PageHeader title="Lịch rảnh huấn luyện viên" subtitle="Duyệt lịch rảnh hàng tháng và yêu cầu đổi ca. Lịch đã duyệt là cơ sở xếp lớp và khóa 1–1." actions={<Button variant="secondary" onClick={() => setRulesOpen(true)}><SlidersHorizontal />Quy định</Button>} />
      <AvailabilityRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <FilterCard title="Lọc theo trạng thái" description={tab === 'submissions' ? 'Chọn trạng thái để xem lịch rảnh HLV đã gửi.' : 'Chọn trạng thái để xem yêu cầu đổi ca của HLV.'} style={{ marginBottom: 20 }}>
        <select className="select filter-card-select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Trạng thái"><option value="SUBMITTED">Chờ duyệt</option><option value="">Tất cả</option>{tab === 'submissions' && <><option value="APPROVED">Đã duyệt</option><option value="REJECTED">Từ chối</option><option value="DRAFT">Bản nháp</option></>}</select>
      </FilterCard>
      <div style={{ marginBottom: 16 }}>
          <Tabs value={tab} onChange={setTab} items={[{ value: 'submissions', label: 'Lịch theo tháng', count: asList(subs.data).length }, { value: 'changes', label: 'Yêu cầu đổi ca', count: asList(changes.data).filter((c) => (c as ChangeReq).status === 'SUBMITTED').length }]} />
      </div>
      {tab === 'submissions' && <MonthToolbar month={month} home={addMonths(isoMonth(), 1)} homeLabel="Tháng tới" onChange={setMonth} note={subs.data ? `${asList(subs.data).length} lịch${status === 'SUBMITTED' ? ' chờ duyệt' : ''}` : undefined} />}
      {tab === 'submissions' ? (
        <QueryState query={subs} isEmpty={(d) => !d.length} empty={<Empty icon={<CalendarRange />} title="Không có lịch nào">Lịch rảnh các HLV gửi cho {monthLabel(month)} sẽ hiện ở đây.</Empty>}>
          {(list) => (
            <div className="grid grid-2">
              {list.map((s) => (
                <article key={s.id} className="card avail-card">
                  <header className="avail-card-head">
                    <Avatar name={s.coach.user.displayName} src={s.coach.user.avatarUrl} size="sm" />
                    <span className="occ-info grow"><b>{s.coach.user.displayName}</b><span className="muted xs">{s.selections.length} ca/tuần · lần gửi {s.revision}</span></span>
                    <StatusChip status={s.status} />
                  </header>
                  <div className="avail-card-body">
                    <MiniWeek selections={s.selections} />
                    {(() => { const cks = availChecks(s.selections, settings.data?.minimumShifts, settings.data?.rules); return <ul className="rule-mini">{cks.map((c) => <li key={c.label} className={c.ok ? 'is-ok' : 'is-fail'}>{c.ok ? <Check /> : <X />}<span className="grow">{c.label}</span><b>{c.value}</b></li>)}</ul> })()}
                    {s.rejectionReason && <p className="assess-comment is-reject"><b>Lý do từ chối:</b> {s.rejectionReason}</p>}
                  </div>
                  <footer className="avail-card-foot">
                    <span className="xs muted">{s.submittedAt ? <>Gửi lúc <b>{dateTime(s.submittedAt)}</b></> : 'Chưa gửi'}</span>
                    <div className="row" style={{ flexWrap: 'nowrap' }}>
                      <Button size="sm" variant="secondary" onClick={() => setView(s)}><Eye />Chi tiết</Button>
                      {s.status === 'SUBMITTED' && <>
                        <Button size="sm" variant="secondary" onClick={() => setReview({ kind: 'sub', id: s.id, decision: 'REJECT', label: s.coach.user.displayName })}><X />Từ chối</Button>
                        <Button size="sm" onClick={() => act.mutate({ kind: 'sub', id: s.id, decision: 'APPROVE' })} loading={act.isPending && act.variables?.id === s.id && act.variables.decision === 'APPROVE'}><Check />Duyệt</Button>
                      </>}
                    </div>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </QueryState>
      ) : (
        <>
        <Alert tone="info" className="mb-16">Khi duyệt, các buổi lớp và buổi 1–1 sau 7 ngày tới sẽ được dời sang ca mới; buổi trong 7 ngày giữ nguyên.</Alert>
        <Card pad={false}>
          <QueryState query={changes} isEmpty={(d) => !d.length} empty={<Empty icon={<Repeat2 />} title="Không có yêu cầu đổi ca" />}>
            {(list) => <DataTable rows={list} rowKey={(r) => r.id} columns={[
              { key: 'c', header: 'HLV', render: (r) => <b className="nowrap">{r.coach.user.displayName}</b> },
              { key: 'm', header: 'Tháng', render: (r) => <span className="nowrap">{r.submission ? monthLabel(r.submission.month.slice(0, 7)) : '—'}</span> },
              { key: 'o', header: 'Đổi từ → sang', render: (r) => <span className="row" style={{ ['--gap' as string]: '6px', flexWrap: 'nowrap' }}><Chip tone="gray">{DAY_SHORT[r.oldDayOfWeek]} · {r.oldShiftCode}</Chip>→<Chip tone="blue">{DAY_SHORT[r.newDayOfWeek]} · {r.newShiftCode}</Chip></span> },
              { key: 'r', header: 'Lý do', render: (r) => <span className="small">{r.reason}</span> },
              { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => r.status === 'SUBMITTED' ? <div className="row"><Button size="sm" variant="secondary" onClick={() => setReview({ kind: 'change', id: r.id, decision: 'REJECT', label: r.coach.user.displayName })}><X />Từ chối</Button><Button size="sm" loading={act.isPending && act.variables?.id === r.id && act.variables.decision === 'APPROVE'} onClick={() => act.mutate({ kind: 'change', id: r.id, decision: 'APPROVE' })}><Check />Duyệt</Button></div> : r.status === 'REJECTED' ? <Button size="sm" variant="secondary" onClick={() => setRejected(r)}><Eye />Xem chi tiết</Button> : null },
            ]} />}
          </QueryState>
        </Card>
        <Modal open={!!rejected} onClose={() => setRejected(null)} title={<span className="row" style={{ ['--gap' as string]: '10px' }}>Yêu cầu đổi ca bị từ chối<StatusChip status="REJECTED" /></span>} description={rejected?.coach.user.displayName}
          footer={<Button variant="secondary" onClick={() => setRejected(null)}>Đóng</Button>}>
          {rejected && <div className="confirm-summary"><Kv items={[
            ['Tháng', rejected.submission ? monthLabel(rejected.submission.month.slice(0, 7)) : '—'],
            ['Đổi từ → sang', `${DAY_SHORT[rejected.oldDayOfWeek]} · ${rejected.oldShiftCode} → ${DAY_SHORT[rejected.newDayOfWeek]} · ${rejected.newShiftCode}`],
            ['Lý do HLV', rejected.reason],
            ['Lý do từ chối', rejected.rejectionReason || '—'],
            ['Người duyệt', rejected.reviewer?.displayName ?? '—'],
            ['Thời điểm', rejected.reviewedAt ? dateTime(rejected.reviewedAt) : '—'],
          ]} /></div>}
        </Modal>
        </>
      )}
      {view && (
        <Modal open onClose={() => setView(null)} size="xl" title={<span className="row" style={{ ['--gap' as string]: '10px' }}>{view.coach.user.displayName} · {monthLabel(month)}<StatusChip status={view.status} /></span>} description={view.coach.user.email} footer={view.status === 'SUBMITTED' ? <><Button variant="secondary" onClick={() => setReview({ kind: 'sub', id: view.id, decision: 'REJECT', label: view.coach.user.displayName })}><X />Từ chối</Button><Button loading={act.isPending} onClick={() => act.mutate({ kind: 'sub', id: view.id, decision: 'APPROVE' })}><Check />Duyệt lịch</Button></> : undefined}>
          <AvailabilityGrid sub={view} minimumShifts={settings.data?.minimumShifts} rules={settings.data?.rules} />
        </Modal>
      )}
      <ConfirmDialog open={!!review} onClose={() => setReview(null)} tone="danger" title={`Từ chối · ${review?.label}`} message="HLV sẽ nhận được lý do và có thể gửi lại." confirmLabel="Từ chối" reason={{ label: 'Lý do', min: 5 }} loading={act.isPending}
        onConfirm={(reason) => review && act.mutate({ kind: review.kind, id: review.id, decision: 'REJECT', reason })} />
    </>
  )
}

function MiniWeek({ selections }: { selections: { dayOfWeek: number; shiftCode: string }[] }) {
  const set = new Set(selections.map((s) => `${s.dayOfWeek}-${s.shiftCode}`))
  return (
    <div className="mini-week" aria-label="Lưới ca trong tuần">
      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <div key={d} className="mini-week-col"><span className="xs muted">{DAY_SHORT[d]}</span>{SHIFTS.map((s) => <i key={s.code} className={set.has(`${d}-${s.code}`) ? 'on' : ''} title={`${DAY_NAMES[d]} ${s.startTime}`} />)}</div>
      ))}
    </div>
  )
}

function availChecks(selections: { dayOfWeek: number }[], minimumShifts: number | undefined, rules: AvailRules = DEFAULT_RULES) {
  const perDay = new Map<number, number>()
  selections.forEach((s) => perDay.set(s.dayOfWeek, (perDay.get(s.dayOfWeek) ?? 0) + 1))
  const counts = [...perDay.values()]
  return [
    ...(minimumShifts != null ? [{ ok: selections.length >= minimumShifts, label: `Tối thiểu ${minimumShifts} ca mỗi tuần`, value: `${selections.length}/${minimumShifts}` }] : []),
    { ok: perDay.size >= rules.minimumDays, label: `Rảnh ít nhất ${rules.minimumDays} ngày`, value: `${perDay.size}/${rules.minimumDays}` },
    { ok: perDay.size > 0 && counts.every((n) => n >= rules.minimumPerSelectedDay), label: `Mỗi ngày đã chọn từ ${rules.minimumPerSelectedDay} ca`, value: perDay.size ? `${Math.min(...counts)} ca` : '—' },
    { ok: counts.every((n) => n <= rules.maximumPerDay), label: `Không quá ${rules.maximumPerDay} ca mỗi ngày`, value: `${Math.max(0, ...counts)} ca` },
  ]
}
const DEFAULT_RULES = { minimumDays: 5, minimumPerSelectedDay: 2, maximumPerDay: 4 }
type AvailRules = { minimumDays: number; minimumPerSelectedDay: number; maximumPerDay: number }
function AvailabilityGrid({ sub, minimumShifts, rules = DEFAULT_RULES }: { sub: Submission; minimumShifts?: number; rules?: AvailRules }) {
  const selections = sub.selections
  const set = new Set(selections.map((s) => `${s.dayOfWeek}-${s.shiftCode}`))
  const perDay = new Map<number, number>()
  selections.forEach((s) => perDay.set(s.dayOfWeek, (perDay.get(s.dayOfWeek) ?? 0) + 1))
  const checks = availChecks(selections, minimumShifts, rules)
  return (
    <div className="avail-review">
      <div className="card card-pad">
        <div className="shift-grid is-readonly" role="group" aria-label="Lịch rảnh đã chọn">
          <div className="shift-grid-head" />
          {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="shift-grid-head">{DAY_SHORT[d]}</div>)}
          {SHIFTS.map((s) => (
            <div key={s.code} style={{ display: 'contents' }}>
              <div className="shift-label"><b>{s.code}</b><span>{s.startTime}–{s.endTime}</span></div>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const on = set.has(`${d}-${s.code}`)
                return <span key={d} className="shift-cell" aria-pressed={on} aria-label={`${DAY_NAMES[d]} ${s.startTime}: ${on ? 'rảnh' : 'không chọn'}`} />
              })}
            </div>
          ))}
        </div>
        <div className="shift-legend"><span><i className="is-on" />Rảnh</span><span><i />Không chọn</span></div>
      </div>
      <aside className="stack" style={{ ['--gap' as string]: '16px' }} aria-label="Tóm tắt lịch rảnh">
        <div className="card booking-fee">
          <span className="muted small">Ca rảnh mỗi tuần</span>
          <b className="booking-price tabular">{selections.length}{minimumShifts != null && <small className="booking-price-sub">/{minimumShifts}</small>}</b>
        </div>
        <div className="card rule-check"><div className="rule-check-head"><b>Quy tắc</b><span className={checks.every((c) => c.ok) ? 'is-ok' : 'is-fail'}>Đạt {checks.filter((c) => c.ok).length}/{checks.length}</span></div><ul>{checks.map((c) => <li key={c.label} className={c.ok ? 'is-ok' : 'is-fail'}><span className="rule-check-icon">{c.ok ? <Check /> : <X />}</span><span className="rule-check-label">{c.label}</span><span className="rule-check-value">{c.value}</span></li>)}</ul></div>
        <div className="card card-body stack">
          <div className="stack" style={{ ['--gap' as string]: '10px' }}>
            <div className="row-between small"><span className="muted">Số ngày rảnh</span><b className="tabular">{perDay.size}</b></div>
            <div className="row-between small"><span className="muted">Nhiều nhất / ngày</span><b className="tabular">{Math.max(0, ...perDay.values())} ca</b></div>
            <div className="row-between small"><span className="muted">Lần gửi</span><b className="tabular">{sub.revision}</b></div>
            {sub.submittedAt && <div className="row-between small"><span className="muted">Gửi lúc</span><b>{dateTime(sub.submittedAt)}</b></div>}
          </div>
          {sub.rejectionReason && <p className="assess-comment is-reject"><b>Lý do từ chối:</b> {sub.rejectionReason}</p>}
        </div>
      </aside>
    </div>
  )
}

/* ============================== Session coaches ============================== */
type CoachRef = { id: number; displayName: string } | null
type SessionCoach = { id: number; startsAt: string; endsAt: string; status: string; room?: { name: string }; class: { id: number; name: string; sport?: { name: string } }; classCoach: CoachRef; actualCoach: CoachRef; replacedCoach: CoachRef; coachAbsent: boolean; reason?: string | null; changedAt?: string | null; changedBy?: { displayName: string } | null; canChange: boolean; lockReason?: string | null }

export function ManagerSessionCoaches() {
  const [from, setFrom] = useState(isoDay())
  const [changedOnly, setChangedOnly] = useState(false)
  const [q, setQ] = useState('')
  const kw = q.trim().toLowerCase()
  const match = (r: SessionCoach) => !kw || [r.class.name, r.class.sport?.name, r.room?.name, r.actualCoach?.displayName, r.classCoach?.displayName].some((v) => v?.toLowerCase().includes(kw))
  const [to, setTo] = useState(() => isoDay(addDays(new Date(), 13)))
  const query = useApi<{ items: SessionCoach[] }>('/session-coaches', { from, to, changedOnly: changedOnly ? 'true' : undefined })
  const [target, setTarget] = useState<SessionCoach | null>(null)
  const [revert, setRevert] = useState<SessionCoach | null>(null)
  const [detail, setDetail] = useState<SessionCoach | null>(null)
  const undo = useAction((id: number) => api.delete(`/session-coaches/${id}/substitute`), { success: 'Đã trả lại HLV chính', invalidate: ['/session-coaches'], onSuccess: () => setRevert(null) })
  return (
    <>
      <PageHeader title="Điều phối dạy thay" subtitle="Giao HLV dạy thay khi HLV chính vắng hoặc khi trung tâm cần đổi người." />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Tìm theo lớp, môn, phòng hoặc HLV…" />
          <FilterMenu active={from !== isoDay() || to !== isoDay(addDays(new Date(), 13)) ? 1 : 0} onReset={() => { setFrom(isoDay()); setTo(isoDay(addDays(new Date(), 13))) }}>
            <FilterField label="Từ ngày"><input className="input" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} aria-label="Từ ngày" /></FilterField>
            <FilterField label="Đến ngày"><input className="input" type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} aria-label="Đến ngày" /></FilterField>
          </FilterMenu>
          <button type="button" className={`btn btn-secondary filter-menu-btn${changedOnly ? ' is-active' : ''}`} aria-pressed={changedOnly} onClick={() => setChangedOnly(!changedOnly)}><Repeat2 />Chỉ buổi đã đổi HLV</button>
        </div>
        <QueryState query={query} isEmpty={(d) => !d.items.filter(match).length} empty={<Empty title={kw ? 'Không có buổi phù hợp' : 'Không có buổi học trong khoảng này'}>{kw ? 'Thử từ khóa khác.' : undefined}</Empty>}>
          {(d) => <DataTable rows={d.items.filter(match)} rowKey={(r) => r.id} columns={[
            { key: 't', header: 'Buổi', render: (r) => <div><b>{DAY_SHORT[new Date(r.startsAt).getDay()]} {date(r.startsAt)}</b><div className="xs muted">{time(r.startsAt)}–{time(r.endsAt)} · {r.room?.name}</div></div> },
            { key: 'c', header: 'Lớp', render: (r) => <div><b>{r.class.name}</b><div className="xs muted">{r.class.sport?.name}</div></div> },
            { key: 'h', header: 'HLV dạy', render: (r) => r.actualCoach ? <b className="nowrap">{r.actualCoach.displayName}</b> : '—' },
            { key: 'rp', header: 'Thay cho', render: (r) => r.replacedCoach && r.classCoach ? <div className="nowrap"><b>{r.classCoach.displayName}</b><div className="xs text-orange">{r.coachAbsent ? 'HLV chính vắng' : 'Trung tâm đổi'}</div></div> : <span className="muted">—</span> },
            { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
            { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <div className="row" style={{ justifyContent: 'flex-end' }}>{(r.replacedCoach || r.coachAbsent) && <Button size="sm" variant="secondary" onClick={() => setDetail(r)}><Eye />Xem chi tiết</Button>}{r.canChange ? <>{r.replacedCoach && <Button size="sm" variant="secondary" onClick={() => setRevert(r)}><Undo2 />Trả lại</Button>}<Button size="sm" variant="secondary" onClick={() => setTarget(r)}><Repeat2 />Dạy thay</Button></> : r.status === 'CANCELLED' ? null : <span className="xs muted">{r.lockReason ?? 'Đã khóa'}</span>}</div> },
          ]} />}
        </QueryState>
      </Card>
      {target && <SubstituteModal session={target} onClose={() => setTarget(null)} />}
      <ConfirmDialog open={!!revert} onClose={() => setRevert(null)} title="Trả lại HLV chính?" message={revert ? `${revert.class.name} · ${dateTime(revert.startsAt)}` : ''} confirmLabel="Trả lại" loading={undo.isPending} onConfirm={() => revert && undo.mutate(revert.id)} />
      <Modal open={!!detail} onClose={() => setDetail(null)} title="Chi tiết đổi HLV" description={detail ? `${detail.class.name} · ${DAY_SHORT[new Date(detail.startsAt).getDay()]} ${date(detail.startsAt)} · ${time(detail.startsAt)}–${time(detail.endsAt)}` : undefined}
        footer={<Button variant="secondary" onClick={() => setDetail(null)}>Đóng</Button>}>
        {detail && <div className="confirm-summary"><Kv items={[
          ['HLV dạy', detail.actualCoach?.displayName ?? '—'],
          ['Thay cho', detail.classCoach?.displayName ?? '—'],
          ['Hình thức', detail.coachAbsent ? 'HLV chính vắng' : 'Trung tâm đổi'],
          ['Lý do', detail.reason || '—'],
          ['Người thực hiện', detail.changedBy?.displayName ?? '—'],
          ['Thời điểm', detail.changedAt ? dateTime(detail.changedAt) : '—'],
        ]} /></div>}
      </Modal>
    </>
  )
}

function SubstituteModal({ session, onClose }: { session: SessionCoach; onClose: () => void }) {
  const cands = useApi<{ items: { id: number; displayName: string; available: boolean }[] }>(`/session-coaches/${session.id}/candidates`)
  const [coachId, setCoachId] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [absent, setAbsent] = useState(true)
  const save = useAction(() => api.put(`/session-coaches/${session.id}/substitute`, { coachId, reason: reason.trim(), coachAbsent: absent }), { success: 'Đã giao người dạy thay. Học viên và HLV sẽ được thông báo.', invalidate: ['/session-coaches'], onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title="Giao HLV dạy thay" description={`${session.class.name} · ${dateTime(session.startsAt)}`} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button disabled={!coachId || reason.trim().length < 3} loading={save.isPending} onClick={() => save.mutate()}>Xác nhận</Button></>}>
      <div className="stack">
        <QueryState query={cands} isEmpty={(d) => !d.items.length} empty={<Alert tone="warn">Không có HLV nào cùng chuyên môn đang hoạt động.</Alert>}>
          {(d) => (
            <div className="form-grid">
              <Select label="HLV dạy thay" required placeholder="Chọn HLV" value={coachId ?? ''} onChange={(e) => setCoachId(e.target.value ? Number(e.target.value) : null)} options={[...d.items].sort((x, y) => Number(y.available) - Number(x.available)).map((c) => ({ value: c.id, label: c.available ? c.displayName : `${c.displayName} (trùng lịch)`, disabled: !c.available }))} />
              <Select label="Nguyên nhân" value={absent ? 'ABSENT' : 'CENTER'} onChange={(e) => setAbsent(e.target.value === 'ABSENT')} hint={absent ? 'Trừ buổi vắng vào lương HLV chính.' : 'Không ảnh hưởng lương HLV chính.'} options={[{ value: 'ABSENT', label: 'HLV chính vắng' }, { value: 'CENTER', label: 'Trung tâm chủ động đổi' }]} />
            </div>
          )}
        </QueryState>
        <Textarea label="Lý do" required placeholder="VD: HLV chính ốm, đã báo trước 1 ngày" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  )
}

/* ============================== Absences ============================== */
type GroupAbsence = { id: number; reason: string; status: string; requestedAt: string; reviewReason?: string | null; makeupSessionId?: number | null; coachId: number; coach: { user: { displayName: string } }; session: { id: number; startsAt: string; endsAt: string; roomId: number; groupClass: { name: string; sportId: number } }; makeupSession?: { startsAt: string } | null }
type PrivateAbsence = { id: number; reason: string; status: string; requestedAt: string; reviewReason?: string | null; coachId: number; sessionDate: string; originalStartsAt: string; originalEndsAt: string; makeupStartsAt?: string | null; coach: { user: { displayName: string } }; schedule: { roomId: number; enrollment: { privateCourse?: { name: string }; member?: { user?: { displayName: string } } } } }

export function ManagerAbsences() {
  const [kind, setKind] = useState<'group' | 'private'>('group')
  const [status, setStatus] = useState('PENDING')
  const group = useApi<{ items: GroupAbsence[] }>('/coach-absences', { status: status || undefined })
  const priv = useApi<{ items: PrivateAbsence[] }>('/coach-absences/private')
  const [review, setReview] = useState<{ id: number; approve: boolean } | null>(null)
  const [absDetail, setAbsDetail] = useState<{ coach: string; title: string; member?: string; startsAt: string; reason: string; reviewReason?: string | null } | null>(null)
  const [makeup, setMakeup] = useState<{ id: number; coachId: number; roomId: number; startsAt: string; endsAt: string; title: string } | null>(null)
  const base = kind === 'group' ? '/coach-absences' : '/coach-absences/private'
  const act = useAction(({ id, approve, reason }: { id: number; approve: boolean; reason?: string }) => api.post(`${base}/${id}/review`, { approve, ...(reason ? { reason } : {}) }), { success: 'Đã xử lý yêu cầu báo nghỉ', invalidate: ['/coach-absences'], onSuccess: () => setReview(null) })
  const [q, setQ] = useState('')
  const kw = q.trim().toLowerCase()
  const has = (...vals: (string | null | undefined)[]) => !kw || vals.some((v) => v?.toLowerCase().includes(kw))
  const privItems = (priv.data?.items ?? []).filter((a) => !status || a.status === status)
  const groupList = (group.data?.items ?? []).filter((a) => has(a.coach.user.displayName, a.session.groupClass.name, a.reason))
  const privList = privItems.filter((a) => has(a.coach.user.displayName, a.schedule.enrollment.privateCourse?.name, a.schedule.enrollment.member?.user?.displayName, a.reason))
  const when = (iso: string) => <div className="nowrap"><b>{time(iso)}</b><div className="xs muted">{DAY_SHORT[new Date(iso).getDay()]}, {date(iso)}</div></div>
  const statusCell = (st: string, makeup?: string | null) => <div className="stack" style={{ ['--gap' as string]: '4px', alignItems: 'flex-start' }}><StatusChip status={st} />{makeup && <span className="xs muted nowrap">Bù {time(makeup)} · {date(makeup)}</span>}</div>
  return (
    <>
      <PageHeader title="Báo nghỉ của HLV" subtitle="Duyệt yêu cầu nghỉ, hủy buổi và xếp buổi bù cho học viên." />
      <div style={{ marginBottom: 16 }}><Tabs value={kind} onChange={(v) => setKind(v as typeof kind)} items={[{ value: 'group', label: 'Lớp nhóm', count: group.data?.items.length }, { value: 'private', label: 'Khóa 1–1', count: privItems.length }]} /></div>
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder={kind === 'group' ? 'Tìm theo HLV, lớp hoặc lý do…' : 'Tìm theo HLV, khóa, học viên hoặc lý do…'} />
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Trạng thái"><option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt</option><option value="REJECTED">Từ chối</option><option value="">Mọi trạng thái</option></select>
        </div>
        {kind === 'group' ? (
          <QueryState query={group} isEmpty={() => !groupList.length} empty={<Empty icon={<UserX />} title="Không có yêu cầu báo nghỉ" />}>
            {() => <DataTable rows={groupList} rowKey={(r) => r.id} columns={[
              { key: 'c', header: 'HLV', render: (r) => <b className="nowrap">{r.coach.user.displayName}</b> },
              { key: 's', header: 'Lớp', render: (r) => <b>{r.session.groupClass.name}</b> },
              { key: 't', header: 'Buổi nghỉ', render: (r) => when(r.session.startsAt) },
              { key: 'r', header: 'Lý do', render: (r) => <span className="small">{r.reason}</span> },
              { key: 'st', header: 'Trạng thái', render: (r) => statusCell(r.status, r.makeupSession?.startsAt) },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => r.status === 'PENDING' ? <div className="row"><Button size="sm" variant="secondary" onClick={() => setReview({ id: r.id, approve: false })}><X />Từ chối</Button><Button size="sm" onClick={() => setReview({ id: r.id, approve: true })}><Check />Duyệt</Button></div>
                : r.status === 'APPROVED' && !r.makeupSessionId ? <Button size="sm" variant="secondary" onClick={() => setMakeup({ id: r.id, coachId: r.coachId, roomId: r.session.roomId, startsAt: r.session.startsAt, endsAt: r.session.endsAt, title: r.session.groupClass.name })}><CalendarCheck />Xếp bù</Button> : r.status === 'REJECTED' ? <Button size="sm" variant="secondary" onClick={() => setAbsDetail({ coach: r.coach.user.displayName, title: r.session.groupClass.name, startsAt: r.session.startsAt, reason: r.reason, reviewReason: r.reviewReason })}><Eye />Xem chi tiết</Button> : null },
            ]} />}
          </QueryState>
        ) : (
          <QueryState query={priv} isEmpty={() => !privList.length} empty={<Empty icon={<UserX />} title="Không có yêu cầu báo nghỉ" />}>
            {() => <DataTable rows={privList} rowKey={(r) => r.id} columns={[
              { key: 'c', header: 'HLV', render: (r) => <b className="nowrap">{r.coach.user.displayName}</b> },
              { key: 's', header: 'Khóa 1–1', render: (r) => <div><b>{r.schedule.enrollment.privateCourse?.name ?? 'Khóa 1–1'}</b>{r.schedule.enrollment.member?.user && <div className="xs muted">Học viên {r.schedule.enrollment.member.user.displayName}</div>}</div> },
              { key: 't', header: 'Buổi nghỉ', render: (r) => when(r.originalStartsAt) },
              { key: 'r', header: 'Lý do', render: (r) => <span className="small">{r.reason}</span> },
              { key: 'st', header: 'Trạng thái', render: (r) => statusCell(r.status, r.makeupStartsAt) },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => r.status === 'PENDING' ? <div className="row"><Button size="sm" variant="secondary" onClick={() => setReview({ id: r.id, approve: false })}><X />Từ chối</Button><Button size="sm" onClick={() => setReview({ id: r.id, approve: true })}><Check />Duyệt</Button></div>
                : r.status === 'APPROVED' && !r.makeupStartsAt ? <Button size="sm" variant="secondary" onClick={() => setMakeup({ id: r.id, coachId: r.coachId, roomId: r.schedule.roomId, startsAt: r.originalStartsAt, endsAt: r.originalEndsAt, title: r.schedule.enrollment.privateCourse?.name ?? 'Buổi 1–1' })}><CalendarCheck />Xếp bù</Button> : r.status === 'REJECTED' ? <Button size="sm" variant="secondary" onClick={() => setAbsDetail({ coach: r.coach.user.displayName, title: r.schedule.enrollment.privateCourse?.name ?? 'Khóa 1–1', member: r.schedule.enrollment.member?.user?.displayName, startsAt: r.originalStartsAt, reason: r.reason, reviewReason: r.reviewReason })}><Eye />Xem chi tiết</Button> : null },
            ]} />}
          </QueryState>
        )}
      </Card>
      <ConfirmDialog open={!!review} onClose={() => setReview(null)} tone={review?.approve ? 'primary' : 'danger'}
        title={review?.approve ? 'Duyệt báo nghỉ?' : 'Từ chối báo nghỉ?'} message={review?.approve ? 'Buổi học sẽ bị hủy và học viên được thông báo. Bạn có thể xếp buổi bù ngay sau đó.' : 'HLV vẫn phải dạy buổi này.'}
        confirmLabel={review?.approve ? 'Duyệt' : 'Từ chối'} reason={review?.approve ? undefined : { label: 'Lý do', min: 3 }} loading={act.isPending}
        onConfirm={(reason) => review && act.mutate({ id: review.id, approve: review.approve, reason })} />
      {makeup && <MakeupModal base={base} target={makeup} onClose={() => setMakeup(null)} />}
      <Modal open={!!absDetail} onClose={() => setAbsDetail(null)} title={<span className="row" style={{ ['--gap' as string]: '10px' }}>Yêu cầu nghỉ bị từ chối<StatusChip status="REJECTED" /></span>} description={absDetail?.coach}
        footer={<Button variant="secondary" onClick={() => setAbsDetail(null)}>Đóng</Button>}>
        {absDetail && <div className="confirm-summary"><Kv items={[
          [absDetail.member ? 'Khóa 1–1' : 'Lớp', absDetail.title],
          ...(absDetail.member ? [['Học viên', absDetail.member] as [string, string]] : []),
          ['Buổi nghỉ', `${DAY_SHORT[new Date(absDetail.startsAt).getDay()]}, ${date(absDetail.startsAt)} · ${time(absDetail.startsAt)}`],
          ['Lý do HLV', absDetail.reason],
          ['Lý do từ chối', absDetail.reviewReason || '—'],
        ]} /></div>}
      </Modal>
    </>
  )
}

function MakeupModal({ base, target, onClose }: { base: string; target: { id: number; coachId: number; roomId: number; startsAt: string; endsAt: string; title: string }; onClose: () => void }) {
  const rooms = useRooms()
  const duration = new Date(target.endsAt).getTime() - new Date(target.startsAt).getTime()
  const [startsAt, setStartsAt] = useState(isoToLocal(new Date(new Date(target.startsAt).getTime() + 7 * 86400000).toISOString()))
  const [roomId, setRoomId] = useState(String(target.roomId))
  const save = useAction(() => { const s = new Date(startsAt); return api.post(`${base}/${target.id}/makeup`, { coachId: target.coachId, roomId: Number(roomId), startsAt: s.toISOString(), endsAt: new Date(s.getTime() + duration).toISOString() }) }, { success: 'Đã xếp buổi bù', invalidate: ['/coach-absences'], onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title="Xếp buổi bù" description={`${target.title} · buổi gốc ${dateTime(target.startsAt)} (${Math.round(duration / 60000)} phút)`} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} disabled={!startsAt} onClick={() => save.mutate()}>Tạo buổi bù</Button></>}>
      <div className="form-grid">
        <Input label="Bắt đầu" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        <Select label="Phòng" value={roomId} onChange={(e) => setRoomId(e.target.value)} options={(rooms.data ?? []).filter((r) => r.status === 'AVAILABLE').map((r) => ({ value: r.id, label: r.name }))} />
      </div>
    </Modal>
  )
}

/* ============================== Staff shifts ============================== */
type Shift = { id: number; staffId: number; startsAt: string; endsAt: string; status: string; note?: string | null; clockInAt?: string | null; clockOutAt?: string | null; staff: { id: number; displayName: string; staffCode?: string | null }; lateMinutes: number; earlyLeaveMinutes: number; workedMinutes: number | null; attendance: string; editable: boolean; pendingAdjustment?: unknown }
type Adjustment = { id: number; clockInAt?: string | null; clockOutAt?: string | null; oldClockInAt?: string | null; oldClockOutAt?: string | null; reason: string; status: string; createdAt: string; reviewNote?: string | null; reviewedAt?: string | null; reviewedBy?: { displayName: string } | null; requestedBy: { displayName: string }; shift: { startsAt: string; endsAt: string } }

const ATTENDANCE: Record<string, [string, 'lime' | 'orange' | 'red' | 'gray' | 'blue' | 'sky']> = { UPCOMING: ['Sắp tới', 'blue'], WORKING: ['Đang làm', 'sky'], COMPLETED: ['Hoàn thành', 'lime'], NOT_CLOCKED_IN: ['Chưa vào ca', 'orange'], ABSENT: ['Vắng', 'red'], MISSING_CLOCK_OUT: ['Thiếu giờ ra', 'orange'], CANCELLED: ['Đã hủy', 'gray'] }


export function ManagerShifts() {
  const [tab, setTab] = useState<'board' | 'adjust'>('board')
  const [start, setStart] = useState(() => weekStart(new Date()))
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start])
  const query = useApi<{ items: Shift[] }>('/staff-shifts', { from: isoDay(days[0]), to: isoDay(days[6]) })
  const [adjStatus, setAdjStatus] = useState('PENDING')
  const pendingAdj = useApi<{ items: Adjustment[] }>('/staff-shifts/adjustments', { status: 'PENDING' })
  const adjustments = useApi<{ items: Adjustment[] }>('/staff-shifts/adjustments', { status: adjStatus })
  const [adjDetail, setAdjDetail] = useState<Adjustment | null>(null)
  const [adjQ, setAdjQ] = useState('')
  const adjKw = adjQ.trim().toLowerCase()
  const adjMatch = (r: Adjustment) => !adjKw || [r.requestedBy.displayName, r.reason, r.reviewNote].some((v) => v?.toLowerCase().includes(adjKw))
  const [edit, setEdit] = useState<Shift | 'new' | null>(null)
  const [cancel, setCancel] = useState<Shift | null>(null)
  const [reject, setReject] = useState<Adjustment | null>(null)
  const doCancel = useAction(({ id, reason }: { id: number; reason: string }) => api.post(`/staff-shifts/${id}/cancel`, { reason }), { success: 'Đã hủy ca', invalidate: ['/staff-shifts'], onSuccess: () => setCancel(null) })
  const approve = useAction((id: number) => api.post(`/staff-shifts/adjustments/${id}/approve`, {}), { success: 'Đã duyệt sửa công', invalidate: ['/staff-shifts'] })
  const doReject = useAction(({ id, note }: { id: number; note: string }) => api.post(`/staff-shifts/adjustments/${id}/reject`, { note }), { success: 'Đã từ chối', invalidate: ['/staff-shifts'], onSuccess: () => setReject(null) })
  return (
    <>
      <PageHeader title="Ca làm lễ tân" subtitle="Xếp ca, theo dõi chấm công và duyệt yêu cầu sửa công." actions={<Button onClick={() => setEdit('new')}><Plus />Thêm ca</Button>} />
      <div className="row-between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <Tabs value={tab} onChange={setTab} items={[{ value: 'board', label: 'Lịch ca' }, { value: 'adjust', label: 'Yêu cầu sửa công', count: pendingAdj.data?.items?.length }]} />
      </div>
      {tab === 'board' ? (
        <>
        <WeekToolbar start={start} onChange={setStart} note={query.data ? `${query.data.items.length} ca làm` : undefined} />
        <QueryState query={query}>
          {(d) => <WeekGrid days={days} items={d.items.map((s): WeekItem => ({
            id: s.id, startsAt: s.startsAt, endsAt: s.endsAt, state: SHIFT_WEEK_STATE[s.attendance] ?? 'is-upcoming',
            title: s.staff.displayName, meta: s.note || `Vào ${s.clockInAt ? time(s.clockInAt) : '—'} · Ra ${s.clockOutAt ? time(s.clockOutAt) : '—'}`,
            status: `${ATTENDANCE[s.attendance]?.[0] ?? s.attendance}${s.lateMinutes ? ` · trễ ${s.lateMinutes}′` : ''}${s.earlyLeaveMinutes ? ` · sớm ${s.earlyLeaveMinutes}′` : ''}`,
            tag: s.pendingAdjustment ? 'Sửa công' : undefined,
            onClick: s.editable ? () => setEdit(s) : undefined,
            actions: s.editable ? <><button type="button" onClick={() => setEdit(s)} aria-label={`Sửa ca ${s.staff.displayName}`} title="Sửa ca"><Pencil /></button><button type="button" className="is-danger" onClick={() => setCancel(s)} aria-label={`Hủy ca ${s.staff.displayName}`} title="Hủy ca"><X /></button></> : undefined,
          }))} />}
        </QueryState>
        </>
      ) : (
        <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={adjQ} onChange={setAdjQ} placeholder="Tìm theo nhân sự hoặc lý do…" />
          <select className="select" value={adjStatus} onChange={(e) => setAdjStatus(e.target.value)} aria-label="Lọc trạng thái"><option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt</option><option value="REJECTED">Từ chối</option></select>
        </div>
        <QueryState query={adjustments} isEmpty={(d) => !d.items.filter(adjMatch).length} empty={<Empty icon={<FileCheck2 />} title="Không có yêu cầu sửa công" />}>
          {(d) => {
            const change = (oldAt?: string | null, newAt?: string | null) => <span className="adj-change nowrap">{oldAt ? time(oldAt) : '—'}<ArrowRight />{newAt ? <b>{time(newAt)}</b> : '—'}</span>
            return (
                <DataTable rows={d.items.filter(adjMatch)} rowKey={(r) => r.id} columns={[
                  { key: 'p', header: 'Nhân sự', render: (r) => <div className="nowrap"><b>{r.requestedBy.displayName}</b><div className="xs muted">Ca {date(r.shift.startsAt)} · {time(r.shift.startsAt)}–{time(r.shift.endsAt)}</div></div> },
                  { key: 'i', header: 'Giờ vào', render: (r) => r.clockInAt ? change(r.oldClockInAt, r.clockInAt) : <span className="muted">—</span> },
                  { key: 'o', header: 'Giờ ra', render: (r) => r.clockOutAt ? change(r.oldClockOutAt, r.clockOutAt) : <span className="muted">—</span> },
                  { key: 'r', header: 'Lý do', render: (r) => <span className="small">{r.reason}</span> },
                  ...(adjStatus === 'PENDING' ? [] : [{ key: 's', header: 'Trạng thái', render: (r: Adjustment) => <StatusChip status={r.status} /> }]),
                  { key: 't', header: 'Gửi lúc', render: (r) => <div className="nowrap"><b>{time(r.createdAt)}</b><div className="xs muted">{date(r.createdAt)}</div></div> },
                  { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => r.status === 'REJECTED' ? <Button size="sm" variant="secondary" onClick={() => setAdjDetail(r)}><Eye />Xem chi tiết</Button> : r.status !== 'PENDING' ? null : <div className="row" style={{ flexWrap: 'nowrap' }}><Button size="sm" variant="secondary" onClick={() => setReject(r)}><X />Từ chối</Button><Button size="sm" loading={approve.isPending && approve.variables === r.id} onClick={() => approve.mutate(r.id)}><Check />Duyệt</Button></div> },
                ]} />
            )
          }}
        </QueryState>
        </Card>
      )}
      {edit && <ShiftForm shift={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={!!cancel} onClose={() => setCancel(null)} tone="danger" title="Hủy ca làm?" message={cancel ? `${cancel.staff.displayName} · ${dateTime(cancel.startsAt)}` : ''} confirmLabel="Hủy ca" reason={{ label: 'Lý do', min: 3 }} loading={doCancel.isPending} onConfirm={(reason) => cancel && doCancel.mutate({ id: cancel.id, reason: reason ?? '' })} />
      <Modal open={!!adjDetail} onClose={() => setAdjDetail(null)} title={<span className="row" style={{ ['--gap' as string]: '10px' }}>Yêu cầu sửa công bị từ chối<StatusChip status="REJECTED" /></span>} description={adjDetail?.requestedBy.displayName}
        footer={<Button variant="secondary" onClick={() => setAdjDetail(null)}>Đóng</Button>}>
        {adjDetail && <div className="confirm-summary"><Kv items={[
          ['Ca làm', `${date(adjDetail.shift.startsAt)} · ${time(adjDetail.shift.startsAt)}–${time(adjDetail.shift.endsAt)}`],
          ['Giờ vào', adjDetail.clockInAt ? `${adjDetail.oldClockInAt ? time(adjDetail.oldClockInAt) : '—'} → ${time(adjDetail.clockInAt)}` : '—'],
          ['Giờ ra', adjDetail.clockOutAt ? `${adjDetail.oldClockOutAt ? time(adjDetail.oldClockOutAt) : '—'} → ${time(adjDetail.clockOutAt)}` : '—'],
          ['Lý do lễ tân', adjDetail.reason],
          ['Lý do từ chối', adjDetail.reviewNote || '—'],
          ['Người duyệt', adjDetail.reviewedBy?.displayName ?? '—'],
          ['Thời điểm', adjDetail.reviewedAt ? dateTime(adjDetail.reviewedAt) : '—'],
        ]} /></div>}
      </Modal>
      <ConfirmDialog open={!!reject} onClose={() => setReject(null)} tone="danger" title="Từ chối sửa công?" confirmLabel="Từ chối" reason={{ label: 'Lý do', min: 3 }} loading={doReject.isPending} onConfirm={(note) => reject && doReject.mutate({ id: reject.id, note: note ?? '' })} />
    </>
  )
}

function ShiftForm({ shift, onClose }: { shift: Shift | null; onClose: () => void }) {
  const staff = useApi<{ items: { id: number; displayName: string; staffCode?: string | null; status: string }[] }>('/staff', { role: 'RECEPTIONIST', pageSize: 100 })
  const [staffId, setStaffId] = useState(shift ? String(shift.staffId) : '')
  const [day, setDay] = useState(shift ? isoDay(new Date(shift.startsAt)) : isoDay(addDays(new Date(), 1)))
  const [startT, setStartT] = useState(shift ? time(shift.startsAt) : '07:00')
  const [endT, setEndT] = useState(shift ? time(shift.endsAt) : '15:00')
  const [note, setNote] = useState(shift?.note ?? '')
  const save = useAction(() => {
    const startsAt = new Date(`${day}T${startT}:00`).toISOString()
    const endsAt = new Date(`${day}T${endT}:00`).toISOString()
    return shift ? api.patch(`/staff-shifts/${shift.id}`, { startsAt, endsAt, note: note.trim() || null }) : api.post('/staff-shifts', { staffId: Number(staffId), startsAt, endsAt, ...(note.trim() ? { note: note.trim() } : {}) })
  }, { success: shift ? 'Đã cập nhật ca' : 'Đã thêm ca', invalidate: ['/staff-shifts'], onSuccess: onClose })
  const valid = (shift || staffId) && day && startT < endT
  return (
    <Modal open onClose={onClose} title={shift ? 'Sửa ca làm' : 'Thêm ca làm'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button disabled={!valid} loading={save.isPending} onClick={() => save.mutate()}>Lưu</Button></>}>
      <div className="stack">
        {!shift && <Select label="Lễ tân" placeholder="Chọn nhân sự" value={staffId} onChange={(e) => setStaffId(e.target.value)} options={(staff.data?.items ?? []).filter((s) => s.status === 'ACTIVE').map((s) => ({ value: s.id, label: `${s.displayName}${s.staffCode ? ` · ${s.staffCode}` : ''}` }))} />}
        <div className="form-grid form-grid-3">
          <Input label="Ngày" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          <Input label="Bắt đầu" type="time" value={startT} onChange={(e) => setStartT(e.target.value)} /><Input label="Kết thúc" type="time" value={endT} onChange={(e) => setEndT(e.target.value)} error={startT >= endT ? 'Phải sau giờ bắt đầu' : undefined} />
        </div>
        <Input label="Ghi chú" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  )
}

/* ============================== Payroll ============================== */
type Period = { id: number; month: string; status: string; createdAt: string; approvedAt?: string | null; _count?: { entries: number } }
type Entry = { id: number; staffId: number; role: string; staffName: string; staffCode?: string | null; baseSalary: string; scheduledUnits: number; absentUnits: number; absenceDeduction: string; makeupCredit: string; allowanceTotal: string; deductionTotal: string; netAmount: string; reviewIssues: string[]; lineItems: { label?: string; name?: string; amount: number | string; kind?: string }[] }

const PAYROLL_STATUS: Record<string, string> = { DRAFT: 'Bản nháp', APPROVED: 'Đã duyệt', LOCKED: 'Đã khóa' }
export function ManagerPayroll() {
  const [month, setMonth] = useState(addMonths(isoMonth(), -1))
  const detail = useApi<Period & { entries: Entry[] }>(`/payroll/periods/${month}`)
  const [entry, setEntry] = useState<Entry | null>(null)
  const [confirm, setConfirm] = useState(false)
  const build = useAction(() => api.post(`/payroll/periods/${month}/build`), { success: 'Đã tính bảng lương', invalidate: ['/payroll/periods'] })
  const approve = useAction(() => api.post(`/payroll/periods/${month}/approve`), { success: 'Đã duyệt bảng lương. Phiếu lương đã gửi tới nhân sự.', invalidate: ['/payroll/periods'], onSuccess: () => setConfirm(false) })
  const p = detail.data && Array.isArray(detail.data.entries) ? detail.data : undefined
  const notFound = (detail.error as { code?: string } | null)?.code === 'PAYROLL_PERIOD_NOT_FOUND'
  const issues = p?.entries.filter((e) => e.reviewIssues?.length).length ?? 0
  const total = p?.entries.reduce((s, e) => s + Number(e.netAmount), 0) ?? 0
  const plus = p?.entries.reduce((s, e) => s + Number(e.allowanceTotal) + Number(e.makeupCredit), 0) ?? 0
  const minus = p?.entries.reduce((s, e) => s + Number(e.deductionTotal) + Number(e.absenceDeduction), 0) ?? 0
  return (
    <>
      <PageHeader title="Bảng lương" subtitle="Tính lương theo ca dạy, ca làm, vắng mặt, dạy bù và phụ cấp. Bảng đã duyệt được khóa." actions={<>
        {(!p || p.status === 'DRAFT') && <Button variant="secondary" loading={build.isPending} onClick={() => build.mutate()}>{p ? <RefreshCw /> : <Calculator />}{p ? 'Tính lại' : 'Lập bảng lương'}</Button>}
        {p?.status === 'DRAFT' && <Button disabled={issues > 0} onClick={() => setConfirm(true)}><Check />Duyệt</Button>}
        {p && <Button variant="secondary" onClick={() => download(`/payroll/periods/${month}/export`, undefined, `bang-luong-${month}.xlsx`)}><Download />Excel</Button>}
      </>} />
      <MonthToolbar month={month} home={addMonths(isoMonth(), -1)} homeLabel="Tháng trước" onChange={setMonth} note={notFound ? 'Chưa lập bảng lương' : p ? `${p.entries.length} nhân sự · ${PAYROLL_STATUS[p.status] ?? p.status}` : undefined} />
      {p && <div className="grid grid-2 stats-h mb-20">
        <Stat icon={<Users />} label="Nhân sự" value={number(p.entries.length)} />
        <Stat icon={<FileCheck2 />} tone="orange" label="Cần kiểm tra" value={number(issues)} />
        <Stat icon={<Plus />} tone="lime" label="Phụ cấp & dạy bù" value={compactMoney(plus)} />
        <Stat icon={<Banknote />} tone="sky" label={<span className="stat-label-stack">Tổng thực lĩnh<span className="xs muted">Sau khấu trừ {compactMoney(minus)}</span></span>} value={compactMoney(total)} />
      </div>}
        <div className="stack">
          {notFound ? (
            <Card><Empty icon={<FileCheck2 />} title={`Chưa có bảng lương ${monthLabel(month)}`} action={<Button loading={build.isPending} onClick={() => build.mutate()}>Lập bảng lương</Button>}>Chỉ lập được sau khi tháng đã kết thúc.</Empty></Card>
          ) : (
            <QueryState query={detail}>
              {(d) => <>
                {issues > 0 && <Alert tone="warn">{issues} nhân sự còn mục cần kiểm tra (ví dụ: ca thiếu giờ ra, sửa công chờ duyệt). Xử lý rồi tính lại trước khi duyệt.</Alert>}
                <Card pad={false}>
                  <DataTable rows={d.entries} rowKey={(r) => r.id} onRowClick={setEntry} columns={[
                    { key: 'n', header: 'Nhân sự', render: (r) => <div className="nowrap"><b>{r.staffName}</b><div className="xs muted">{r.staffCode} · {r.role === 'COACH' ? 'HLV' : 'Lễ tân'}</div></div> },
                    { key: 'b', header: 'Lương CB', render: (r) => <span className="nowrap">{money(r.baseSalary)}</span> },
                    { key: 'u', header: 'Ca', render: (r) => <div className="nowrap">{r.scheduledUnits - r.absentUnits}/{r.scheduledUnits}{r.absentUnits ? <div className="xs text-red">Vắng {r.absentUnits}</div> : null}</div> },
                    { key: 'a', header: 'Phụ cấp/bù', render: (r) => <span className="nowrap text-lime">+{money(Number(r.allowanceTotal) + Number(r.makeupCredit))}</span> },
                    { key: 'd', header: 'Khấu trừ', render: (r) => <span className="nowrap text-red">−{money(Number(r.deductionTotal) + Number(r.absenceDeduction))}</span> },
                    { key: 't', header: 'Thực lĩnh', render: (r) => <div className="nowrap"><b>{money(r.netAmount)}</b>{r.reviewIssues?.length ? <div className="xs text-orange">{r.reviewIssues.length} mục cần kiểm tra</div> : null}</div> },
                  ]} />
                </Card>
              </>}
            </QueryState>
          )}
        </div>
      {entry && (
        <Modal open onClose={() => setEntry(null)} size="lg" title={entry.staffName} description={`${entry.staffCode ?? ''} · ${entry.role === 'COACH' ? 'Huấn luyện viên' : 'Lễ tân'} · ${monthLabel(month)}`} footer={<Button variant="secondary" onClick={() => setEntry(null)}>Đóng</Button>}>
          {(() => {
            const extras = (entry.lineItems ?? []).filter((l) => !/lương cơ bản/i.test(String(l.label ?? l.name ?? '')))
            const rows: { label: ReactNode; sub?: string; amount: number }[] = [
              { label: 'Lương cơ bản', amount: Number(entry.baseSalary) },
              ...(entry.absentUnits ? [{ label: 'Trừ ca vắng', sub: `${entry.absentUnits}/${entry.scheduledUnits} ca`, amount: -Number(entry.absenceDeduction) }] : []),
              ...(Number(entry.makeupCredit) ? [{ label: 'Dạy bù', amount: Number(entry.makeupCredit) }] : []),
              ...(extras.length
                ? extras.map((l) => { const v = Number(l.amount); const neg = v < 0 || l.kind === 'DEDUCTION'; return { label: String(l.label ?? l.name ?? 'Khoản khác'), sub: neg ? 'Khấu trừ định kỳ' : 'Phụ cấp định kỳ', amount: neg ? -Math.abs(v) : Math.abs(v) } })
                : [...(Number(entry.allowanceTotal) ? [{ label: 'Phụ cấp', amount: Number(entry.allowanceTotal) }] : []), ...(Number(entry.deductionTotal) ? [{ label: 'Khấu trừ', amount: -Number(entry.deductionTotal) }] : [])]),
            ]
            return (
              <div className="stack" style={{ ['--gap' as string]: '16px' }}>
                {entry.reviewIssues?.length > 0 && (
                  <section className="adj-box">
                    <div className="adj-box-head"><b>Cần kiểm tra trước khi duyệt</b><Chip tone="orange">{entry.reviewIssues.length} mục</Chip></div>
                    <ul className="pay-lines">
                      {entry.reviewIssues.map((i) => <li key={i}><AlertTriangle className="pay-issue-icon" /><span className="grow">{i}</span></li>)}
                    </ul>
                  </section>
                )}
                <section className="adj-box">
                  <div className="adj-box-head"><b>Bảng tính lương</b></div>
                  <ul className="pay-lines">
                    {rows.map((x, i) => (
                      <li key={i}>
                        <span className="occ-info grow"><span>{x.label}</span>{x.sub && <span className="xs muted">{x.sub}</span>}</span>
                        <b className={`nowrap ${x.amount < 0 ? 'text-red' : i === 0 ? '' : 'text-lime'}`}>{i === 0 ? '' : x.amount < 0 ? '−' : '+'}{money(Math.abs(x.amount))}</b>
                      </li>
                    ))}
                  </ul>
                </section>
                <div className="cash-hero">
                  <span className="cash-hero-copy"><span className="cash-hero-label">Thực lĩnh</span><span className="xs muted">Số ca đã làm: {entry.scheduledUnits - entry.absentUnits}/{entry.scheduledUnits}{entry.absentUnits ? ` · vắng ${entry.absentUnits}` : ''}</span></span>
                  <b className="cash-hero-value">{money(entry.netAmount)}</b>
                </div>
              </div>
            )
          })()}
        </Modal>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title={`Duyệt bảng lương ${monthLabel(month)}?`} message={`Tổng ${money(total)} cho ${p?.entries.length ?? 0} nhân sự. Sau khi duyệt, bảng lương được khóa và không thể tính lại.`} confirmLabel="Duyệt bảng lương" loading={approve.isPending} onConfirm={() => approve.mutate()} />
    </>
  )
}

