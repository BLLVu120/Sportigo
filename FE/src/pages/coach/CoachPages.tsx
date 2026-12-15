import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MemberAttendance } from '../member/MemberAccount'
import { Eye, Save, ArrowLeft, ArrowRight, Check, CalendarCheck, CalendarX2, CalendarDays, CheckCircle2, ChevronDown, ChevronUp, ClipboardCheck, Clock, Dumbbell, MapPin, Pencil, Plus, Repeat2, Send, Trash2, Trophy, UserRound, Users, X, XCircle } from 'lucide-react'
import { Alert, Avatar, Button, Card, Chip, ConfirmDialog, DataTable, Empty, ErrorState, Input, Kv, Loading, Modal, PageHeader, Pagination, Progress, QueryState, SearchInput, Select, Stat, StatusChip, Tabs, Textarea, Note } from '@/components/ui'
import { FilterField, FilterMenu } from '@/components/FilterCard'
import { useAction, useApi, useDebounced } from '@/lib/hooks'
import { api, asList } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { DAY_NAMES, DAY_SHORT, addDays, addMonths, date, dateLong, dateTime, isoDay, isoMonth, monthLabel, time } from '@/lib/format'
import { LEVEL, SHIFTS } from '@/lib/labels'
import { useForm } from '@/lib/form'
import { sportImage } from '@/lib/images'
import { PlanStepInfo } from '../member/MemberAccount'
import { AttendanceModal } from '../shared/AttendanceModal'
import { AssessmentCard, type Assessment } from '../shared/AssessmentCard'
import { PlanAssignCard, PlanStepList, type PlanAssignment } from '../shared/PlanAssignCard'
import { MonthToolbar, WeekGrid, WeekToolbar, weekStart, type WeekItem, type WeekState } from '@/components/WeekGrid'
import { DateTile, EnrollmentCard, EnrollmentHero, OccurrenceChangeDialog, OccurrenceInfo, clock, upcomingOccurrences, type Enrollment, type Occurrence } from '../member/MemberPrivate'

type CoachSession = { id: number; startsAt: string; endsAt: string; status: string; room: { code: string; name: string }; isSubstitute: boolean; class: { id: number; name: string; sport: { name: string } }; confirmedCount: number; markedCount: number; isLocked: boolean }


function useMySessions(from: Date, to: Date) {
  return useApi<CoachSession[]>('/coaches/me/sessions', { from: from.toISOString(), to: to.toISOString() })
}

/* ============================== Dashboard ============================== */
export function CoachDashboard() {
  const { user } = useAuth()
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }, [])
  const sessions = useMySessions(today, addDays(today, 7))
  const members = useApi<{ total: number }>('/coaches/me/members', { pageSize: 1 })
  const enrollments = useApi<Enrollment[]>('/private-courses/enrollments')
  const list = sessions.data ?? []
  const todayList = list.filter((s) => isoDay(new Date(s.startsAt)) === isoDay())
  const needMark = list.filter((s) => !s.isLocked && s.markedCount === 0 && new Date(s.startsAt) <= new Date())
  const activePrivate = (enrollments.data ?? []).filter((e) => e.status === 'ACTIVE')
  const next = list.find((x) => x.status !== 'CANCELLED' && new Date(x.endsAt) > new Date())
  return (
    <div className="stack" style={{ ['--gap' as string]: '24px' }}>
      <section className="welcome">
        <div className="welcome-copy">
          <h1>Chào mừng quay lại, {user?.displayName.split(' ').slice(-1)[0]}!</h1>
          {next ? <p>Buổi dạy tiếp theo: <b>{next.class.name}</b> — {dateLong(next.startsAt)}, {time(next.startsAt)} tại {next.room.name}.</p> : <p>Chưa có buổi dạy nào trong 7 ngày tới.</p>}
        </div>
        <div className="row welcome-actions">
          <Link to="/coach/schedule" className="btn btn-light">Lịch dạy & điểm danh <ArrowRight /></Link>
          <Link to="/coach/private" className="btn btn-outline-light">Khóa 1–1</Link>
        </div>
      </section>

      <div className="grid grid-2 stats-h">
        <Stat icon={<CalendarCheck />} label="Buổi dạy hôm nay" value={todayList.length} />
        <Stat icon={<CalendarDays />} tone="sky" label="Buổi trong 7 ngày" value={list.length} />
        <Stat icon={<Users />} tone="lime" label="Học viên phụ trách" value={members.data?.total ?? '—'} />
        <Stat icon={<Dumbbell />} tone="orange" label="Khóa 1–1 đang dạy" value={activePrivate.length} />
      </div>

      {needMark.length > 0 && (
        <Alert tone="warn" icon={<ClipboardCheck />} className="alert-center">
          <div className="row-between"><span>Có <b>{needMark.length}</b> buổi đã diễn ra chưa điểm danh.</span><Link to="/coach/schedule" className="btn btn-sm btn-primary">Điểm danh ngay</Link></div>
        </Alert>
      )}

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' }}>
        <section className="home-col">
          <div className="home-col-head"><h2 className="card-title">Lịch dạy sắp tới</h2></div>
          <Card pad={false} className="agenda-card">
            <div className="card-body">
              <QueryState query={sessions} isEmpty={(d) => !d.length} empty={<Empty icon={<CalendarDays />} title="Không có buổi dạy trong 7 ngày tới" />}>
                {(d) => <SessionAgenda sessions={d.slice(0, 8)} />}
              </QueryState>
            </div>
            <div className="card-link-foot"><Link to="/coach/schedule" className="link small"><CalendarDays size={15} />Toàn bộ lịch<ArrowRight size={14} /></Link></div>
          </Card>
        </section>
        <section className="home-col">
          <div className="home-col-head"><h2 className="card-title">Khóa 1–1 đang hoạt động</h2>{activePrivate.length > 0 && <Chip tone="blue">{activePrivate.length} khóa</Chip>}</div>
          <Card pad={false} className="agenda-card occ-card">
            {activePrivate.length ? (
              <ol className="occ-list">
                {activePrivate.slice(0, 6).map((e) => (
                  <li key={e.id}>
                    <span className="occ-info"><b><Link to={`/coach/private/${e.id}`} className="link-plain">{e.member?.user?.displayName ?? e.member?.memberCode ?? 'Hội viên'}</Link></b><span className="muted xs">{e.privateCourse.name} · còn {e.remainingSessions}/{e.purchasedSessions} buổi</span></span>
                    <span className="home-progress"><Progress value={e.purchasedSessions - e.remainingSessions} max={e.purchasedSessions} tone="lime" label="Tiến độ" /></span>
                  </li>
                ))}
              </ol>
            ) : <div className="card-body"><Empty icon={<Dumbbell />} title="Chưa có khóa 1–1 nào" /></div>}
            <div className="card-link-foot"><Link to="/coach/private" className="link small"><Dumbbell size={15} />Tất cả khóa 1–1<ArrowRight size={14} /></Link></div>
          </Card>
        </section>
      </div>
    </div>
  )
}

function SessionAgenda({ sessions, onOpen }: { sessions: CoachSession[]; onOpen?: (s: CoachSession) => void }) {
  return (
    <ul className="agenda">
      {sessions.map((s) => (
        <li key={s.id}>
          <div className="agenda-date"><span>{DAY_SHORT[new Date(s.startsAt).getDay()]}</span><b>{new Date(s.startsAt).getDate()}</b></div>
          <div className="agenda-body">
            <div className="agenda-title"><b><Link to={`/coach/classes/${s.class.id}`} className="link-plain">{s.class.name}</Link></b>{s.isSubstitute && <Chip tone="orange">Dạy thay</Chip>}</div>
            <span className="muted small agenda-meta"><span><Clock size={13} />{time(s.startsAt)}–{time(s.endsAt)}</span><span><MapPin size={13} />{s.room.name}</span><span><Users size={13} />{s.confirmedCount} học viên</span></span>
          </div>
          {s.status === 'CANCELLED' ? <Chip tone="gray">Đã hủy</Chip> : s.markedCount > 0 ? <Chip tone="lime" dot>Đã điểm danh</Chip> : onOpen ? <Button size="sm" variant={s.isLocked ? 'ghost' : 'primary'} disabled={s.isLocked} onClick={() => onOpen(s)}>{s.isLocked ? 'Chưa mở' : 'Điểm danh'}</Button> : null}
        </li>
      ))}
    </ul>
  )
}

/* ============================== Schedule + attendance ============================== */

export function CoachSchedule() {
  const [start, setStart] = useState(() => weekStart(new Date()))
  const end = addDays(start, 7)
  const sessions = useMySessions(start, end)
  const [open, setOpen] = useState<CoachSession | null>(null)
  const [absence, setAbsence] = useState<CoachSession | null>(null)
  const requestAbsence = useAction((input: { sessionId: number; reason: string }) => api.post('/coach-absences/me', input), { success: 'Đã gửi yêu cầu nghỉ dạy', invalidate: ['/coach-absences'], onSuccess: () => setAbsence(null) })
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'history' ? 'history' : 'schedule'
  return (
    <>
      <PageHeader title="Lịch dạy & điểm danh" subtitle={tab === 'history' ? 'Kết quả điểm danh học viên trong các lớp nhóm bạn phụ trách.' : 'Điểm danh mở khi buổi học bắt đầu và có thể chỉnh sửa trong 24 giờ sau khi kết thúc.'} />
      <div style={{ marginBottom: 20 }}><Tabs value={tab} onChange={(v) => setParams(v === 'history' ? { tab: 'history' } : {}, { replace: true })} items={[{ value: 'schedule', label: 'Lịch dạy' }, { value: 'history', label: 'Lịch sử điểm danh' }]} /></div>
      {tab === 'history' ? <MemberAttendance view="coach" embedded /> : <>
      <WeekToolbar start={start} onChange={setStart} note={sessions.data ? `${sessions.data.filter((s) => s.status !== 'CANCELLED').length} buổi dạy` : undefined} />
      <QueryState query={sessions}>
        {(list) => <CoachWeek days={days} sessions={list} onOpen={setOpen} onAbsence={setAbsence} />}
      </QueryState>
      </>}
      {open && <AttendanceModal session={open} onClose={() => setOpen(null)} />}
      <ConfirmDialog open={!!absence} onClose={() => setAbsence(null)} title="Xin nghỉ buổi dạy" message={absence ? `${absence.class.name} · ${dateTime(absence.startsAt)}. Quản lý sẽ duyệt và sắp xếp HLV dạy thay.` : ''}
        confirmLabel="Gửi yêu cầu" loading={requestAbsence.isPending} reason={{ label: 'Lý do', min: 3 }} onConfirm={(reason) => absence && requestAbsence.mutate({ sessionId: absence.id, reason })} />
    </>
  )
}

function CoachWeek({ days, sessions, onOpen, onAbsence }: { days: Date[]; sessions: CoachSession[]; onOpen: (s: CoachSession) => void; onAbsence: (s: CoachSession) => void }) {
  const now = new Date()
  const items: WeekItem[] = sessions.map((s) => {
    const past = new Date(s.endsAt) < now, started = new Date(s.startsAt) <= now
    const state: WeekState = s.status === 'CANCELLED' ? 'is-cancelled' : s.markedCount > 0 ? 'is-done' : started && !s.isLocked ? 'is-todo' : past ? 'is-missed' : 'is-upcoming'
    const canAbsence = s.isLocked && s.status === 'SCHEDULED' && !started
    return {
      id: s.id, startsAt: s.startsAt, endsAt: s.endsAt, state, title: s.class.name, meta: `${s.room.name} · ${s.confirmedCount} HV`, tag: s.isSubstitute ? 'Dạy thay' : undefined,
      status: state === 'is-cancelled' ? 'Đã hủy' : s.markedCount > 0 ? 'Đã điểm danh' : state === 'is-todo' ? 'Điểm danh ngay' : state === 'is-missed' ? 'Quá hạn điểm danh' : 'Sắp diễn ra',
      onClick: s.status === 'CANCELLED' ? undefined : () => onOpen(s),
      actions: canAbsence ? <button type="button" className="is-danger" onClick={() => onAbsence(s)} aria-label={`Xin nghỉ buổi ${s.class.name}`} title="Xin nghỉ"><CalendarX2 /></button> : undefined,
    }
  })
  return <WeekGrid days={days} items={items} />
}


/* ============================== Chi tiết lớp nhóm ============================== */
type CoachClass = {
  id: number; name: string; description?: string | null; status: string; capacity: number; totalSessions?: number | null; sessionsPerWeek?: number | null
  startDate: string; endDate: string; isMainCoach: boolean; confirmedCount: number; sport: { id: number; name: string; imageUrl?: string | null }
  sessions: { id: number; startsAt: string; endsAt: string; status: string; room: { code: string; name: string }; isSubstitute: boolean; markedCount: number; isLocked: boolean }[]
  students: { registrationId: number; member: { id: number; memberCode: string; displayName: string; avatarUrl?: string | null }; attendance: { present: number; absent: number; total: number } }[]
}

export function CoachClassDetail() {
  const { id } = useParams()
  const query = useApi<CoachClass>(`/coaches/me/classes/${id}`)
  const [open, setOpen] = useState<CoachSession | null>(null)

  if (query.isLoading) return <Loading />
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />
  const c = query.data
  const now = new Date().toISOString()
  // note: hộp thoại điểm danh dùng kiểu CoachSession của lịch dạy
  const all: CoachSession[] = c.sessions.map((x) => ({ ...x, class: { id: c.id, name: c.name, sport: c.sport }, confirmedCount: c.confirmedCount }))
  const active = all.filter((x) => x.status !== 'CANCELLED')
  const upcoming = all.filter((x) => x.startsAt > now)
  const past = all.filter((x) => x.startsAt <= now).reverse()
  const taught = active.filter((x) => x.startsAt <= now).length
  const needMark = past.filter((x) => x.status !== 'CANCELLED' && x.markedCount === 0 && !x.isLocked).length
  const weekly = [...new Map(active.map((x) => [`${new Date(x.startsAt).getDay()}-${time(x.startsAt)}`, x])).values()].sort((a, b) => ((new Date(a.startsAt).getDay() + 6) % 7) - ((new Date(b.startsAt).getDay() + 6) % 7))
  const rooms = [...new Set(active.map((x) => x.room.name))]

  return (
    <>
      <Link to="/coach/schedule" className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Lịch dạy</Link>
      <PageHeader title="Chi tiết lớp học" subtitle="Theo dõi buổi dạy, điểm danh và danh sách học viên của lớp." />
      <article className="reg-card card enroll-card fit-card">
        <div className="reg-media">
          <img src={sportImage(c.sport.name, c.id, c.sport.imageUrl)} alt="" />
          <Chip tone="ink">{c.sport.name}</Chip>
        </div>
        <div className="reg-body">
          <header className="reg-head">
            <h2 className="enroll-title">{c.name}</h2>
            {c.isMainCoach ? <StatusChip status={c.status} /> : <Chip tone="orange">Dạy thay</Chip>}
          </header>
          <ul className="reg-meta">
            <li><CalendarDays />{date(c.startDate)} – {date(c.endDate)}</li>
            {rooms.length > 0 && <li><MapPin />{rooms.join(', ')}</li>}
            <li><Users /><b>{c.confirmedCount}/{c.capacity}</b> học viên</li>
          </ul>
          {weekly.length > 0 && (
            <div className="reg-upcoming">
              <span className="reg-label">Lịch học</span>
              <div className="session-pills">
                {weekly.map((x) => <span key={x.id} className="session-pill"><b>{DAY_SHORT[new Date(x.startsAt).getDay()]}</b><i aria-hidden="true">·</i>{time(x.startsAt)}–{time(x.endsAt)}<i aria-hidden="true">·</i>{x.room.name}</span>)}
              </div>
            </div>
          )}
          <footer className="reg-foot">
            <div className="enroll-progress">
              <span className="xs muted">Đã dạy <b>{taught}/{active.length}</b> buổi · còn {active.length - taught}</span>
              <Progress value={taught} max={active.length || 1} tone="lime" label="Tiến độ lớp học" />
            </div>
            <div className="enroll-plan">
              <span className="xs muted">Cần điểm danh</span>
              <span className="small"><b>{needMark}</b> buổi</span>
            </div>
          </footer>
        </div>
      </article>

      <div className="grid grid-2" style={{ marginTop: 28 }}>
        <section className="home-col">
          <div className="home-col-head"><h2 className="card-title">Điểm danh</h2><Chip tone={needMark ? 'orange' : 'gray'}>{past.length} buổi đã qua</Chip></div>
          <div className="card occ-card">
            {past.length ? (
              <ol className="occ-list">
                {past.map((x) => (
                  <li key={x.id} className={x.status === 'CANCELLED' ? 'is-muted' : ''}>
                    <DateTile date={x.startsAt} />
                    <span className="occ-info"><span className="occ-title"><b>{time(x.startsAt)} – {time(x.endsAt)}</b>{x.status === 'CANCELLED' && <Chip tone="gray">Đã hủy</Chip>}</span><span className="muted xs">{dateLong(x.startsAt)} · {x.room.name}</span></span>
                    {x.status === 'CANCELLED' ? null
                      : x.markedCount > 0 ? <Button size="sm" variant="secondary" onClick={() => setOpen(x)}><CheckCircle2 />Đã điểm danh</Button>
                      : <Button size="sm" variant={x.isLocked ? 'secondary' : 'primary'} onClick={() => setOpen(x)}>{x.isLocked ? 'Xem danh sách' : 'Điểm danh'}</Button>}
                  </li>
                ))}
              </ol>
            ) : <Empty icon={<ClipboardCheck />} title="Lớp chưa có buổi nào diễn ra" />}
            <div className="occ-foot"><Note>Điểm danh mở khi buổi học bắt đầu và chỉnh sửa được trong 24 giờ sau khi kết thúc.</Note></div>
          </div>
        </section>
        <section className="home-col">
          <div className="home-col-head"><h2 className="card-title">Buổi học sắp tới</h2><Chip tone="blue">{upcoming.length} buổi</Chip></div>
          <div className="card occ-card">
            {upcoming.length ? (
              <ol className="occ-list">
                {upcoming.map((x) => (
                  <li key={x.id} className={x.status === 'CANCELLED' ? 'is-muted' : ''}>
                    <DateTile date={x.startsAt} />
                    <span className="occ-info"><span className="occ-title"><b>{time(x.startsAt)} – {time(x.endsAt)}</b>{x.status === 'CANCELLED' ? <Chip tone="gray">Đã hủy</Chip> : x.isSubstitute && <Chip tone="orange">Dạy thay</Chip>}</span><span className="muted xs">{dateLong(x.startsAt)} · {x.room.name}</span></span>
                  </li>
                ))}
              </ol>
            ) : <Empty icon={<CalendarDays />} title="Không còn buổi sắp tới" />}
          </div>
        </section>
        <section className="home-col">
          <div className="home-col-head"><h2 className="card-title">Học viên</h2><Chip tone="blue">{c.students.length} học viên</Chip></div>
          <div className="card occ-card">
            {c.students.length ? (
              <ol className="occ-list">
                {c.students.map((st) => {
                  const a = st.attendance
                  const rate = a.total ? Math.round((a.present / a.total) * 100) : null
                  return (
                    <li key={st.registrationId}>
                      <Avatar name={st.member.displayName} src={st.member.avatarUrl} size="sm" />
                      <span className="occ-info"><span className="occ-title"><b>{st.member.displayName}</b>{rate === null ? <Chip tone="gray">Chưa có buổi</Chip> : <Chip tone={rate >= 80 ? 'lime' : rate >= 50 ? 'orange' : 'red'}>{rate}%</Chip>}</span><span className="muted xs">{st.member.memberCode}{a.total ? ` · có mặt ${a.present}/${a.total} · vắng ${a.absent}` : ''}</span></span>
                    </li>
                  )
                })}
              </ol>
            ) : <Empty icon={<Users />} title="Lớp chưa có học viên xác nhận" />}
            {c.students.length > 0 && <div className="occ-foot"><Note>Tỉ lệ chuyên cần tính trên các buổi đã điểm danh (đi muộn được tính là có mặt).</Note></div>}
          </div>
        </section>
        <section className="home-col">
          <div className="home-col-head"><h2 className="card-title">Mô tả</h2></div>
          {c.description ? (
            <div className="card card-pad desc-accent"><p className="detail-desc" style={{ whiteSpace: 'pre-line' }}>{c.description}</p></div>
          ) : <div className="card card-body"><Empty icon={<ClipboardCheck />} title="Lớp chưa có mô tả" /></div>}
        </section>
      </div>
      {open && <AttendanceModal session={open} onClose={() => setOpen(null)} />}
    </>
  )
}

/* ============================== Members ============================== */
type CoachMember = { id: number; displayName: string; memberCode: string | null; trainingGoal: string | null; classes: { id: number; name: string; sport: string }[]; privateCourses: { enrollmentId: number; privateCourseId?: number; name: string; status: string; remainingSessions: number }[]; goals: { latestAssessment: { assessmentDate: string; score: number | null; recommendation: string | null } | null } }

export function CoachMembers() {
  const [q, setQ] = useState('')
  const [type, setType] = useState<'' | 'CLASS' | 'PRIVATE'>('')
  const [classId, setClassId] = useState('')
  const [courseId, setCourseId] = useState('')
  // Danh sách lớp/khóa để chọn: lấy từ toàn bộ học viên coach phụ trách
  const all = useApi<{ items: CoachMember[] }>('/coaches/me/members', { pageSize: 100 })
  const classOpts = [...new Map((all.data?.items ?? []).flatMap((m) => m.classes).map((c) => [c.id, c.name])).entries()]
  const courseOpts = [...new Map((all.data?.items ?? []).flatMap((m) => m.privateCourses).filter((c) => c.privateCourseId).map((c) => [c.privateCourseId!, c.name])).entries()]
  const [page, setPage] = useState(1)
  const [profileId, setProfileId] = useState<number | null>(null)
  const debounced = useDebounced(q)
  const query = useApi<{ items: CoachMember[]; total: number }>('/coaches/me/members', { q: debounced || undefined, type: type || undefined, classId: classId || undefined, privateCourseId: courseId || undefined, page, pageSize: 20 })
  return (
    <>
      <PageHeader title="Học viên của tôi" subtitle="Học viên trong lớp nhóm và khóa 1–1 bạn phụ trách." />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Tên hoặc mã hội viên…" />
          <FilterMenu active={(type ? 1 : 0) + (classId ? 1 : 0) + (courseId ? 1 : 0)} onReset={() => { setType(''); setClassId(''); setCourseId(''); setPage(1) }}>
            <FilterField label="Loại"><select className="select" value={type} onChange={(e) => { setType(e.target.value as typeof type); setPage(1) }}><option value="">Mọi loại học viên</option><option value="CLASS">Lớp nhóm</option><option value="PRIVATE">Khóa 1–1</option></select></FilterField>
            <FilterField label="Lớp nhóm">
              <select className="select" value={classId} onChange={(e) => { setClassId(e.target.value); setPage(1) }} disabled={!classOpts.length}>
                <option value="">Tất cả lớp</option>
                {classOpts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </FilterField>
            <FilterField label="Khóa 1–1">
              <select className="select" value={courseId} onChange={(e) => { setCourseId(e.target.value); setPage(1) }} disabled={!courseOpts.length}>
                <option value="">Tất cả khóa</option>
                {courseOpts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </FilterField>
          </FilterMenu>
        </div>
        <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<Empty icon={<Users />} title="Chưa có học viên" />}>
          {(d) => <>
            <DataTable rows={d.items} rowKey={(r) => r.id} onRowClick={(r) => setProfileId(r.id)} columns={[
              { key: 'n', header: 'Học viên', render: (r) => <span className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={r.displayName} size="sm" /><span><b>{r.displayName}</b><br /><span className="muted xs">{r.memberCode}</span></span></span> },
              { key: 'c', header: 'Lớp / khóa', render: (r) => <div className="row" style={{ ['--gap' as string]: '4px' }}>{r.classes.map((c) => <Chip key={c.id} tone="blue">{c.name}</Chip>)}{r.privateCourses.map((p) => <Chip key={p.enrollmentId} tone="lime">1–1 · {p.name}</Chip>)}</div> },
              { key: 'g', header: 'Mục tiêu', render: (r) => <span className="small muted">{r.trainingGoal ?? '—'}</span> },
              { key: 'a', header: 'Đánh giá gần nhất', render: (r) => r.goals.latestAssessment ? <span className="small"><b>{r.goals.latestAssessment.score ?? '—'}</b> điểm · {date(r.goals.latestAssessment.assessmentDate)}</span> : <span className="muted small text-none">Chưa có</span> },
            ]} />
            <Pagination page={page} pageSize={20} total={d.total} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
      {profileId && <MemberProfileModal id={profileId} onClose={() => setProfileId(null)} />}
    </>
  )
}

type MemberProfile = { id: number; displayName: string; email: string | null; phone: string | null; status: string; memberCode: string; dateOfBirth: string | null; gender: string | null; emergencyContact: string | null; trainingGoal: string | null; joinedAt: string
  classRegistrations?: { id: number; status: string; class?: { name: string }; groupClass?: { name: string } }[]
  privateEnrollments?: { id: number; status: string; course?: { name: string }; privateCourse?: { name: string }; remainingSessions?: number }[]
  assessments?: { id: number; assessmentDate: string; score: number | null; coachComment?: string }[]
  payments: { id: number; orderNumber: string; status: string; finalAmount: number; createdAt: string }[] | null }

// note: reception = lễ tân chỉ cần thông tin liên hệ; ẩn lớp/khóa, mục tiêu tập luyện và đánh giá chuyên môn
export function MemberProfileModal({ id, onClose, actions, reception, hideAssessments }: { id: number; onClose: () => void; actions?: (p: MemberProfile) => React.ReactNode; reception?: boolean; hideAssessments?: boolean }) {
  const query = useApi<MemberProfile>(`/members/${id}`)
  const { user } = useAuth()
  // HLV: BE đã lọc lớp/khóa/đánh giá theo HLV; FE ẩn thêm mục tiêu tập luyện
  const coachView = user?.role === 'COACH'
  return (
    <Modal open onClose={onClose} size="lg" title="Hồ sơ hội viên">
      <QueryState query={query}>
        {(p) => (
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            <section className="profile-hero">
              <Avatar name={p.displayName} size="lg" />
              <div className="profile-hero-copy"><h3>{p.displayName}</h3><p className="muted small">{p.memberCode} · tham gia {date(p.joinedAt)}</p></div>
              <StatusChip status={p.status} />
            </section>
            {actions?.(p)}
              <div className="confirm-summary"><Kv items={[...(coachView ? [] : [['Email', p.email ?? '—'], ['Điện thoại', p.phone ?? '—']] as [string, string][]), ['Ngày sinh', date(p.dateOfBirth)], ['Liên hệ khẩn cấp', p.emergencyContact], ...(reception || coachView ? [] : [['Mục tiêu', p.trainingGoal] as [string, string | null]])]} /></div>
            {!reception && <div className="grid grid-2" style={{ ['--gap' as string]: '16px' }}>
              <section className="profile-box">
                <header className="profile-box-head"><h4>Lớp nhóm</h4><Chip tone="blue">{p.classRegistrations?.length ?? 0}</Chip></header>
                {p.classRegistrations?.length ? <ul className="profile-rows">{p.classRegistrations.map((r) => <li key={r.id}><span>{r.class?.name ?? r.groupClass?.name}</span><StatusChip status={r.status} /></li>)}</ul> : <p className="muted small profile-box-body profile-empty">Chưa đăng ký lớp nào</p>}
              </section>
              <section className="profile-box">
                <header className="profile-box-head"><h4>Khóa 1–1</h4><Chip tone="blue">{p.privateEnrollments?.length ?? 0}</Chip></header>
                {p.privateEnrollments?.length ? <ul className="profile-rows">{p.privateEnrollments.map((r) => <li key={r.id}><span>{r.course?.name ?? r.privateCourse?.name}</span><StatusChip status={r.status} /></li>)}</ul> : <p className="muted small profile-box-body profile-empty">Chưa có khóa 1–1</p>}
              </section>
            </div>}
            {!reception && !hideAssessments && !!p.assessments?.length && (
              <section className="profile-box">
                <header className="profile-box-head"><h4>Đánh giá gần đây</h4><Chip tone="blue">{p.assessments.length}</Chip></header>
                <ul className="profile-rows">{p.assessments.slice(0, 4).map((a) => <li key={a.id}><span>{dateLong(a.assessmentDate)}</span><span className="assess-score"><b>{a.score ?? '—'}</b><span>điểm</span></span></li>)}</ul>
              </section>
            )}
          </div>
        )}
      </QueryState>
    </Modal>
  )
}

/* ============================== Private enrollments ============================== */
export function CoachPrivate() {
  const query = useApi<Enrollment[]>('/private-courses/enrollments')
  const [status, setStatus] = useState('ACTIVE')
  const all = query.data ?? []
  const list = all.filter((e) => !status || e.status === status)
  const count = (st: string) => all.filter((e) => e.status === st).length
  return (
    <>
      <PageHeader title="Khóa 1–1" subtitle="Ghi nhận buổi đã dạy, giao giáo án và theo dõi số buổi còn lại." />
      <div style={{ marginBottom: 24 }}>
        <Tabs value={status} onChange={setStatus} items={[{ value: 'ACTIVE', label: 'Đang dạy', count: count('ACTIVE') }, { value: 'COMPLETED', label: 'Hoàn thành', count: count('COMPLETED') }, { value: '', label: 'Tất cả', count: all.length }]} />
      </div>
      <QueryState query={query} isEmpty={() => !list.length} empty={<Empty icon={<Dumbbell />} title="Không có khóa nào" />}>
        {() => (
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            {list.map((e) => <EnrollmentCard key={e.id} e={e} to={`/coach/private/${e.id}`} hideFee who={<span>Học viên <b>{e.member?.user?.displayName ?? e.member?.memberCode ?? '—'}</b>{e.member?.user?.displayName && e.member.memberCode && <span className="muted"> · {e.member.memberCode}</span>}</span>} />)}
          </div>
        )}
      </QueryState>
    </>
  )
}

export function CoachEnrollmentDetail() {
  const { id } = useParams()
  const query = useApi<Enrollment>(`/private-courses/enrollments/${id}`)
  const assigned = useApi<unknown>(`/private-enrollments/${id}/plans`)
  const plans = useApi<{ items: { id: number; name: string; status: string; sportId: number }[] }>('/workout-plans', { status: 'ACTIVE', pageSize: 100 })
  const [planId, setPlanId] = useState('')
  const [assignOpen, setAssignOpen] = useState(false)
  const [pick, setPick] = useState<{ scheduleId: number; date: string; start: string } | null>(null)
  const [tab, setTab] = useState<'record' | 'upcoming' | 'history' | 'plans' | null>(null)
  const [occView, setOccView] = useState<Occurrence | null>(null)
  const record = useAction((input: { scheduleId: number; sessionDate: string }) => api.post(`/private-courses/enrollments/${id}/schedules/${input.scheduleId}/attendance`, { sessionDate: input.sessionDate }), {
    success: 'Đã ghi nhận buổi học — chờ hội viên xác nhận', invalidate: ['/private-courses'], onSuccess: () => setPick(null),
  })
  const assign = useAction(() => api.post(`/private-enrollments/${id}/plans`, { workoutPlanId: Number(planId) }), { success: 'Đã giao giáo án', invalidate: [`/private-enrollments/${id}`], onSuccess: () => { setPlanId(''); setAssignOpen(false); setTab('plans') } })

  if (query.isLoading) return <Loading />
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />
  const e = query.data
  const today = isoDay()
  // các buổi đã qua trong 14 ngày chưa ghi nhận → cho phép ghi
  const recent: { scheduleId: number; date: string; start: string }[] = []
  for (const s of e.schedules.filter((x) => x.status === 'ACTIVE')) {
    for (let i = 0; i <= 14; i++) {
      const d = addDays(new Date(), -i)
      const ds = isoDay(d)
      if (d.getDay() !== s.dayOfWeek || ds < s.effectiveFrom.slice(0, 10) || ds > s.effectiveTo.slice(0, 10)) continue
      if ((s.attendances ?? []).some((a) => a.sessionDate.slice(0, 10) === ds)) continue
      if (ds === today && clock(s.startTime) > new Date().toTimeString().slice(0, 5)) continue
      recent.push({ scheduleId: s.id, date: ds, start: clock(s.startTime) })
    }
  }
  const history = e.schedules.flatMap((s) => s.attendances ?? []).sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
  const assignedList = asList<PlanAssignment>(assigned.data)
  const sportPlans = (plans.data?.items ?? []).filter((p) => p.sportId === e.privateCourse.sport?.id)

  const assignable = sportPlans.filter((p) => !assignedList.some((x) => x.workoutPlan?.id === p.id))
  const closeAssign = () => { setAssignOpen(false); setPlanId('') }
  const upcoming = upcomingOccurrences(e, 8)
  // note: mặc định mở tab cần ghi nhận nếu còn buổi chưa ghi, không thì buổi sắp tới
  const activeTab = tab ?? (recent.length ? 'record' : 'upcoming')
  const pickSchedule = pick ? e.schedules.find((s) => s.id === pick.scheduleId) : undefined
  const memberName = e.member?.user?.displayName ?? e.member?.memberCode ?? 'Hội viên'

  return (
    <>
      <Link to="/coach/private" className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Khóa 1–1</Link>
      <PageHeader title="Chi tiết khóa 1–1" subtitle="Ghi nhận buổi đã dạy, theo dõi lịch học và giao giáo án cho hội viên." />
      <EnrollmentHero e={e} hideFee aside={<Button size="sm" onClick={() => setAssignOpen(true)}><Plus />Giao giáo án</Button>} who={<span>Học viên <b>{e.member?.user?.displayName ?? e.member?.memberCode ?? '—'}</b>{e.member?.user?.displayName && e.member.memberCode && <span className="muted"> · {e.member.memberCode}</span>}</span>} />

      <div style={{ marginTop: 28 }}>
        <div style={{ marginBottom: 20 }}>
          <Tabs value={activeTab} onChange={setTab} items={[
            { value: 'record', label: 'Cần ghi nhận', count: recent.length },
            { value: 'upcoming', label: 'Buổi sắp tới', count: upcoming.length },
            { value: 'history', label: 'Lịch sử ghi nhận', count: history.length },
            { value: 'plans', label: 'Giáo án', count: assignedList.length },
          ]} />
        </div>
        {activeTab === 'record' && (<>
          <div style={{ marginBottom: 16 }}><Alert tone="info">Buổi trong 14 ngày gần nhất chưa ghi nhận. Hội viên sẽ xác nhận sau khi bạn ghi nhận.</Alert></div>
          <div className="card occ-card">
            {recent.length ? (
              <ol className="occ-list">
                {recent.map((r) => (
                  <li key={`${r.scheduleId}-${r.date}`}>
                    <DateTile date={r.date} />
                    <span className="occ-info"><b>{r.start}</b><span className="muted xs">{dateLong(r.date)}</span></span>
                    <Button size="sm" onClick={() => setPick(r)}><CheckCircle2 />Ghi nhận</Button>
                  </li>
                ))}
              </ol>
            ) : <Empty icon={<CheckCircle2 />} title="Không có buổi nào cần ghi nhận" />}
          </div>
        </>)}
        {activeTab === 'upcoming' && (
          <div className="card occ-card">
            {upcoming.length ? (
              <ol className="occ-list">
                {upcoming.map((o) => (
                  <li key={`${o.scheduleId}-${o.date}${o.moved ? '-moved' : ''}`} className={o.changed ? 'is-muted' : ''}>
                    <DateTile date={o.date} />
                    <OccurrenceInfo o={o} />
                    {o.exception && <Button size="sm" variant="secondary" onClick={() => setOccView(o)}><Eye />Xem chi tiết</Button>}
                  </li>
                ))}
              </ol>
            ) : <Empty icon={<CalendarDays />} title="Không còn buổi sắp tới" />}
          </div>
        )}
        {activeTab === 'history' && (
          <div className="card occ-card">
            {history.length ? (
              <ol className="occ-list">
                {history.map((h) => (
                  <li key={h.id}>
                    <DateTile date={h.sessionDate} />
                    <span className="occ-info"><span className="occ-title"><b>{time(h.startsAt)}</b><StatusChip status={h.status} /></span><span className="muted xs">{dateLong(h.sessionDate)}</span></span>
                  </li>
                ))}
              </ol>
            ) : <Empty icon={<ClipboardCheck />} title="Chưa có buổi nào được ghi nhận" />}
          </div>
        )}
        {activeTab === 'plans' && (
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            {assignedList.length ? assignedList.map((a) => <PlanAssignCard key={a.id} a={a} course={e.privateCourse.name} steps={a.workoutPlan?.items ? { items: a.workoutPlan.items, doneIds: a.completedItemIds ?? [] } : undefined} action={a.workoutPlan?.id ? <Link to={`/coach/plans/${a.workoutPlan.id}`} className="btn btn-secondary btn-sm">Xem giáo án</Link> : undefined} />)
              : <div className="card"><Empty icon={<Dumbbell />} title="Chưa giao giáo án">Giao một giáo án để hội viên theo dõi nội dung tập luyện.</Empty></div>}
          </div>
        )}
      </div>
      <OccurrenceChangeDialog o={occView} onClose={() => setOccView(null)} />
      <Modal open={assignOpen} onClose={closeAssign} size={planId ? 'lg' : undefined} title="Giao giáo án" description={`${e.privateCourse.name} · ${memberName}`}
        footer={<>
          <Button variant="secondary" onClick={closeAssign}>Hủy</Button>
          <Button disabled={!planId} loading={assign.isPending} onClick={() => assign.mutate()}><Plus />Giao</Button>
        </>}>
        <div className="stack" style={{ ['--gap' as string]: '12px' }}>
          <Select label="Giáo án" required disabled={!assignable.length} placeholder={assignable.length ? 'Chọn giáo án' : 'Không có giáo án phù hợp'} options={assignable.map((p) => ({ value: p.id, label: p.name }))} value={planId} onChange={(ev) => setPlanId(ev.target.value)} />
          {planId && <PlanPreview id={Number(planId)} />}
          <Note>{assignable.length ? `Chỉ hiện giáo án đang hoạt động cùng môn${e.privateCourse.sport?.name ? ` ${e.privateCourse.sport.name}` : ''} và chưa giao cho hội viên này.` : 'Chưa có giáo án đang hoạt động cùng môn (hoặc đã giao hết). Hãy tạo hoặc kích hoạt giáo án trong mục Giáo án.'}</Note>
        </div>
      </Modal>
      <Modal open={!!pick} onClose={() => setPick(null)} title={`Ghi nhận buổi · ${e.privateCourse.name}`} description={pick ? `${dateLong(pick.date)} · ${pick.start}–${pickSchedule ? clock(pickSchedule.endTime) : ''}${pickSchedule ? ` · ${pickSchedule.room.name}` : ''}` : undefined}
        footer={<>
          <Button variant="secondary" onClick={() => setPick(null)}>Hủy</Button>
          <Button loading={record.isPending} onClick={() => pick && record.mutate({ scheduleId: pick.scheduleId, sessionDate: pick.date })}><Check />Ghi nhận buổi học</Button>
        </>}>
        <div className="stack" style={{ ['--gap' as string]: '14px' }}>
          <div className="att-summary">
            <div className="att-summary-top">
              <div className="att-summary-copy">
                <b>Đã học {e.purchasedSessions - e.remainingSessions}/{e.purchasedSessions} buổi</b>
              </div>
              <div className="att-counts">
                <span className="att-count is-present"><i />Đã học <b>{e.purchasedSessions - e.remainingSessions}</b></span>
                <span className="att-count"><i />Còn lại <b>{e.remainingSessions}</b></span>
              </div>
            </div>
            <div className="att-progress" role="img" aria-label={`Đã học ${e.purchasedSessions - e.remainingSessions} trên ${e.purchasedSessions} buổi`}>
              <span className="is-present" style={{ width: `${e.purchasedSessions ? ((e.purchasedSessions - e.remainingSessions) / e.purchasedSessions) * 100 : 0}%` }} />
            </div>
          </div>
          <ul className="roster">
            <li className="is-present">
              <Avatar name={memberName} size="sm" />
              <div className="roster-name"><b>{memberName}</b><span>{e.member?.memberCode}</span></div>
              <div className="att-toggle"><button type="button" role="radio" aria-checked className="is-present" disabled><Check />Có mặt</button></div>
            </li>
          </ul>
          <Note>Buổi học được trừ vào số buổi còn lại sau khi hội viên xác nhận. Nếu hội viên báo không đúng, quản lý sẽ xem xét.</Note>
        </div>
      </Modal>
    </>
  )
}

/* ============================== Workout plans ============================== */
type Plan = { id: number; name: string; level: string; status: string; durationWeeks: number; description?: string | null; sportId: number; sport?: { name: string; imageUrl?: string | null }; _count?: { items: number }; itemCount?: number; createdBy?: { displayName: string } | null }
/** Chi tiết giáo án trong dialog giao: thông tin chung + danh sách nội dung theo tuần/buổi */
function PlanPreview({ id }: { id: number }) {
  const plan = useApi<Plan>(`/workout-plans/${id}`)
  const items = useApi<PlanItem[]>(`/workout-plans/${id}/items`)
  if (plan.isLoading || items.isLoading) return <Loading />
  if (!plan.data) return null
  const p = plan.data
  const list = [...(items.data ?? [])].sort((a, b) => a.weekNumber - b.weekNumber || a.sessionNumber - b.sessionNumber || a.itemOrder - b.itemOrder)
  const minutes = list.reduce((t, it) => t + (it.durationMinutes ?? 0), 0)
  return (
    <section className="plan-preview" aria-label={`Chi tiết giáo án ${p.name}`}>
      <header className="plan-preview-head">
        <div className="plan-preview-title">
          <img src={sportImage(p.sport?.name, p.id, p.sport?.imageUrl)} alt="" />
          <div>
            <h3>{p.name}<Chip tone={p.level === 'ADVANCED' ? 'orange' : p.level === 'INTERMEDIATE' ? 'sky' : 'lime'}>{LEVEL[p.level] ?? p.level}</Chip></h3>
            <span className="muted xs">{[p.sport?.name, p.createdBy?.displayName && `Soạn bởi ${p.createdBy.displayName}`].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
        {p.description && <p className="assess-comment" style={{ whiteSpace: 'pre-line' }}>{p.description}</p>}
        <dl className="metric-box metric-row3">
          <div><dt>Thời lượng</dt><dd>{p.durationWeeks} tuần</dd></div>
          <div><dt>Nội dung</dt><dd>{list.length} buổi tập</dd></div>
          <div><dt>Tổng thời gian</dt><dd>{minutes ? `${minutes} phút` : '—'}</dd></div>
        </dl>
      </header>
      {list.length ? <PlanStepList items={list} /> : <p className="muted small text-none plan-preview-empty">Giáo án chưa có nội dung.</p>}
    </section>
  )
}

type PlanItem = { id: number; weekNumber: number; sessionNumber: number; itemOrder: number; title: string; content: string; durationMinutes?: number | null; sets?: number | null; repetitions?: number | null; intensity?: string | null; note?: string | null }

function useMySports() {
  const { user } = useAuth()
  const q = useApi<{ sportId?: number; sport?: { id: number; name: string }; id?: number; name?: string }[]>(user ? `/coaches/${user.id}/sports` : null)
  return (q.data ?? []).map((s) => ({ id: s.sport?.id ?? s.sportId ?? s.id!, name: s.sport?.name ?? s.name ?? '' }))
}

/** Danh sách giáo án — HLV soạn/sửa; quản lý chỉ xem (readOnly) */
export function CoachPlans({ base = '/coach/plans', readOnly = false }: { base?: string; readOnly?: boolean } = {}) {
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search)
  const query = useApi<{ items: Plan[]; total: number }>('/workout-plans', { status: status || undefined, search: debounced || undefined, pageSize: 50 })
  const [editing, setEditing] = useState<Plan | 'new' | null>(null)
  return (
    <>
      <PageHeader title="Giáo án" subtitle={readOnly ? "Giáo án do huấn luyện viên soạn theo tuần để giao cho học viên 1–1." : "Thiết kế giáo án theo tuần để giao cho học viên 1–1."} actions={readOnly ? undefined : <Button onClick={() => setEditing('new')}><Plus />Giáo án mới</Button>} />
      <div className="card toolbar" style={{ marginBottom: 24 }}>
        <SearchInput value={search} onChange={setSearch} placeholder="Tìm theo tên giáo án…" />
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái">
          <option value="">Mọi trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="DRAFT">Bản nháp</option>
          <option value="INACTIVE">Ngưng</option>
        </select>
      </div>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<Empty icon={<ClipboardCheck />} title={search || status ? 'Không tìm thấy giáo án' : 'Chưa có giáo án'} action={!search && !status && !readOnly ? <Button onClick={() => setEditing('new')}>Tạo giáo án</Button> : undefined} />}>
        {(d) => (
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            {d.items.map((r) => (
              <Link key={r.id} to={`${base}/${r.id}`} className="reg-card card enroll-card fit-card">
                <div className="reg-media">
                  <img src={sportImage(r.sport?.name, r.id, r.sport?.imageUrl)} alt="" loading="lazy" />
                  {r.sport?.name && <Chip tone="ink">{r.sport.name}</Chip>}
                </div>
                <div className="reg-body">
                  <header className="reg-head"><h3>{r.name}</h3><StatusChip status={r.status} label={r.status === 'INACTIVE' ? 'Ngưng' : undefined} /></header>
                  <ul className="reg-meta">
                    <li><Trophy />Trình độ {(LEVEL[r.level] ?? r.level).toLowerCase()}</li>
                    <li><CalendarDays />{r.durationWeeks} tuần</li>
                    <li><ClipboardCheck />{r.itemCount ?? r._count?.items ?? 0} nội dung</li>
                    {readOnly && r.createdBy && <li><UserRound />HLV {r.createdBy.displayName}</li>}
                  </ul>
                  <footer className="reg-foot">
                    <span className={`muted xs plan-desc${r.description ? '' : ' text-none'}`}>{r.description || 'Chưa có mô tả'}</span>
                    <span className="btn btn-sm btn-secondary">Xem chi tiết <ArrowRight size={14} /></span>
                  </footer>
                </div>
              </Link>
            ))}
          </div>
        )}
      </QueryState>
      {editing && <PlanForm plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(p) => navigate(`/coach/plans/${p.id}`)} />}
    </>
  )
}

function PlanForm({ plan, onClose, onSaved }: { plan: Plan | null; onClose: () => void; onSaved?: (p: Plan) => void }) {
  const sports = useMySports()
  const form = useForm({ sportId: plan?.sportId ? String(plan.sportId) : '', name: plan?.name ?? '', level: plan?.level ?? 'BEGINNER', description: plan?.description ?? '', durationWeeks: String(plan?.durationWeeks ?? 4) }, (v) => ({
    sportId: !v.sportId ? 'Chọn môn' : undefined, name: v.name.trim().length < 2 ? 'Tên cần ít nhất 2 ký tự' : undefined,
    durationWeeks: !(Number(v.durationWeeks) >= 1 && Number(v.durationWeeks) <= 104) ? 'Từ 1 đến 104 tuần' : undefined,
  }))
  const save = useAction(() => {
    const body = { sportId: Number(form.values.sportId), name: form.values.name.trim(), level: form.values.level, description: form.values.description.trim() || null, durationWeeks: Number(form.values.durationWeeks) }
    return plan ? api.patch<Plan>(`/workout-plans/${plan.id}`, body) : api.post<Plan>('/workout-plans', body)
  }, { success: plan ? 'Đã cập nhật giáo án' : 'Đã tạo giáo án', invalidate: ['/workout-plans'], silentError: true, onSuccess: (p) => { onClose(); if (!plan) onSaved?.(p) } })
  return (
    <Modal open onClose={onClose} title={plan ? 'Sửa giáo án' : 'Giáo án mới'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <div className="form-grid">
          <Input label="Tên giáo án" required {...form.bind('name')} />
          <Select label="Môn" required placeholder="Chọn môn" options={sports.map((s) => ({ value: s.id, label: s.name }))} {...form.bind('sportId')} />
        </div>
        <div className="form-grid">
          <Select label="Trình độ" options={Object.entries(LEVEL).map(([value, label]) => ({ value, label }))} {...form.bind('level')} />
          <Input label="Số tuần" required type="number" min={1} max={104} {...form.bind('durationWeeks')} />
        </div>
        <Textarea label="Mô tả" {...form.bind('description')} />
      </div>
    </Modal>
  )
}

export function CoachPlanDetail({ base = '/coach/plans', readOnly = false }: { base?: string; readOnly?: boolean } = {}) {
  const { id } = useParams()
  const navigate = useNavigate()
  const plan = useApi<Plan>(`/workout-plans/${id}`)
  const items = useApi<PlanItem[] | { items: PlanItem[] }>(`/workout-plans/${id}/items`)
  const [editItem, setEditItem] = useState<PlanItem | 'new' | null>(null)
  const [week, setWeek] = useState<string | null>(null)
  const [editPlan, setEditPlan] = useState(false)
  const [del, setDel] = useState(false)
  const status = useAction((s: string) => api.patch(`/workout-plans/${id}/status`, { status: s }), { success: 'Đã đổi trạng thái', invalidate: ['/workout-plans'] })
  const remove = useAction(() => api.delete(`/workout-plans/${id}`), { success: 'Đã xóa giáo án', invalidate: ['/workout-plans'], onSuccess: () => navigate(base) })
  // note: đổi chỗ 2 mục (tuần giữ nguyên) — đi qua thứ tự tạm 1000 vì (tuần, buổi, thứ tự) là duy nhất
  const moveItem = useAction(async ({ a, b }: { a: PlanItem; b: PlanItem }) => {
    await api.patch(`/workout-plans/${id}/items/${a.id}`, { itemOrder: 1000 })
    await api.patch(`/workout-plans/${id}/items/${b.id}`, { sessionNumber: a.sessionNumber, itemOrder: a.itemOrder })
    await api.patch(`/workout-plans/${id}/items/${a.id}`, { sessionNumber: b.sessionNumber, itemOrder: b.itemOrder })
  }, { success: 'Đã dịch buổi', invalidate: [`/workout-plans/${id}`] })
  const removeItem = useAction((itemId: number) => api.delete(`/workout-plans/${id}/items/${itemId}`), { success: 'Đã xóa nội dung', invalidate: [`/workout-plans/${id}`] })
  const list = asList<PlanItem>(items.data).sort((a, b) => a.weekNumber - b.weekNumber || a.sessionNumber - b.sessionNumber || a.itemOrder - b.itemOrder)

  if (plan.isLoading) return <Loading />
  if (plan.error || !plan.data) return <ErrorState error={plan.error} onRetry={plan.refetch} />
  const p = plan.data
  // note: tab theo tuần — đủ số tuần của giáo án, cộng thêm tuần có nội dung vượt quá (nếu có)
  const weeks = Array.from(new Set([...Array.from({ length: Math.max(1, p.durationWeeks) }, (_, i) => i + 1), ...list.map((it) => it.weekNumber)])).sort((a, b) => a - b)
  const activeWeek = week ?? String(list[0]?.weekNumber ?? weeks[0])
  const weekItems = list.filter((it) => String(it.weekNumber) === activeWeek)
  return (
    <>
      <Link to={base} className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Giáo án</Link>
      <PageHeader title="Chi tiết giáo án" subtitle={readOnly ? "Nội dung giáo án theo tuần và buổi do huấn luyện viên soạn." : "Soạn nội dung theo tuần, buổi và giao cho học viên khóa 1–1."} actions={readOnly ? undefined : <>
        {p.status !== 'ACTIVE' ? <Button onClick={() => status.mutate('ACTIVE')}><CheckCircle2 />Kích hoạt</Button> : <Button variant="secondary" onClick={() => status.mutate('INACTIVE')}><XCircle />Ngưng</Button>}
        <Button variant="secondary" onClick={() => setEditPlan(true)}><Pencil />Sửa</Button>
        <Button variant="danger-soft" className="is-outlined" onClick={() => setDel(true)}><Trash2 />Xóa</Button>
      </>} />
      <div className="stack" style={{ ['--gap' as string]: '28px' }}>
        <article className="reg-card card enroll-card fit-card">
          <div className="reg-media">
            <img src={sportImage(p.sport?.name, p.id)} alt="" loading="lazy" />
            {p.sport?.name && <Chip tone="ink">{p.sport.name}</Chip>}
          </div>
          <div className="reg-body">
            <header className="reg-head"><h3>{p.name}</h3><StatusChip status={p.status} label={p.status === 'INACTIVE' ? 'Ngưng' : undefined} /></header>
            <ul className="reg-meta">
              <li><Trophy />Trình độ {(LEVEL[p.level] ?? p.level).toLowerCase()}</li>
              <li><CalendarDays />{p.durationWeeks} tuần</li>
              <li><ClipboardCheck />{list.length} nội dung</li>
              {p.createdBy && <li><UserRound />HLV {p.createdBy.displayName}</li>}
            </ul>
            <footer className="reg-foot">
              <span className={`muted xs plan-desc${p.description ? '' : ' text-none'}`}>{p.description || 'Chưa có mô tả'}</span>
              {!readOnly && <Button size="sm" onClick={() => setEditItem('new')}><Plus />Thêm nội dung</Button>}
            </footer>
          </div>
        </article>
        <section className="home-col" style={{ alignSelf: 'stretch' }}>
          <div style={{ marginBottom: 20 }}>
            <Tabs value={activeWeek} onChange={setWeek} items={weeks.map((w) => ({ value: String(w), label: `Tuần ${w}`, count: list.filter((it) => it.weekNumber === w).length }))} />
          </div>
          {!weekItems.length ? <Empty icon={<ClipboardCheck />} title={`Tuần ${activeWeek} chưa có nội dung`}>{readOnly ? 'Huấn luyện viên chưa soạn nội dung cho tuần này.' : 'Bấm Thêm nội dung để soạn bài tập cho tuần này.'}</Empty> : (
            <div className="card occ-card">
              <ol className="occ-list plan-steps">
                {weekItems.map((it, i) => (
                  <li key={it.id}>
                    <span className="occ-date"><small>Tuần {it.weekNumber}</small><b>B{it.sessionNumber}</b></span>
                    <PlanStepInfo it={it} />
                    {!readOnly && <div className="row" style={{ ['--gap' as string]: '4px', flexWrap: 'nowrap' }}><Button size="sm" variant="secondary" icon title="Dịch lên" disabled={i === 0 || moveItem.isPending} onClick={() => moveItem.mutate({ a: it, b: weekItems[i - 1] })} aria-label="Dịch lên"><ChevronUp /></Button><Button size="sm" variant="secondary" icon title="Dịch xuống" disabled={i === weekItems.length - 1 || moveItem.isPending} onClick={() => moveItem.mutate({ a: it, b: weekItems[i + 1] })} aria-label="Dịch xuống"><ChevronDown /></Button><Button size="sm" variant="primary-soft" icon onClick={() => setEditItem(it)} aria-label="Sửa" title="Sửa"><Pencil /></Button><Button size="sm" variant="danger-soft" icon className="is-outlined" onClick={() => removeItem.mutate(it.id)} aria-label="Xóa" title="Xóa"><Trash2 /></Button></div>}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </div>
      {editPlan && <PlanForm plan={p} onClose={() => setEditPlan(false)} />}
      {editItem && <ItemForm planId={Number(id)} item={editItem === 'new' ? null : editItem} defaultWeek={Number(activeWeek)} maxWeek={p.durationWeeks} onClose={() => setEditItem(null)} />}
      <ConfirmDialog open={del} onClose={() => setDel(false)} tone="danger" title="Xóa giáo án?" message="Chỉ xóa được giáo án chưa giao cho học viên." confirmLabel="Xóa" loading={remove.isPending} onConfirm={() => remove.mutate()} />
    </>
  )
}

function ItemForm({ planId, item, maxWeek, defaultWeek = 1, onClose }: { planId: number; item: PlanItem | null; maxWeek: number; defaultWeek?: number; onClose: () => void }) {
  const form = useForm({ weekNumber: String(item?.weekNumber ?? defaultWeek), sessionNumber: String(item?.sessionNumber ?? 1), title: item?.title ?? '', content: item?.content ?? '', sets: item?.sets ? String(item.sets) : '', repetitions: item?.repetitions ? String(item.repetitions) : '', durationMinutes: item?.durationMinutes ? String(item.durationMinutes) : '', intensity: item?.intensity ?? '', note: item?.note ?? '' }, (v) => ({
    title: !v.title.trim() ? 'Nhập tiêu đề' : undefined, content: !v.content.trim() ? 'Nhập nội dung' : undefined,
    weekNumber: Number(v.weekNumber) < 1 || Number(v.weekNumber) > maxWeek ? `Từ 1 đến ${maxWeek}` : undefined,
  }))
  const n = (v: string) => (v ? Number(v) : null)
  const save = useAction(() => {
    const v = form.values
    const body = { weekNumber: Number(v.weekNumber), sessionNumber: Number(v.sessionNumber), title: v.title.trim(), content: v.content.trim(), sets: n(v.sets), repetitions: n(v.repetitions), durationMinutes: n(v.durationMinutes), intensity: v.intensity.trim() || null, note: v.note.trim() || null }
    return item ? api.patch(`/workout-plans/${planId}/items/${item.id}`, body) : api.post(`/workout-plans/${planId}/items`, body)
  }, { success: 'Đã lưu nội dung', invalidate: [`/workout-plans/${planId}`], silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title={item ? 'Sửa nội dung' : 'Thêm nội dung'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <div className="form-grid"><Input label="Tuần" type="number" {...form.bind('weekNumber')} /><Input label="Buổi" type="number" min={1} max={14} {...form.bind('sessionNumber')} /></div>
        <Input label="Tiêu đề" required {...form.bind('title')} />
        <Textarea label="Nội dung" required {...form.bind('content')} />
        <div className="form-grid"><Input label="Số hiệp" type="number" {...form.bind('sets')} /><Input label="Số lần" type="number" {...form.bind('repetitions')} /><Input label="Phút" type="number" {...form.bind('durationMinutes')} /><Select label="Cường độ" options={[{ value: '', label: 'Không chọn' }, { value: 'LOW', label: 'Nhẹ' }, { value: 'MEDIUM', label: 'Vừa' }, { value: 'HIGH', label: 'Cao' }, ...(form.values.intensity && !['LOW', 'MEDIUM', 'HIGH'].includes(form.values.intensity) ? [{ value: form.values.intensity, label: form.values.intensity }] : [])]} {...form.bind('intensity')} /></div>
      </div>
    </Modal>
  )
}

/* ============================== Assessments ============================== */
type AssessableSession = { type: 'GROUP_CLASS' | 'PRIVATE_COURSE'; id: number; startsAt: string; name: string; sport: { name: string }; metricDefinitions: { id: number; name: string; unit?: string | null; minValue?: number | null; maxValue?: number | null }[]; completedPlanItems: { id: number; title: string }[] }

/** Đánh giá tiến bộ — HLV ghi và xem đánh giá của mình; quản lý xem toàn trung tâm (readOnly) */
export function CoachAssessments({ readOnly = false }: { readOnly?: boolean } = {}) {
  const [page, setPage] = useState(1)
  const [memberId, setMemberId] = useState('')
  type Row = Assessment & { member: { id?: number; displayName: string; memberCode: string }; memberId?: number; coach?: { displayName: string } | null; context?: { name: string } | null }
  const query = useApi<{ items: Row[]; total: number }>('/progress-assessments', { memberId: memberId || undefined, page, pageSize: 20 })
  const coachMembers = useApi<{ items: CoachMember[] }>(readOnly ? null : '/coaches/me/members', { pageSize: 100 })
  // note: quản lý không có danh sách học viên riêng — lấy học viên từ các đánh giá đã có
  const allRows = useApi<{ items: Row[] }>(readOnly ? '/progress-assessments' : null, { pageSize: 100 })
  const memberOptions = readOnly
    ? [...new Map((allRows.data?.items ?? []).map((r) => [r.member.id ?? r.memberId, r.member] as const)).entries()].filter(([id]) => id != null).map(([id, m]) => ({ id: id as number, displayName: m.displayName, memberCode: m.memberCode }))
    : (coachMembers.data?.items ?? []).map((m) => ({ id: m.id, displayName: m.displayName, memberCode: m.memberCode }))
  const [creating, setCreating] = useState(false)
  return (
    <>
      <PageHeader title="Đánh giá tiến bộ" subtitle={readOnly ? 'Chỉ số và nhận xét huấn luyện viên ghi cho học viên sau buổi học.' : 'Ghi nhận chỉ số và nhận xét sau buổi học thực tế.'} actions={readOnly ? undefined : <Button onClick={() => setCreating(true)}><Plus />Tạo đánh giá</Button>} />
      <section className="card filter-card" aria-labelledby="assess-filter-title" style={{ marginBottom: 24 }}>
        <div className="filter-card-copy">
          <h2 id="assess-filter-title" className="card-title">Lọc theo học viên</h2>
          <p className="muted small">Chọn một học viên để xem lịch sử đánh giá và tiến bộ của riêng học viên đó.</p>
        </div>
        <select className="select filter-card-select" aria-label="Lọc theo học viên" value={memberId} onChange={(e) => { setMemberId(e.target.value); setPage(1) }} disabled={!memberOptions.length}>
          <option value="">Tất cả học viên</option>
          {memberOptions.map((m) => <option key={m.id} value={m.id}>{m.displayName}{m.memberCode ? ` · ${m.memberCode}` : ''}</option>)}
        </select>
      </section>
      <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<Empty icon={<ClipboardCheck />} title={memberId ? "Học viên này chưa có đánh giá" : "Chưa có đánh giá"} />}>
        {(d) => <>
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            {d.items.map((a) => <AssessmentCard key={a.id} a={a} subtitle={<><b className="assess-member">{a.member.displayName}</b>{a.member.memberCode ? ` · ${a.member.memberCode}` : ''}{readOnly && a.coach?.displayName ? <> · HLV <b className="assess-member">{a.coach.displayName}</b></> : null}{a.context?.name ? ` · ${a.context.name}` : ''}</>} />)}
          </div>
          {d.total > 20 && <div className="card" style={{ marginTop: 16 }}><Pagination page={page} pageSize={20} total={d.total} onChange={setPage} /></div>}
        </>}
      </QueryState>
      {creating && <AssessmentForm onClose={() => setCreating(false)} />}
    </>
  )
}

function AssessmentForm({ onClose }: { onClose: () => void }) {
  const members = useApi<{ items: CoachMember[] }>('/coaches/me/members', { pageSize: 100 })
  const [memberId, setMemberId] = useState('')
  const sessions = useApi<AssessableSession[]>(memberId ? '/coaches/me/assessable-sessions' : null, { memberId })
  const [sessionKey, setSessionKey] = useState('')
  const [values, setValues] = useState<Record<number, string>>({})
  const [done, setDone] = useState<number[]>([])
  const [comment, setComment] = useState('')
  const [score, setScore] = useState('')
  const [recommendation, setRecommendation] = useState('')
  const [nextDate, setNextDate] = useState('')
  const session = (sessions.data ?? []).find((s) => `${s.type}:${s.id}` === sessionKey)
  const member = members.data?.items?.find((m) => m.id === Number(memberId))
  const save = useAction(() => {
    const enrollment = member?.privateCourses[0]
    return api.post('/progress-assessments', {
      memberId: Number(memberId),
      ...(session!.type === 'GROUP_CLASS' ? { classSessionId: session!.id } : { privateCourseAttendanceId: session!.id, ...(enrollment ? { privateEnrollmentId: enrollment.enrollmentId } : {}), completedWorkoutPlanItemIds: done }),
      coachComment: comment.trim(),
      metricValues: session!.metricDefinitions.filter((m) => values[m.id] !== undefined && values[m.id] !== '').map((m) => ({ definitionId: m.id, value: Number(values[m.id]) })),
      ...(score ? { score: Number(score) } : {}), ...(recommendation.trim() ? { recommendation: recommendation.trim() } : {}), ...(nextDate ? { nextAssessmentDate: nextDate } : {}),
    })
  }, { success: 'Đã lưu đánh giá', invalidate: ['/progress-assessments', '/coaches/me'], onSuccess: onClose })
  const filled = session ? session.metricDefinitions.filter((m) => values[m.id]).length : 0
  return (
    <Modal open onClose={onClose} size="lg" title="Đánh giá tiến bộ" footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} disabled={!session || !comment.trim() || filled === 0} onClick={() => save.mutate()}>Lưu đánh giá</Button></>}>
      <div className="stack">
        <div className="form-grid">
          <Select label="Học viên" placeholder="Chọn học viên" value={memberId} onChange={(e) => { setMemberId(e.target.value); setSessionKey('') }} options={(members.data?.items ?? []).map((m) => ({ value: m.id, label: `${m.displayName} (${m.memberCode})` }))} />
          <Select label="Buổi học" placeholder={memberId ? (sessions.isLoading ? 'Đang tải…' : 'Chọn buổi đã học') : 'Chọn học viên trước'} disabled={!memberId} value={sessionKey} onChange={(e) => { setSessionKey(e.target.value); setValues({}); setDone([]) }}
            options={(sessions.data ?? []).map((s) => ({ value: `${s.type}:${s.id}`, label: `${s.type === 'GROUP_CLASS' ? 'Lớp' : '1–1'} · ${s.name} · ${dateTime(s.startsAt)}` }))} />
        </div>
        {session && (
          <>
            {session.metricDefinitions.length ? (
              <div className="form-grid">{session.metricDefinitions.map((m) => <Input key={m.id} label={`${m.name}${m.unit ? ` (${m.unit})` : ''}`} type="number" min={m.minValue ?? undefined} max={m.maxValue ?? undefined} value={values[m.id] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [m.id]: e.target.value }))} />)}</div>
            ) : <Alert tone="warn">Môn {session.sport.name} chưa có bộ chỉ số đánh giá. Liên hệ quản lý để thiết lập.</Alert>}
            {session.type === 'PRIVATE_COURSE' && session.completedPlanItems.length > 0 && (
              <div className="field"><span className="field-label">Nội dung giáo án đã hoàn thành trong buổi</span>
                <div className="pick-chips" role="group" aria-label="Nội dung giáo án đã hoàn thành">{session.completedPlanItems.map((it) => { const on = done.includes(it.id); return <button key={it.id} type="button" className={`pick-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => setDone((d) => (on ? d.filter((x) => x !== it.id) : [...d, it.id]))}>{on ? <Check /> : <Plus />}{it.title}</button> })}</div>
              </div>
            )}
            <div className="form-grid"><Input label="Điểm tổng (0–100)" type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} /><Input label="Đánh giá tiếp theo" type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} /></div>
            <Textarea label="Nhận xét" required value={comment} onChange={(e) => setComment(e.target.value)} />
            <Textarea label="Khuyến nghị" value={recommendation} onChange={(e) => setRecommendation(e.target.value)} />
          </>
        )}
      </div>
    </Modal>
  )
}

/* ============================== Availability ============================== */
type Calendar = { month: string; shifts: { code: string; startTime: string; endTime: string }[]; submission: { id: number; status: string; revision: number; reviewReason?: string | null; rejectionReason?: string | null; selections: { dayOfWeek: number; shiftCode: string; isAssigned?: boolean }[] }; rules: { minimumShifts: number; minimumDays: number; minimumPerSelectedDay: number; maximumPerDay: number; submitDeadlineDay: number } }

export function CoachAvailability() {
  const [month, setMonth] = useState(addMonths(isoMonth(), 1))
  const query = useApi<Calendar>('/coaches/me/availability-calendar', { month })
  const changes = useApi<unknown>('/coaches/me/availability-change-requests')
  const [draft, setDraft] = useState<string[] | null>(null)
  const [changeOpen, setChangeOpen] = useState(false)
  const [view, setView] = useState<'grid' | 'changes'>('grid')
  const selections = draft ?? (query.data?.submission.selections ?? []).map((s) => `${s.dayOfWeek}:${s.shiftCode}`)
  const assigned = new Set((query.data?.submission.selections ?? []).filter((s) => s.isAssigned).map((s) => `${s.dayOfWeek}:${s.shiftCode}`))
  const editable = ['DRAFT', 'REJECTED'].includes(query.data?.submission.status ?? 'DRAFT')
  const body = { selections: selections.map((k) => { const [d, c] = k.split(':'); return { dayOfWeek: Number(d), shiftCode: c } }) }
  const save = useAction(() => api.put(`/coaches/me/availability-submissions/${month}/draft`, body), { success: 'Đã lưu nháp', invalidate: ['/coaches/me/availability'], onSuccess: () => setDraft(null) })
  const submit = useAction(async () => { await api.put(`/coaches/me/availability-submissions/${month}/draft`, body); return api.post(`/coaches/me/availability-submissions/${month}/submit`) }, { success: 'Đã gửi lịch rảnh để quản lý duyệt', invalidate: ['/coaches/me/availability'], onSuccess: () => setDraft(null) })

  const rules = query.data?.rules
  const perDay = new Map<number, number>()
  selections.forEach((k) => { const d = Number(k.split(':')[0]); perDay.set(d, (perDay.get(d) ?? 0) + 1) })
  const issues = rules ? [
    selections.length < rules.minimumShifts && `Cần ít nhất ${rules.minimumShifts} ca/tuần (đang ${selections.length})`,
    perDay.size < rules.minimumDays && `Cần ít nhất ${rules.minimumDays} ngày (đang ${perDay.size})`,
    [...perDay.values()].some((n) => n < rules.minimumPerSelectedDay) && `Mỗi ngày đã chọn cần ít nhất ${rules.minimumPerSelectedDay} ca`,
    [...perDay.values()].some((n) => n > rules.maximumPerDay) && `Tối đa ${rules.maximumPerDay} ca/ngày`,
  ].filter(Boolean) as string[] : []
  const checks = rules ? [
    { ok: selections.length >= rules.minimumShifts, label: `Tối thiểu ${rules.minimumShifts} ca mỗi tuần`, value: `${selections.length}/${rules.minimumShifts}` },
    { ok: perDay.size >= rules.minimumDays, label: `Rảnh ít nhất ${rules.minimumDays} ngày`, value: `${perDay.size}/${rules.minimumDays}` },
    { ok: perDay.size > 0 && [...perDay.values()].every((n) => n >= rules.minimumPerSelectedDay), label: `Mỗi ngày đã chọn từ ${rules.minimumPerSelectedDay} ca`, value: perDay.size ? `${Math.min(...perDay.values())} ca` : '—' },
    { ok: [...perDay.values()].every((n) => n <= rules.maximumPerDay), label: `Không quá ${rules.maximumPerDay} ca mỗi ngày`, value: `${Math.max(0, ...perDay.values())} ca` },
  ] : []
  const toggle = (key: string) => { if (!editable || assigned.has(key)) return; setDraft((selections.includes(key) ? selections.filter((k) => k !== key) : [...selections, key])) }
  const changeList = asList<{ id: number; month: string; oldDayOfWeek: number; oldShiftCode: string; newDayOfWeek: number; newShiftCode: string; status: string; reason: string; rejectionReason?: string | null; reviewedAt?: string | null; reviewer?: { displayName: string } | null }>(changes.data)
  const [changeView, setChangeView] = useState<(typeof changeList)[number] | null>(null)

  return (
    <>
      <PageHeader title="Lịch rảnh hằng tháng" subtitle={rules ? `Gửi trước ngày ${rules.submitDeadlineDay} hằng tháng cho tháng kế tiếp. Lịch áp dụng lặp lại theo tuần.` : ''} />
      <div style={{ marginBottom: 24 }}>
        <Tabs value={view} onChange={(v) => setView(v as typeof view)} items={[{ value: 'grid', label: 'Chọn ca rảnh', count: selections.length }, { value: 'changes', label: 'Yêu cầu đổi ca', count: changeList.length }]} />
      </div>
      {view === 'grid' && <MonthToolbar month={month} home={addMonths(isoMonth(), 1)} homeLabel="Tháng tới" onChange={(m) => { setMonth(m); setDraft(null) }}
        note={rules ? `Hạn gửi ${String(rules.submitDeadlineDay).padStart(2, '0')}/${addMonths(month, -1).slice(5, 7)}/${addMonths(month, -1).slice(0, 4)} · ${selections.length} ca/tuần` : undefined} />}
      {view === 'grid' && <QueryState query={query}>
        {(cal) => (
          <div className="booking-layout">
            <Card>
              <div className="shift-grid" role="group" aria-label="Lưới ca rảnh">
                <div className="shift-grid-head" />
                {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="shift-grid-head">{DAY_SHORT[d]}</div>)}
                {(cal.shifts.length ? cal.shifts : SHIFTS).map((s) => (
                  <div key={s.code} style={{ display: 'contents' }}>
                    <div className="shift-label"><b>{s.code}</b><span>{s.startTime}–{s.endTime}</span></div>
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                      const key = `${d}:${s.code}`
                      return <button key={key} type="button" className={`shift-cell ${assigned.has(key) ? 'is-locked' : ''}`} aria-pressed={selections.includes(key)} disabled={!editable} aria-label={`${DAY_NAMES[d]} ${s.startTime}`} onClick={() => toggle(key)} />
                    })}
                  </div>
                ))}
              </div>
              <div className="shift-legend">
                <span><i className="is-on" />Đã chọn</span><span><i className="is-locked" />Đã xếp lớp (không thể bỏ)</span><span><i />Chưa chọn</span>
              </div>
            </Card>
            <aside className="booking-box" aria-label="Kiểm tra quy tắc">
              <div className="stack" style={{ ['--gap' as string]: '16px' }}>
                <div className="card booking-fee">
                  <span className="muted small">Ca rảnh mỗi tuần</span>
                  <b className="booking-price tabular">{selections.length}{rules && <small className="booking-price-sub">/{rules.minimumShifts}</small>}</b>
                </div>
                <div className="card rule-check">
                  <div className="rule-check-head"><b>Quy tắc</b><span className={checks.every((c) => c.ok) ? 'is-ok' : 'is-fail'}>Đạt {checks.filter((c) => c.ok).length}/{checks.length}</span></div>
                  <ul>{checks.map((c) => <li key={c.label} className={c.ok ? 'is-ok' : 'is-fail'}><span className="rule-check-icon">{c.ok ? <Check /> : <X />}</span><span className="rule-check-label">{c.label}</span><span className="rule-check-value">{c.value}</span></li>)}</ul>
                </div>
                <div className="card card-body stack">
                  <div className="stack" style={{ ['--gap' as string]: '10px' }}>
                    <div className="row-between small"><span className="muted">Trạng thái</span><StatusChip status={cal.submission.status} /></div>
                    {rules && <div className="row-between small"><span className="muted">Hạn gửi</span><b>{`${String(rules.submitDeadlineDay).padStart(2, '0')}/${addMonths(month, -1).slice(5, 7)}/${addMonths(month, -1).slice(0, 4)}`}</b></div>}
                  </div>
                  {(cal.submission.reviewReason || cal.submission.rejectionReason) && <p className="assess-comment is-reject"><b>Lý do từ chối:</b> {cal.submission.reviewReason ?? cal.submission.rejectionReason}</p>}
                  {editable ? <div className="stack" style={{ ['--gap' as string]: '10px' }}>
                    <Button block loading={submit.isPending} disabled={issues.length > 0} onClick={() => submit.mutate()}><Send />Gửi duyệt</Button>
                    <Button block variant="secondary" loading={save.isPending} onClick={() => save.mutate()}><Save />Lưu nháp</Button>
                  </div> : cal.submission.status === 'APPROVED' && <Button block variant="secondary" onClick={() => setChangeOpen(true)}><Repeat2 />Yêu cầu đổi ca</Button>}
                  <p className="booking-note"><Clock size={16} aria-hidden="true" /><span>{editable ? 'Sau khi gửi, lịch sẽ khóa chỉnh sửa cho tới khi quản lý duyệt hoặc từ chối.' : cal.submission.status === 'SUBMITTED' ? 'Lịch đang chờ quản lý duyệt.' : 'Lịch đã được duyệt. Muốn đổi ca hãy gửi yêu cầu đổi ca.'}</span></p>
                </div>
              </div>
            </aside>
          </div>
        )}
      </QueryState>}
      {view === 'changes' && <Card pad={false}>
        <DataTable rows={changeList} rowKey={(r) => r.id} empty={<Empty icon={<Repeat2 />} title="Chưa có yêu cầu đổi ca" />} columns={[
          { key: 'm', header: 'Tháng', render: (r) => <b>{monthLabel(String(r.month).slice(0, 7))}</b> },
          { key: 'o', header: 'Ca cũ', render: (r) => `${DAY_SHORT[r.oldDayOfWeek]} · ${r.oldShiftCode}` },
          { key: 'n', header: 'Ca mới', render: (r) => `${DAY_SHORT[r.newDayOfWeek]} · ${r.newShiftCode}` },
          { key: 'r', header: 'Lý do', render: (r) => <span className="small muted">{r.reason}</span> },
          { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
          { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => r.status === 'APPROVED' || r.status === 'REJECTED' ? <Button size="sm" variant="secondary" onClick={() => setChangeView(r)}><Eye />Xem phản hồi</Button> : null },
        ]} />
      </Card>}
      <Modal open={!!changeView} onClose={() => setChangeView(null)} title={<span className="row" style={{ ['--gap' as string]: '10px' }}>Phản hồi yêu cầu đổi ca{changeView && <StatusChip status={changeView.status} />}</span>} description={changeView ? monthLabel(String(changeView.month).slice(0, 7)) : undefined}
        footer={<Button variant="secondary" onClick={() => setChangeView(null)}>Đóng</Button>}>
        {changeView && <div className="confirm-summary"><Kv items={[
          ['Đổi từ → sang', `${DAY_SHORT[changeView.oldDayOfWeek]} · ${changeView.oldShiftCode} → ${DAY_SHORT[changeView.newDayOfWeek]} · ${changeView.newShiftCode}`],
          ['Lý do xin đổi', changeView.reason],
          ...(changeView.status === 'REJECTED' ? [['Lý do từ chối', changeView.rejectionReason || '—'] as [string, string]] : []),
          ['Người duyệt', changeView.reviewer?.displayName ?? '—'],
          ['Thời điểm', changeView.reviewedAt ? dateTime(changeView.reviewedAt) : '—'],
        ]} /></div>}
      </Modal>
      {changeOpen && <ChangeRequestModal month={month} current={selections} onClose={() => setChangeOpen(false)} />}
    </>
  )
}

function ChangeRequestModal({ month, current, onClose }: { month: string; current: string[]; onClose: () => void }) {
  const [oldKey, setOldKey] = useState('')
  const [newDay, setNewDay] = useState('1')
  const [newShift, setNewShift] = useState('S1')
  const [reason, setReason] = useState('')
  const action = useAction(() => { const [od, oc] = oldKey.split(':'); return api.post('/coaches/me/availability-change-requests', { month, oldDayOfWeek: Number(od), oldShiftCode: oc, newDayOfWeek: Number(newDay), newShiftCode: newShift, reason: reason.trim() }) }, {
    success: 'Đã gửi yêu cầu đổi ca', invalidate: ['/coaches/me/availability'], onSuccess: onClose,
  })
  return (
    <Modal open onClose={onClose} title="Yêu cầu đổi ca" description={monthLabel(month)} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={action.isPending} disabled={!oldKey || reason.trim().length < 10} onClick={() => action.mutate()}>Gửi</Button></>}>
      <div className="stack">
        <Select label="Ca hiện tại" placeholder="Chọn ca muốn đổi" value={oldKey} onChange={(e) => setOldKey(e.target.value)} options={current.map((k) => { const [d, c] = k.split(':'); return { value: k, label: `${DAY_NAMES[Number(d)]} · ${c}` } })} />
        <div className="form-grid">
          <Select label="Ngày mới" value={newDay} onChange={(e) => setNewDay(e.target.value)} options={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: d, label: DAY_NAMES[d] }))} />
          <Select label="Ca mới" value={newShift} onChange={(e) => setNewShift(e.target.value)} options={SHIFTS.map((s) => ({ value: s.code, label: `${s.code} · ${s.startTime}–${s.endTime}` }))} />
        </div>
        <Textarea label="Lý do" required hint="Tối thiểu 10 ký tự" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  )
}

/* ============================== Absences ============================== */
export function CoachAbsences() {
  const [tab, setTab] = useState<'group' | 'private'>('group')
  const group = useApi<unknown>('/coach-absences/me')
  const priv = useApi<unknown>('/coach-absences/private/me')
  const [dlg, setDlg] = useState(false)
  const [kind, setKind] = useState<'group' | 'private'>('group')
  const [pickKey, setPickKey] = useState('')
  const [reason, setReason] = useState('')
  const range = useMemo(() => { const f = new Date(); return { from: f.toISOString(), to: addDays(f, 28).toISOString() } }, [dlg])
  const groupSessions = useApi<CoachSession[]>(dlg && kind === 'group' ? '/coaches/me/sessions' : null, range)
  const privSessions = useApi<unknown>(dlg && kind === 'private' ? '/coach-absences/private/me/sessions' : null)
  const openDlg = () => { setKind(tab); setPickKey(''); setReason(''); setDlg(true) }
  const closeDlg = () => { setDlg(false); setPickKey(''); setReason('') }
  const done = () => { closeDlg(); setTab(kind) }
  const requestGroup = useAction((input: { sessionId: number; reason: string }) => api.post('/coach-absences/me', input), { success: 'Đã gửi yêu cầu nghỉ buổi lớp nhóm', invalidate: ['/coach-absences'], onSuccess: done })
  const request = useAction((input: { scheduleId: number; sessionDate: string; reason: string }) => api.post('/coach-absences/private/me', input), { success: 'Đã gửi yêu cầu nghỉ buổi 1–1', invalidate: ['/coach-absences'], onSuccess: done })
  type Row = { id: number; status: string; reason: string; createdAt?: string; reviewReason?: string | null; session?: { id?: number; startsAt: string; groupClass?: { name: string } }; sessionDate?: string; schedule?: { enrollment?: { privateCourse?: { name: string } } } }
  const rows = asList<Row>(tab === 'group' ? group.data : priv.data)
  const [reviewView, setReviewView] = useState<Row | null>(null)
  const sessions = asList<{ scheduleId: number; sessionDate: string; startsAt: string; courseName?: string; name?: string }>(privSessions.data)
  const sKey = (x: { scheduleId: number; sessionDate: string }) => `${x.scheduleId}|${x.sessionDate.slice(0, 10)}`
  const requested = new Set(asList<Row>(group.data).map((r) => r.session?.id))
  const groupOpts = asList<CoachSession>(groupSessions.data).filter((x) => x.status === 'SCHEDULED' && new Date(x.startsAt) > new Date() && !requested.has(x.id))
  const opts = kind === 'group'
    ? groupOpts.map((x) => ({ value: `g${x.id}`, label: `${date(x.startsAt)} · ${time(x.startsAt)} — ${x.class.name}` }))
    : sessions.map((x) => ({ value: sKey(x), label: `${date(x.startsAt)} · ${time(x.startsAt)} — ${x.courseName ?? x.name ?? ''}` }))
  const loadingOpts = kind === 'group' ? groupSessions.isLoading : privSessions.isLoading
  const picked = sessions.find((x) => sKey(x) === pickKey)
  const pickedGroup = groupOpts.find((x) => `g${x.id}` === pickKey)
  const canSend = (kind === 'group' ? !!pickedGroup : !!picked) && reason.trim().length >= 3
  const send = () => { const r = reason.trim(); if (kind === 'group') { if (pickedGroup) requestGroup.mutate({ sessionId: pickedGroup.id, reason: r }) } else if (picked) request.mutate({ scheduleId: picked.scheduleId, sessionDate: picked.sessionDate.slice(0, 10), reason: r }) }
  return (
    <>
      <PageHeader title="Xin nghỉ dạy" subtitle="Gửi yêu cầu nghỉ buổi lớp nhóm hoặc khóa 1–1 để quản lý duyệt và sắp xếp dạy thay." actions={<Button onClick={openDlg}><CalendarX2 />Gửi yêu cầu</Button>} />
      <div style={{ marginBottom: 24 }}>
        <Tabs value={tab} onChange={(v) => setTab(v as typeof tab)} items={[{ value: 'group', label: 'Lớp nhóm', count: asList(group.data).length }, { value: 'private', label: 'Khóa 1–1', count: asList(priv.data).length }]} />
      </div>
      <Card pad={false}>
        <DataTable rows={rows} rowKey={(r) => r.id} empty={<Empty icon={<CalendarDays />} title="Chưa có yêu cầu nghỉ" />} columns={[
          { key: 'n', header: 'Buổi', render: (r) => <b>{r.session?.groupClass?.name ?? r.schedule?.enrollment?.privateCourse?.name ?? '—'}</b> },
          { key: 'd', header: 'Thời gian', render: (r) => r.session ? dateTime(r.session.startsAt) : date(r.sessionDate) },
          { key: 'r', header: 'Lý do', render: (r) => <span className="small muted">{r.reason}</span> },
          { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
          { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => r.status !== 'PENDING' && r.reviewReason ? <Button size="sm" variant="secondary" onClick={() => setReviewView(r)}><Eye />Xem phản hồi</Button> : null },
        ]} />
      </Card>
      <Modal open={dlg} onClose={closeDlg} title="Xin nghỉ dạy" description="Chọn buổi sắp tới và ghi lý do để quản lý duyệt."
        footer={<><Button variant="secondary" onClick={closeDlg}>Hủy</Button><Button loading={request.isPending || requestGroup.isPending} disabled={!canSend} onClick={send}><Send />Gửi yêu cầu</Button></>}>
        <div style={{ display: 'grid', gap: 16 }}>
          <Select label="Loại buổi" required options={[{ value: 'group', label: 'Lớp nhóm' }, { value: 'private', label: 'Khóa 1–1' }]} value={kind} onChange={(ev) => { setKind(ev.target.value as typeof kind); setPickKey('') }} />
          <Select label="Buổi" required disabled={!opts.length} placeholder={loadingOpts ? 'Đang tải…' : opts.length ? 'Chọn buổi' : `Không có buổi ${kind === 'group' ? 'lớp nhóm' : '1–1'} sắp tới`} options={opts} value={pickKey} onChange={(ev) => setPickKey(ev.target.value)} />
          {kind === 'group' && <Note>Chỉ hiện buổi lớp nhóm chưa diễn ra trong 4 tuần tới và chưa gửi yêu cầu nghỉ. Quản lý sẽ duyệt và sắp xếp HLV dạy thay.</Note>}
          <Textarea label="Lý do" required value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="Tối thiểu 3 ký tự" />
        </div>
      </Modal>
      <Modal open={!!reviewView} onClose={() => setReviewView(null)} title={<span className="row" style={{ ['--gap' as string]: '10px' }}>Phản hồi của quản lý{reviewView && <StatusChip status={reviewView.status} />}</span>} description={reviewView ? (reviewView.session?.groupClass?.name ?? reviewView.schedule?.enrollment?.privateCourse?.name) : undefined}
        footer={<Button variant="secondary" onClick={() => setReviewView(null)}>Đóng</Button>}>
        {reviewView && <div className="confirm-summary"><Kv items={[
          ['Thời gian', reviewView.session ? dateTime(reviewView.session.startsAt) : date(reviewView.sessionDate)],
          ['Lý do xin nghỉ', reviewView.reason],
          [reviewView.status === 'REJECTED' ? 'Lý do từ chối' : 'Ghi chú', reviewView.reviewReason || '—'],
        ]} /></div>}
      </Modal>
    </>
  )
}

