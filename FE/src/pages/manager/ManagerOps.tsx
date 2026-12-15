import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Eye, Pause, TrendingDown, TrendingUp, Archive, FilePen, DoorOpen, Lock, Play, XCircle, CalendarClock, Check, CheckCircle2, CalendarDays, CalendarPlus, Clock, Dumbbell, IdCard, Pencil, Plus, Ruler, Trash2, Trophy, UserPlus, UserRound, Users, Wallet, Warehouse, X } from 'lucide-react'
import { Alert, Avatar, Button, Card, Chip, ConfirmDialog, DataTable, Empty, ErrorState, Input, Kv, Loading, Modal, PageHeader, Progress, QueryState, SearchInput, Select, StatusChip, Textarea, Note } from '@/components/ui'
import { ImageUpload } from '@/components/ImageUpload'
import { useAction, useApi } from '@/lib/hooks'
import { api, asList } from '@/lib/api'
import { DAY_NAMES, DAY_SHORT, date, dateTime, isoToLocal, money, time } from '@/lib/format'
import { useForm } from '@/lib/form'
import { sportImage } from '@/lib/images'

type Sport = { id: number; name: string; description?: string | null; imageUrl?: string | null; isActive: boolean; passingScore?: string | number | null }
type Room = { id: number; code: string; name: string; capacity: number; location?: string | null; imageUrl?: string | null; status: string }
type CoachOpt = { userId: number; user: { id: number; displayName: string; avatarUrl?: string | null }; coachSports: { sport: { id: number; name: string } }[] }

const useSports = () => useApi<Sport[]>('/sports')
export const useRooms = () => useApi<Room[]>('/rooms')
const useCoaches = (sportId?: number | string) => useApi<CoachOpt[]>('/coaches', { sportId: sportId || undefined })

const statusOptions = (keys: string[], labels: Record<string, string>) => keys.map((k) => ({ value: k, label: labels[k] ?? k }))
const CLASS_STATUS_LABEL: Record<string, string> = { DRAFT: 'Bản nháp', OPEN: 'Mở đăng ký', CLOSED: 'Đóng đăng ký', IN_PROGRESS: 'Đang diễn ra', COMPLETED: 'Hoàn thành', CANCELLED: 'Hủy lớp' }
const COURSE_STATUS_LABEL: Record<string, string> = { DRAFT: 'Bản nháp', ACTIVE: 'Đang bán', INACTIVE: 'Ngưng bán', ARCHIVED: 'Lưu trữ' }

/* ============================== Sports ============================== */
export function ManagerSports() {
  const query = useSports()
  const [edit, setEdit] = useState<Sport | 'new' | null>(null)
  const [metrics, setMetrics] = useState<Sport | null>(null)
  const [del, setDel] = useState<Sport | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const kw = q.trim().toLowerCase()
  const all = query.data ?? []
  const match = (s: Sport) => (!status || (status === 'ACTIVE') === s.isActive) && (!kw || [s.name, s.description].some((v) => v?.toLowerCase().includes(kw)))
  const remove = useAction((id: number) => api.delete(`/sports/${id}`), { success: 'Đã xóa vĩnh viễn môn', invalidate: ['/sports'], onSuccess: () => setDel(null) })
  // Tạm ngưng: ẩn môn khi tạo lớp/khóa mới, giữ nguyên dữ liệu cũ (khác với xóa vĩnh viễn)
  const toggleActive = useAction((sp: Sport) => api.put(`/sports/${sp.id}`, { isActive: !sp.isActive }), { success: 'Đã cập nhật trạng thái môn', invalidate: ['/sports'] })
  return (
    <>
      <PageHeader title="Môn thể thao" subtitle="Danh mục môn, ảnh đại diện và bộ chỉ số đánh giá tiến bộ." actions={<Button onClick={() => setEdit('new')}><Plus />Thêm môn</Button>} />
      <div className="card toolbar" style={{ marginBottom: 24 }}>
        <SearchInput value={q} onChange={setQ} placeholder="Tìm theo tên môn hoặc mô tả…" />
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái">
          <option value="">Mọi trạng thái ({all.length})</option>
          <option value="ACTIVE">Hoạt động ({all.filter((s) => s.isActive).length})</option>
          <option value="INACTIVE">Tạm ngưng ({all.filter((s) => !s.isActive).length})</option>
        </select>
      </div>
      <QueryState query={query} isEmpty={(d) => !d.filter(match).length} empty={<div className="card"><Empty icon={<Trophy />} title={all.length ? 'Không có môn phù hợp' : 'Chưa có môn nào'}>{all.length ? 'Thử từ khóa hoặc trạng thái khác.' : undefined}</Empty></div>}>
        {(list) => (
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            {list.filter(match).map((s) => (
              <article key={s.id} className={`reg-card card enroll-card fit-card${s.isActive ? '' : ' sport-off'}`}>
                <div className="reg-media">
                  <img src={sportImage(s.name, s.id, s.imageUrl)} alt="" loading="lazy" />
                </div>
                <div className="reg-body">
                  <header className="reg-head"><h3>{s.name}</h3><Chip tone={s.isActive ? 'lime' : 'gray'}>{s.isActive ? 'Hoạt động' : 'Tạm ngưng'}</Chip></header>
                  <p className={`enroll-desc${s.description ? '' : ' is-empty'}`} title={s.description ?? undefined}>{s.description || 'Chưa có mô tả.'}</p>
                  <footer className="reg-foot">
                    <span className="sport-meta"><Trophy />Điểm đạt<b>{s.passingScore != null ? String(s.passingScore) : '—'}</b></span>
                    <div className="row">
                      <Button size="sm" variant="secondary" onClick={() => setEdit(s)}><Pencil />Sửa</Button>
                      <Button size="sm" variant="primary-soft" onClick={() => setMetrics(s)}><Ruler />Chỉ số đánh giá</Button>
                      <Button size="sm" variant="secondary" loading={toggleActive.isPending && toggleActive.variables?.id === s.id} onClick={() => toggleActive.mutate(s)}>{s.isActive ? <><Pause />Tạm ngưng</> : <><Play />Kích hoạt</>}</Button>
                      <Button size="sm" variant="danger-soft" className="is-outlined" onClick={() => setDel(s)} aria-label={`Xóa vĩnh viễn ${s.name}`}><Trash2 />Xóa</Button>
                    </div>
                  </footer>
                </div>
              </article>
            ))}
          </div>
        )}
      </QueryState>
      {edit && <SportForm sport={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {metrics && <MetricsModal sport={metrics} onClose={() => setMetrics(null)} />}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} tone="danger" title={`Xóa vĩnh viễn môn ${del?.name}?`} message="Môn bị xóa hẳn khỏi hệ thống và không khôi phục được. Môn đang có lớp hoặc khóa học thì không xóa được — khi đó hãy dùng Tạm ngưng: môn bị ẩn khi tạo lớp/khóa mới nhưng dữ liệu cũ vẫn giữ." confirmLabel="Xóa vĩnh viễn" loading={remove.isPending} onConfirm={() => del && remove.mutate(del.id)} />
    </>
  )
}

function SportForm({ sport, onClose }: { sport: Sport | null; onClose: () => void }) {
  const form = useForm({ name: sport?.name ?? '', description: sport?.description ?? '', imageUrl: sport?.imageUrl ?? '', isActive: sport?.isActive ?? true, passingScore: sport?.passingScore != null ? String(sport.passingScore) : '' }, (v) => ({ name: v.name.trim().length < 2 ? 'Tên môn cần ít nhất 2 ký tự' : undefined }))
  const save = useAction(() => {
    const v = form.values
    const body = { name: v.name.trim(), description: v.description.trim() || null, imageUrl: v.imageUrl || null, isActive: v.isActive, passingScore: v.passingScore === '' ? null : Number(v.passingScore) }
    return sport ? api.put(`/sports/${sport.id}`, body) : api.post('/sports', body)
  }, { success: 'Đã lưu môn thể thao', invalidate: ['/sports'], silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title={sport ? 'Sửa môn' : 'Thêm môn'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <Input label="Tên môn" required {...form.bind('name')} />
        <Textarea label="Mô tả" {...form.bind('description')} />
        <ImageUpload label="Ảnh môn" purpose="sport" value={form.values.imageUrl} onChange={(u) => form.set('imageUrl', u ?? '')} />
        <div className="form-grid">
          <Input label="Điểm đạt (0–100)" type="number" min={0} max={100} {...form.bind('passingScore')} />
          <div className="field"><label className="field-label"><span>Trạng thái</span></label><label className={`status-toggle${form.values.isActive ? ' is-on' : ''}`}><span className="status-toggle-copy"><b>{form.values.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}</b></span><span className="switch"><input type="checkbox" role="switch" aria-label="Đang hoạt động" checked={form.values.isActive} onChange={(e) => form.set('isActive', e.target.checked)} /></span></label></div>
        </div>
      </div>
    </Modal>
  )
}

type Metric = { id: number; code: string; name: string; unit: string; minValue: number; maxValue: number; direction: string; isRequired: boolean; isActive: boolean; displayOrder: number }
const slugCode = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'm_$1')
function MetricsModal({ sport, onClose }: { sport: Sport; onClose: () => void }) {
  const query = useApi<Metric[]>(`/sports/${sport.id}/assessment-metrics`)
  const blank = { code: '', name: '', unit: '', minValue: '0', maxValue: '100', direction: 'HIGHER_IS_BETTER' }
  const [draft, setDraft] = useState(blank)
  const [codeTouched, setCodeTouched] = useState(false)
  const list = asList<Metric>(query.data)
  const create = useAction(() => api.post(`/sports/${sport.id}/assessment-metrics`, { ...draft, name: draft.name.trim(), unit: draft.unit.trim(), minValue: Number(draft.minValue), maxValue: Number(draft.maxValue), displayOrder: list.length }), { success: 'Đã thêm chỉ số', invalidate: [`/sports/${sport.id}`], onSuccess: () => { setDraft(blank); setCodeTouched(false) } })
  const toggle = useAction((m: Metric) => api.patch(`/sports/${sport.id}/assessment-metrics/${m.id}`, { isActive: !m.isActive }), { invalidate: [`/sports/${sport.id}`] })
  const codeOk = /^[a-z][a-z0-9_]*$/.test(draft.code)
  const rangeOk = Number(draft.minValue) < Number(draft.maxValue)
  const valid = codeOk && draft.name.trim().length >= 2 && !!draft.unit.trim() && rangeOk && !list.some((m) => m.code === draft.code)
  return (
    <Modal open onClose={onClose} size="lg" title={`Chỉ số đánh giá · ${sport.name}`} description="HLV nhập các chỉ số này khi đánh giá tiến bộ học viên." footer={<><Button variant="secondary" onClick={onClose}>Đóng</Button><Button disabled={!valid} loading={create.isPending} onClick={() => create.mutate()}><Plus />Thêm chỉ số</Button></>}>
      <div className="stack" style={{ ['--gap' as string]: '22px' }}>
        <section>
          <div className="form-grid">
            <Input label="Tên hiển thị" placeholder="vd: Chạy 100m" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value, ...(codeTouched ? {} : { code: slugCode(e.target.value) }) })} />
            <Input label="Mã chỉ số" placeholder="vd: sprint_100m" error={draft.code && !codeOk ? 'Bắt đầu bằng chữ, chỉ gồm a–z, 0–9, _' : list.some((m) => m.code === draft.code) ? 'Mã đã tồn tại' : undefined} value={draft.code} onChange={(e) => { setCodeTouched(true); setDraft({ ...draft, code: e.target.value }) }} />
            <Input label="Đơn vị" placeholder="giây, kg, lần…" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} />
            <Select label="Hướng đánh giá" value={draft.direction} onChange={(e) => setDraft({ ...draft, direction: e.target.value })} options={[{ value: 'HIGHER_IS_BETTER', label: 'Cao hơn tốt hơn' }, { value: 'LOWER_IS_BETTER', label: 'Thấp hơn tốt hơn' }]} />
            <Input label="Tối thiểu" type="number" value={draft.minValue} onChange={(e) => setDraft({ ...draft, minValue: e.target.value })} />
            <Input label="Tối đa" type="number" error={!rangeOk ? 'Phải lớn hơn tối thiểu' : undefined} value={draft.maxValue} onChange={(e) => setDraft({ ...draft, maxValue: e.target.value })} />
          </div>
        </section>
        <section>
          <QueryState query={query} isEmpty={() => !list.length} empty={<div className="card card-body"><Empty icon={<Ruler />} title="Chưa có chỉ số">Thêm chỉ số đầu tiên bằng form phía trên.</Empty></div>}>
            {() => (
              <div className="adj-box">
              <div className="adj-box-head"><b>Chỉ số đánh giá</b><Chip tone="blue">{list.length}</Chip></div>
              <ol className="metric-list is-flush">
                {list.map((m) => (
                  <li key={m.id} className={m.isActive ? '' : 'is-off'}>
                    <span className="metric-dir" title={m.direction === 'HIGHER_IS_BETTER' ? 'Cao hơn tốt hơn' : 'Thấp hơn tốt hơn'}>{m.direction === 'HIGHER_IS_BETTER' ? <TrendingUp /> : <TrendingDown />}</span>
                    <span className="occ-info grow">
                      <span className="occ-title"><b>{m.name}</b><code className="metric-code">{m.code}</code>{!m.isActive && <Chip tone="gray">Đã tắt</Chip>}</span>
                      <span className="muted xs">{m.minValue}–{m.maxValue} {m.unit} · {m.direction === 'HIGHER_IS_BETTER' ? 'Cao hơn tốt hơn' : 'Thấp hơn tốt hơn'}</span>
                    </span>
                    <label className="switch" title={m.isActive ? 'Đang dùng' : 'Đã tắt'}><input type="checkbox" role="switch" checked={m.isActive} disabled={toggle.isPending && toggle.variables?.id === m.id} onChange={() => toggle.mutate(m)} aria-label={`${m.isActive ? 'Tắt' : 'Bật'} chỉ số ${m.name}`} /></label>
                  </li>
                ))}
              </ol>
              </div>
            )}
          </QueryState>
        </section>
      </div>
    </Modal>
  )
}

/* ============================== Rooms ============================== */
const ROOM_STATUS_LABEL: Record<string, string> = { AVAILABLE: 'Sẵn sàng', MAINTENANCE: 'Bảo trì', INACTIVE: 'Ngưng sử dụng' }
export function ManagerRooms() {
  const query = useRooms()
  const [edit, setEdit] = useState<Room | 'new' | null>(null)
  const [del, setDel] = useState<Room | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const kw = q.trim().toLowerCase()
  const all = query.data ?? []
  const count = (st: string) => all.filter((r) => r.status === st).length
  const match = (r: Room) => (!status || r.status === status) && (!kw || [r.code, r.name, r.location].some((v) => v?.toLowerCase().includes(kw)))
  const remove = useAction((id: number) => api.delete(`/rooms/${id}`), { success: 'Đã xóa phòng', invalidate: ['/rooms'], onSuccess: () => setDel(null) })
  return (
    <>
      <PageHeader title="Phòng tập" subtitle="Sức chứa, vị trí và trạng thái bảo trì của từng phòng." actions={<Button onClick={() => setEdit('new')}><Plus />Thêm phòng</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Tìm theo mã, tên phòng hoặc vị trí…" />
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái">
            <option value="">Mọi trạng thái ({all.length})</option>
            {Object.entries(ROOM_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v} ({count(k)})</option>)}
          </select>
        </div>
        <QueryState query={query} isEmpty={(d) => !d.filter(match).length} empty={<Empty icon={<Warehouse />} title={all.length ? 'Không có phòng phù hợp' : 'Chưa có phòng'}>{all.length ? 'Thử từ khóa hoặc trạng thái khác.' : undefined}</Empty>}>
          {(list) => <DataTable rows={list.filter(match)} rowKey={(r) => r.id} columns={[
            { key: 'c', header: 'Mã', render: (r) => <Chip tone="ink">{r.code}</Chip> },
            { key: 'n', header: 'Tên phòng', render: (r) => <div className="row" style={{ ['--gap' as string]: '10px', flexWrap: 'nowrap' }}><span className="room-thumb">{r.imageUrl ? <img src={r.imageUrl} alt="" loading="lazy" /> : <Warehouse aria-hidden="true" />}</span><b>{r.name}</b></div> },
            { key: 'cap', header: 'Sức chứa', render: (r) => `${r.capacity} người` },
            { key: 'l', header: 'Vị trí', render: (r) => <span className="muted small">{r.location ?? '—'}</span> },
            { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
            { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <div className="row"><Button size="sm" variant="secondary" onClick={() => setEdit(r)}><Pencil />Sửa</Button><Button size="sm" variant="danger-soft" className="is-outlined" onClick={() => setDel(r)}><Trash2 />Xóa</Button></div> },
          ]} />}
        </QueryState>
      </Card>
      {edit && <RoomForm room={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} tone="danger" title={`Xóa phòng ${del?.name}?`} message="Phòng sẽ bị xóa vĩnh viễn. Không xóa được phòng đang được dùng cho lớp hoặc buổi học — khi đó hãy chuyển sang trạng thái Ngưng sử dụng." confirmLabel="Xóa" loading={remove.isPending} onConfirm={() => del && remove.mutate(del.id)} />
    </>
  )
}

function RoomForm({ room, onClose }: { room: Room | null; onClose: () => void }) {
  const form = useForm({ code: room?.code ?? '', name: room?.name ?? '', capacity: String(room?.capacity ?? 20), location: room?.location ?? '', imageUrl: room?.imageUrl ?? '', status: room?.status ?? 'AVAILABLE' }, (v) => ({
    code: !v.code.trim() ? 'Nhập mã phòng' : undefined, name: !v.name.trim() ? 'Nhập tên phòng' : undefined, capacity: !(Number(v.capacity) > 0) ? 'Sức chứa phải lớn hơn 0' : undefined,
  }))
  const save = useAction(() => { const v = form.values; const body = { code: v.code.trim(), name: v.name.trim(), capacity: Number(v.capacity), location: v.location.trim() || null, imageUrl: v.imageUrl || null, status: v.status }; return room ? api.put(`/rooms/${room.id}`, body) : api.post('/rooms', body) }, { success: 'Đã lưu phòng', invalidate: ['/rooms'], silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title={room ? 'Sửa phòng' : 'Thêm phòng'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <div className="form-grid">
          <Input label="Mã phòng" required {...form.bind('code')} />
          <Input label="Tên phòng" required {...form.bind('name')} />
          <Input label="Sức chứa" type="number" required {...form.bind('capacity')} />
          <Select label="Trạng thái" options={statusOptions(['AVAILABLE', 'MAINTENANCE', 'INACTIVE'], ROOM_STATUS_LABEL)} {...form.bind('status')} />
        </div>
        <Input label="Vị trí" placeholder="VD: Tầng 2, khu B" {...form.bind('location')} />
        <ImageUpload label="Ảnh phòng" purpose="room" value={form.values.imageUrl} onChange={(u) => form.set('imageUrl', u ?? '')} />
      </div>
    </Modal>
  )
}

/* ============================== Group classes ============================== */
type GroupClass = { id: number; name: string; description?: string | null; capacity: number; totalSessions?: number | null; sessionsPerWeek?: number | null; tuitionFee: string; registrationOpenAt: string; registrationCloseAt: string; startDate: string; endDate: string; status: string; sportId: number; coachId: number; sport?: { name: string; imageUrl?: string | null }; coach?: { user: { displayName: string } }; _count?: { registrations?: number; sessions?: number } }

export function ManagerClasses() {
  const navigate = useNavigate()
  const query = useApi<GroupClass[]>('/group-classes')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<GroupClass | 'new' | null>(null)
  const list = (query.data ?? []).filter((c) => (!status || c.status === status) && (!q || c.name.toLowerCase().includes(q.toLowerCase())))
  const counts = (query.data ?? []).reduce<Record<string, number>>((m, c) => ({ ...m, [c.status]: (m[c.status] ?? 0) + 1 }), {})
  return (
    <>
      <PageHeader title="Lớp nhóm" subtitle="Tạo lớp, phân công HLV, xếp lịch buổi học và điều phối trạng thái." actions={<Button onClick={() => setEdit('new')}><Plus />Tạo lớp</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Tìm lớp…" />
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái">
            <option value="">Mọi trạng thái ({query.data?.length ?? 0})</option>
            {['DRAFT', 'OPEN', 'IN_PROGRESS', 'CLOSED', 'COMPLETED', 'CANCELLED'].map((s) => <option key={s} value={s}>{CLASS_STATUS_LABEL[s]} ({counts[s] ?? 0})</option>)}
          </select>
        </div>
        <QueryState query={query} isEmpty={() => !list.length} empty={<Empty title="Không có lớp phù hợp" />}>
          {() => <DataTable rows={list} rowKey={(r) => r.id} onRowClick={(r) => navigate(`/manager/classes/${r.id}`)} columns={[
            { key: 'n', header: 'Lớp', render: (r) => <div><b>{r.name}</b><div className="xs muted">{r.sport?.name}</div></div> },
            { key: 'c', header: 'HLV', render: (r) => r.coach?.user.displayName ?? '—' },
            { key: 'd', header: 'Thời gian', render: (r) => <span className="small">{date(r.startDate)} – {date(r.endDate)}</span> },
            { key: 'cap', header: 'Học viên', render: (r) => `${r._count?.registrations ?? '—'}/${r.capacity}` },
            { key: 'f', header: 'Học phí', render: (r) => <b>{money(r.tuitionFee)}</b> },
            { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
          ]} />}
        </QueryState>
      </Card>
      {edit && <ClassForm groupClass={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onCreated={(id) => navigate(`/manager/classes/${id}`)} />}
    </>
  )
}

function ClassForm({ groupClass: g, onClose, onCreated }: { groupClass: GroupClass | null; onClose: () => void; onCreated?: (id: number) => void }) {
  const sports = useSports()
  const form = useForm({
    name: g?.name ?? '', description: g?.description ?? '', sportId: g ? String(g.sportId) : '', coachId: g ? String(g.coachId) : '', capacity: String(g?.capacity ?? 20), tuitionFee: g ? String(Number(g.tuitionFee)) : '1500000',
    totalSessions: g?.totalSessions ? String(g.totalSessions) : '12', sessionsPerWeek: g?.sessionsPerWeek ? String(g.sessionsPerWeek) : '2',
    registrationOpenAt: isoToLocal(g?.registrationOpenAt), registrationCloseAt: isoToLocal(g?.registrationCloseAt), startDate: g?.startDate.slice(0, 10) ?? '', endDate: g?.endDate.slice(0, 10) ?? '',
  }, (v) => ({
    name: v.name.trim().length < 2 ? 'Nhập tên lớp' : undefined, sportId: !v.sportId ? 'Chọn môn' : undefined, coachId: !v.coachId ? 'Chọn HLV' : undefined,
    registrationOpenAt: !v.registrationOpenAt ? 'Chọn thời gian mở' : undefined, registrationCloseAt: !v.registrationCloseAt ? 'Chọn thời gian đóng' : v.registrationCloseAt <= v.registrationOpenAt ? 'Phải sau thời gian mở' : undefined,
    startDate: !v.startDate ? 'Chọn ngày khai giảng' : undefined, endDate: !v.endDate ? 'Chọn ngày kết thúc' : v.endDate < v.startDate ? 'Phải sau ngày khai giảng' : undefined,
    sessionsPerWeek: Number(v.sessionsPerWeek) > Number(v.totalSessions) ? 'Không vượt quá tổng số buổi' : undefined,
  }))
  const coaches = useCoaches(form.values.sportId)
  const save = useAction(() => {
    const v = form.values
    const body = { name: v.name.trim(), description: v.description.trim() || undefined, sportId: Number(v.sportId), coachId: Number(v.coachId), capacity: Number(v.capacity), tuitionFee: Number(v.tuitionFee), totalSessions: Number(v.totalSessions), sessionsPerWeek: Number(v.sessionsPerWeek), registrationOpenAt: new Date(v.registrationOpenAt).toISOString(), registrationCloseAt: new Date(v.registrationCloseAt).toISOString(), startDate: v.startDate, endDate: v.endDate }
    return g ? api.patch<GroupClass>(`/group-classes/${g.id}`, body) : api.post<GroupClass>('/group-classes', body)
  }, { success: g ? 'Đã cập nhật lớp' : 'Đã tạo lớp nháp', invalidate: ['/group-classes'], silentError: true, onSuccess: (r) => { onClose(); if (!g) onCreated?.(r.id) } })
  return (
    <Modal open onClose={onClose} size="lg" title={g ? 'Sửa lớp nhóm' : 'Tạo lớp nhóm'} description={g ? undefined : 'Lớp được tạo ở trạng thái bản nháp. Xếp lịch buổi học rồi mở đăng ký.'}
      footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <Input label="Tên lớp" required {...form.bind('name')} />
        <div className="form-grid">
          <Select label="Môn" required placeholder="Chọn môn" options={(sports.data ?? []).filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.name }))} {...form.bind('sportId')} onChange={(e) => { form.set('sportId', e.target.value); form.set('coachId', '') }} />
          <Select label="Huấn luyện viên" required placeholder={form.values.sportId ? 'Chọn HLV đủ chuyên môn' : 'Chọn môn trước'} disabled={!form.values.sportId} options={(coaches.data ?? []).map((c) => ({ value: c.userId, label: c.user.displayName }))} {...form.bind('coachId')} />
          <Input label="Sức chứa" required type="number" {...form.bind('capacity')} />
          <Input label="Học phí (VND)" required type="number" {...form.bind('tuitionFee')} />
          <Input label="Tổng số buổi" required type="number" {...form.bind('totalSessions')} />
          <Input label="Buổi mỗi tuần" required type="number" {...form.bind('sessionsPerWeek')} />
          <Input label="Mở đăng ký" required type="datetime-local" {...form.bind('registrationOpenAt')} />
          <Input label="Đóng đăng ký" required type="datetime-local" {...form.bind('registrationCloseAt')} />
          <Input label="Khai giảng" required type="date" {...form.bind('startDate')} />
          <Input label="Kết thúc" required type="date" {...form.bind('endDate')} />
        </div>
        <Textarea label="Mô tả" {...form.bind('description')} />
      </div>
    </Modal>
  )
}

type SessionChange = { id: number; oldStartsAt: string; newStartsAt: string; reason: string; createdAt: string; oldRoom?: { name: string } | null; newRoom?: { name: string } | null; changedBy?: { displayName: string } | null }
type Session = { id: number; startsAt: string; endsAt: string; status: string; note?: string | null; room?: { id: number; name: string }; coach?: { user?: { displayName: string } } | null; changes?: SessionChange[]; cancelReason?: string | null; cancelledAt?: string | null; cancelledBy?: { displayName: string } | null }

export function ManagerClassDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const classes = useApi<GroupClass[]>('/group-classes')
  const sessions = useApi<Session[]>(`/group-classes/${id}/sessions`)
  const g = classes.data?.find((c) => c.id === Number(id))
  const [edit, setEdit] = useState(false)
  const [schedule, setSchedule] = useState(false)
  const [coachOpen, setCoachOpen] = useState(false)
  const [cancelClass, setCancelClass] = useState(false)
  const [change, setChange] = useState<Session | null>(null)
  const [cancelSession, setCancelSession] = useState<Session | null>(null)
  const [detail, setDetail] = useState<Session | null>(null)
  const setStatus = useAction((status: string) => api.patch(`/group-classes/${id}/status`, { status }), { success: 'Đã cập nhật trạng thái', invalidate: ['/group-classes'] })
  const doCancel = useAction(() => api.post(`/group-classes/${id}/cancel`), { success: 'Đã hủy lớp và hoàn tiền cho học viên', invalidate: ['/group-classes'], onSuccess: () => setCancelClass(false) })
  const remove = useAction(() => api.delete(`/group-classes/${id}`), { success: 'Đã xóa lớp nháp', invalidate: ['/group-classes'], onSuccess: () => navigate('/manager/classes') })
  const cancelSess = useAction(({ sid, reason }: { sid: number; reason: string }) => api.post(`/class-sessions/${sid}/cancel`, { reason }), { success: 'Đã hủy buổi học', invalidate: [`/group-classes/${id}`], onSuccess: () => setCancelSession(null) })

  if (classes.isLoading) return <Loading />
  if (!g) return <ErrorState error={classes.error ?? new Error('Không tìm thấy lớp')} onRetry={classes.refetch} />
  // Đồng bộ thẻ lớp phía HLV: lịch học theo tuần + tiến độ buổi đã dạy
  const nowIso = new Date().toISOString()
  const activeSess = (sessions.data ?? []).filter((x) => x.status !== 'CANCELLED')
  const taught = activeSess.filter((x) => x.startsAt <= nowIso).length
  const weekly = [...new Map(activeSess.map((x) => [`${new Date(x.startsAt).getDay()}-${time(x.startsAt)}`, x])).values()].sort((a, b) => ((new Date(a.startsAt).getDay() + 6) % 7) - ((new Date(b.startsAt).getDay() + 6) % 7))
  const statusIcon: Record<string, ReactNode> = { OPEN: <DoorOpen />, CLOSED: <Lock />, IN_PROGRESS: <Play />, COMPLETED: <CheckCircle2 /> }
  const next: Record<string, { to: string; label: string }[]> = { DRAFT: [{ to: 'OPEN', label: 'Mở đăng ký' }], OPEN: [{ to: 'CLOSED', label: 'Đóng đăng ký' }, { to: 'IN_PROGRESS', label: 'Bắt đầu lớp' }], CLOSED: [{ to: 'OPEN', label: 'Mở lại' }, { to: 'IN_PROGRESS', label: 'Bắt đầu lớp' }], IN_PROGRESS: [{ to: 'COMPLETED', label: 'Hoàn thành' }] }
  return (
    <>
      <Link to="/manager/classes" className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Lớp nhóm</Link>
      <PageHeader title="Chi tiết lớp nhóm" subtitle="Quản lý thông tin lớp, huấn luyện viên và lịch buổi học." actions={<>
        {(next[g.status] ?? []).map((n) => <Button key={n.to} variant={n.to === 'OPEN' ? 'primary' : 'secondary'} loading={setStatus.isPending && setStatus.variables === n.to} onClick={() => setStatus.mutate(n.to)}>{statusIcon[n.to]}{n.label}</Button>)}
        <Button variant="secondary" onClick={() => setEdit(true)}><Pencil />Sửa</Button>
        {g.status === 'DRAFT' ? <Button variant="danger-soft" className="is-outlined" onClick={() => remove.mutate()}><Trash2 />Xóa lớp</Button> : !['CANCELLED', 'COMPLETED'].includes(g.status) && <Button variant="danger-soft" className="is-outlined" onClick={() => setCancelClass(true)}><XCircle />Hủy lớp</Button>}
      </>} />
      <article className="reg-card card enroll-card fit-card">
        <div className="reg-media">
          <img src={sportImage(g.sport?.name, g.id, g.sport?.imageUrl)} alt="" />
          {g.sport?.name && <Chip tone="ink">{g.sport.name}</Chip>}
        </div>
        <div className="reg-body">
          <header className="reg-head">
            <h2 className="enroll-title">{g.name}</h2>
            <StatusChip status={g.status} />
          </header>
          <ul className="reg-meta">
            <li><UserRound />HLV {g.coach?.user.displayName ?? '—'}</li>
            <li><CalendarDays />{date(g.startDate)} – {date(g.endDate)}</li>
            <li><Users />{g._count?.registrations != null ? <><b>{g._count.registrations}/{g.capacity}</b> học viên</> : <>Tối đa {g.capacity} học viên</>}</li>
            <li><Wallet />Học phí <b>{money(g.tuitionFee)}</b></li>
            {g.totalSessions ? <li><Clock />{g.totalSessions} buổi · {g.sessionsPerWeek ?? '—'} buổi/tuần</li> : null}
            <li><CalendarClock />Đăng ký {date(g.registrationOpenAt)} – {date(g.registrationCloseAt)}</li>
          </ul>
          {weekly.length > 0 && (
            <div className="reg-upcoming">
              <span className="reg-label">Lịch học</span>
              <div className="session-pills">
                {weekly.map((x) => <span key={x.id} className="session-pill"><b>{DAY_SHORT[new Date(x.startsAt).getDay()]}</b><i aria-hidden="true">·</i>{time(x.startsAt)}–{time(x.endsAt)}{x.room?.name && <><i aria-hidden="true">·</i>{x.room.name}</>}</span>)}
              </div>
            </div>
          )}
          <footer className="reg-foot">
            <div className="enroll-progress">
              <span className="xs muted">Đã dạy <b>{taught}/{activeSess.length}</b> buổi · còn {activeSess.length - taught}</span>
              <Progress value={taught} max={activeSess.length || 1} tone="lime" label="Tiến độ lớp học" />
            </div>
            <div className="row"><Button size="sm" variant="secondary" onClick={() => setCoachOpen(true)}><UserPlus />Đổi HLV</Button><Button size="sm" onClick={() => setSchedule(true)}><CalendarPlus />Xếp lịch</Button></div>
          </footer>
        </div>
      </article>
      <section style={{ marginTop: 28 }}>
        <div className="home-col-head"><h2 className="card-title">Mô tả</h2></div>
        {g.description ? (
          <div className="card card-pad desc-accent"><p className="detail-desc" style={{ whiteSpace: 'pre-line' }}>{g.description}</p></div>
        ) : <div className="card card-body"><Empty icon={<CalendarDays />} title="Lớp chưa có mô tả">Bấm Sửa để thêm phần giới thiệu lớp cho hội viên.</Empty></div>}
      </section>
      <section style={{ marginTop: 28 }}>
        <div className="home-col-head"><h2 className="card-title">Lịch buổi học</h2>{sessions.data && <Chip tone="blue">{sessions.data.length} buổi</Chip>}</div>
        <Card pad={false}>
          <QueryState query={sessions} isEmpty={(d) => !d.length} empty={<Empty title="Chưa có buổi học" action={<Button size="sm" onClick={() => setSchedule(true)}>Xếp lịch lặp lại</Button>}>Tạo lịch theo tuần để học viên thấy thời khóa biểu.</Empty>}>
            {(list) => <DataTable rows={list} rowKey={(r) => r.id} columns={[
              { key: 'd', header: 'Ngày', render: (r) => <b>{DAY_NAMES[new Date(r.startsAt).getDay()]}, {date(r.startsAt)}</b> },
              { key: 't', header: 'Giờ', render: (r) => `${time(r.startsAt)}–${time(r.endsAt)}` },
              { key: 'r', header: 'Phòng', render: (r) => r.room?.name ?? '—' },
              { key: 's', header: 'Trạng thái', render: (r) => <span className="row" style={{ ['--gap' as string]: '6px', flexWrap: 'nowrap' }}><StatusChip status={r.status} />{!!r.changes?.length && <Chip tone="violet">Đã đổi lịch</Chip>}</span> },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <div className="row" style={{ justifyContent: 'flex-end' }}>{(r.status === 'CANCELLED' || !!r.changes?.length) && <Button size="sm" variant="secondary" onClick={() => setDetail(r)}><Eye />Xem chi tiết</Button>}{r.status === 'SCHEDULED' && new Date(r.startsAt) > new Date() && <><Button size="sm" variant="primary-soft" onClick={() => setChange(r)}><CalendarClock />Đổi lịch</Button><Button size="sm" variant="danger-soft" className="is-outlined" onClick={() => setCancelSession(r)}><X />Hủy buổi</Button></>}</div> },
            ]} />}
          </QueryState>
        </Card>
      </section>
      {edit && <ClassForm groupClass={g} onClose={() => setEdit(false)} />}
      {schedule && <RecurringModal classId={g.id} start={g.startDate.slice(0, 10)} end={g.endDate.slice(0, 10)} onClose={() => setSchedule(false)} />}
      {coachOpen && <AssignCoachModal g={g} onClose={() => setCoachOpen(false)} />}
      {change && <ChangeSessionModal session={change} onClose={() => setChange(null)} />}
      <SessionHistoryModal s={detail} onClose={() => setDetail(null)} />
      <ConfirmDialog open={cancelClass} onClose={() => setCancelClass(false)} tone="danger" title="Hủy lớp nhóm?" message="Toàn bộ học viên sẽ được thông báo và hoàn tiền theo chính sách." confirmLabel="Hủy lớp" loading={doCancel.isPending} onConfirm={() => doCancel.mutate()} />
      <ConfirmDialog open={!!cancelSession} onClose={() => setCancelSession(null)} tone="danger" title="Hủy buổi học" description={cancelSession ? `${DAY_NAMES[new Date(cancelSession.startsAt).getDay()]}, ${time(cancelSession.startsAt)}–${time(cancelSession.endsAt)} · ${date(cancelSession.startsAt)}` : undefined} confirmLabel="Hủy buổi" loading={cancelSess.isPending} reason={{ label: 'Lý do', min: 3 }} onConfirm={(reason) => cancelSession && cancelSess.mutate({ sid: cancelSession.id, reason })} />
    </>
  )
}

function AssignCoachModal({ g, onClose }: { g: GroupClass; onClose: () => void }) {
  const coaches = useCoaches(g.sportId)
  const [coachId, setCoachId] = useState(String(g.coachId))
  const save = useAction(() => api.patch(`/group-classes/${g.id}/coach`, { coachId: Number(coachId) }), { success: 'Đã phân công HLV', invalidate: ['/group-classes'], onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title="Phân công huấn luyện viên" footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Lưu</Button></>}>
      <Select label="HLV đủ chuyên môn" value={coachId} onChange={(e) => setCoachId(e.target.value)} options={(coaches.data ?? []).map((c) => ({ value: c.userId, label: c.user.displayName }))} />
    </Modal>
  )
}

type Pattern = { dayOfWeek: number; startTime: string; endTime: string; roomId: string }
function RecurringModal({ classId, start, end, onClose }: { classId: number; start: string; end: string; onClose: () => void }) {
  const rooms = useRooms()
  const [patterns, setPatterns] = useState<Pattern[]>([{ dayOfWeek: 1, startTime: '18:00', endTime: '19:30', roomId: '' }])
  const [from, setFrom] = useState(start)
  const [to, setTo] = useState(end)
  const [preview, setPreview] = useState<{ canCreate: boolean; total: number; conflicts: number; occurrences: { startsAt: string; valid: boolean; message?: string }[] } | null>(null)
  const body = { patterns: patterns.map((p) => ({ ...p, roomId: Number(p.roomId) })), effectiveFrom: from, effectiveTo: to }
  const previewAction = useAction(() => api.post<typeof preview>(`/group-classes/${classId}/sessions/recurring/preview`, body), { onSuccess: setPreview })
  const create = useAction(() => api.post(`/group-classes/${classId}/sessions/recurring`, body), { success: 'Đã tạo lịch buổi học', invalidate: [`/group-classes/${classId}`], onSuccess: onClose })
  const update = (i: number, patch: Partial<Pattern>) => { setPreview(null); setPatterns((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p))) }
  const ready = patterns.every((p) => p.roomId && p.startTime < p.endTime) && from && to
  return (
    <Modal open onClose={onClose} size="lg" title="Xếp lịch lặp lại theo tuần" description="Tạo các buổi học lặp lại hằng tuần. Hệ thống kiểm tra trùng phòng và trùng lịch HLV trước khi tạo." footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button>{preview?.canCreate ? <Button loading={create.isPending} onClick={() => create.mutate()}><Check />Tạo {preview.total} buổi</Button> : <Button disabled={!ready} loading={previewAction.isPending} onClick={() => previewAction.mutate()}>Kiểm tra xung đột</Button>}</>}>
      <div className="stack" style={{ ['--gap' as string]: '22px' }}>
        <section>
          <div className="form-grid"><Input label="Từ ngày" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreview(null) }} /><Input label="Đến ngày" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreview(null) }} /></div>
        </section>
        <section>
          <ol className="sched-list">
            {patterns.map((p, i) => (
              <li key={i} className="sched-item">
                <span className="sched-no">{i + 1}</span>
                <div className="sched-fields">
                  <Select label="Thứ" value={p.dayOfWeek} onChange={(e) => update(i, { dayOfWeek: Number(e.target.value) })} options={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: d, label: DAY_NAMES[d] }))} />
                  <Input label="Bắt đầu" type="time" value={p.startTime} onChange={(e) => update(i, { startTime: e.target.value })} />
                  <Input label="Kết thúc" type="time" value={p.endTime} onChange={(e) => update(i, { endTime: e.target.value })} />
                  <Select label="Phòng" placeholder="Chọn phòng" value={p.roomId} onChange={(e) => update(i, { roomId: e.target.value })} options={(rooms.data ?? []).filter((r) => r.status === 'AVAILABLE').map((r) => ({ value: r.id, label: `${r.name} (${r.capacity})` }))} />
                </div>
                <Button variant="ghost" icon className="sched-remove" disabled={patterns.length === 1} onClick={() => { setPreview(null); setPatterns((ps) => ps.filter((_, j) => j !== i)) }} aria-label="Bỏ khung giờ"><Trash2 /></Button>
              </li>
            ))}
          </ol>
          <button type="button" className="sched-add" onClick={() => { setPreview(null); setPatterns((ps) => [...ps, { dayOfWeek: 3, startTime: '18:00', endTime: '19:30', roomId: ps[0]?.roomId ?? '' }]) }}><Plus />Thêm khung giờ</button>
        </section>
        {preview && (preview.canCreate ? <Alert tone="success" icon={<CheckCircle2 />}>Có thể tạo <b>{preview.total} buổi</b>, không có xung đột.</Alert> : (
          <Alert tone="error"><b>{preview.conflicts}/{preview.total} buổi bị xung đột:</b><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{preview.occurrences.filter((o) => !o.valid).slice(0, 6).map((o) => <li key={o.startsAt}>{dateTime(o.startsAt)} — {o.message}</li>)}</ul></Alert>
        ))}
      </div>
    </Modal>
  )
}

function ChangeSessionModal({ session, onClose }: { session: Session; onClose: () => void }) {
  const rooms = useRooms()
  const [startsAt, setStartsAt] = useState(isoToLocal(session.startsAt))
  const [roomId, setRoomId] = useState(String(session.room?.id ?? ''))
  const [reason, setReason] = useState('')
  const save = useAction(() => api.post(`/class-sessions/${session.id}/change`, { newStartsAt: new Date(startsAt).toISOString(), newRoomId: Number(roomId), reason: reason.trim() }), { success: 'Đã đổi lịch, học viên sẽ được thông báo', invalidate: ['/group-classes'], onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title="Đổi lịch buổi học" description={dateTime(session.startsAt)} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} disabled={reason.trim().length < 3} onClick={() => save.mutate()}>Lưu</Button></>}>
      <div className="stack">
        <div className="form-grid"><Input label="Thời gian mới" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /><Select label="Phòng" value={roomId} onChange={(e) => setRoomId(e.target.value)} options={(rooms.data ?? []).map((r) => ({ value: r.id, label: r.name }))} /></div>
        <Textarea label="Lý do" required value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  )
}

/* ============================== Private courses ============================== */
type PCourse = { id: number; name: string; description?: string | null; sportId: number; sport?: { name: string }; totalSessions: number; sessionDurationMinutes: number; validityDays: number; price: string; status: string; coaches?: { coachId?: number; customPrice?: string | null; isActive?: boolean; coach: { userId: number; user: { displayName: string } } }[] }

const COURSE_TABS = ['ACTIVE', 'DRAFT', 'INACTIVE', 'ARCHIVED'] as const

export function ManagerPrivateCourses() {
  const query = useApi<PCourse[]>('/private-courses')
  const navigate = useNavigate()
  const [edit, setEdit] = useState<PCourse | 'new' | null>(null)
  const [tab, setTab] = useState<string>('ACTIVE')
  const [search, setSearch] = useState('')
  const kw = search.trim().toLowerCase()
  const match = (c: PCourse) => c.status === tab && (!kw || [c.name, c.sport?.name, ...(c.coaches ?? []).map((x) => x.coach.user.displayName)].some((v) => v?.toLowerCase().includes(kw)))
  const count = (st: string) => (query.data ?? []).filter((c) => c.status === st).length
  return (
    <>
      <PageHeader title="Khóa huấn luyện 1–1" subtitle="Thiết lập gói buổi, thời lượng, hiệu lực và HLV phụ trách." actions={<Button onClick={() => setEdit('new')}><Plus />Tạo khóa học</Button>} />
      <Card pad={false}>
      <div className="toolbar">
        <SearchInput value={search} onChange={setSearch} placeholder="Tìm theo tên khóa, môn hoặc HLV…" />
        <select className="select" value={tab} onChange={(e) => setTab(e.target.value)} aria-label="Lọc trạng thái khóa">
          {COURSE_TABS.map((st) => <option key={st} value={st}>{COURSE_STATUS_LABEL[st]}{query.data ? ` (${count(st)})` : ''}</option>)}
        </select>
      </div>
      <QueryState query={query} isEmpty={(d) => !d.filter(match).length} empty={<Empty icon={<Dumbbell />} title={`Không có khóa ${COURSE_STATUS_LABEL[tab]?.toLowerCase() ?? ''}`}>{kw ? 'Thử từ khóa khác.' : tab === 'ACTIVE' ? 'Tạo khóa mới hoặc chuyển khóa nháp sang Đang bán.' : 'Thử chọn trạng thái khác.'}</Empty>}>
        {(list) => <DataTable rows={list.filter(match)} rowKey={(r) => r.id} onRowClick={(r) => navigate(`/manager/private-courses/${r.id}`)} columns={[
          { key: 'n', header: 'Khóa học', render: (r) => <div><b>{r.name}</b><div className="xs muted">{r.sport?.name}</div></div> },
          { key: 'p', header: 'Gói buổi', render: (r) => <span className="small">{r.totalSessions} buổi × {r.sessionDurationMinutes} phút</span> },
          { key: 'v', header: 'Hiệu lực', render: (r) => <span className="small">{r.validityDays} ngày</span> },
          { key: 'c', header: 'HLV phụ trách', render: (r) => { const cs = (r.coaches ?? []).filter((x) => x.isActive !== false); return cs.length ? <span className="small">{cs.map((x) => x.coach.user.displayName).join(', ')}</span> : <span className="small text-none">Chưa phân công</span> } },
          { key: 'f', header: 'Giá', render: (r) => <div><b>{money(r.price)}</b><div className="xs muted">{money(Math.round(Number(r.price) / Math.max(1, r.totalSessions)))}/buổi</div></div> },
          { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} label={COURSE_STATUS_LABEL[r.status]} /> },
        ]} />}
      </QueryState>
      </Card>
      {edit && <PCourseForm course={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </>
  )
}

export function ManagerPrivateCourseDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const detail = useApi<PCourse>(`/private-courses/${id}`)
  const c = detail.data
  const coaches = useCoaches(c?.sportId)
  const [edit, setEdit] = useState(false)
  const [coachId, setCoachId] = useState('')
  const [assignOpen, setAssignOpen] = useState(false)
  const [customPrice, setCustomPrice] = useState('')
  const [unassignTarget, setUnassignTarget] = useState<{ id: number; name: string } | null>(null)
  const assign = useAction(() => api.post(`/private-courses/${id}/coaches`, { coachId: Number(coachId), ...(customPrice ? { customPrice: Number(customPrice) } : {}) }), { success: 'Đã phân công HLV', invalidate: ['/private-courses'], onSuccess: () => { setCoachId(''); setCustomPrice(''); setAssignOpen(false) } })
  const unassign = useAction((cid: number) => api.delete(`/private-courses/${id}/coaches/${cid}`), { success: 'Đã ngừng phân công', invalidate: ['/private-courses'], onSuccess: () => setUnassignTarget(null) })
  const setCourseStatus = useAction((status: string) => api.patch(`/private-courses/${id}`, { status }), { success: 'Đã cập nhật trạng thái khóa', invalidate: ['/private-courses'] })
  const del = useAction(() => api.delete(`/private-courses/${id}`), { success: 'Đã xóa khóa học', invalidate: ['/private-courses'], onSuccess: () => navigate('/manager/private-courses') })

  if (detail.isLoading) return <Loading />
  if (detail.error || !c) return <ErrorState error={detail.error} onRetry={detail.refetch} />
  const assigned = (c.coaches ?? []).filter((x) => x.isActive !== false)
  const assignable = (coaches.data ?? []).filter((k) => !assigned.some((a) => a.coach.userId === k.userId))
  const closeAssign = () => { setAssignOpen(false); setCoachId(''); setCustomPrice('') }
  return (
    <>
      <Link to="/manager/private-courses" className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Khóa 1–1</Link>
      <PageHeader title="Chi tiết khóa 1–1" subtitle="Thông tin gói buổi, giá bán và HLV phụ trách khóa." actions={<>
        {['DRAFT', 'INACTIVE'].includes(c.status) && <Button disabled={!assigned.length} title={assigned.length ? undefined : 'Cần phân công ít nhất một HLV trước khi mở bán'} loading={setCourseStatus.isPending && setCourseStatus.variables === 'ACTIVE'} onClick={() => setCourseStatus.mutate('ACTIVE')}><Play />Mở bán</Button>}
        {c.status === 'ACTIVE' && <Button variant="secondary" loading={setCourseStatus.isPending && setCourseStatus.variables === 'INACTIVE'} onClick={() => setCourseStatus.mutate('INACTIVE')}><Lock />Ngưng bán</Button>}
        {['INACTIVE', 'ARCHIVED'].includes(c.status) && <Button variant="secondary" loading={setCourseStatus.isPending && setCourseStatus.variables === 'DRAFT'} onClick={() => setCourseStatus.mutate('DRAFT')}><FilePen />Chuyển bản nháp</Button>}
        {['DRAFT', 'INACTIVE'].includes(c.status) && <Button variant="secondary" loading={setCourseStatus.isPending && setCourseStatus.variables === 'ARCHIVED'} onClick={() => setCourseStatus.mutate('ARCHIVED')}><Archive />Lưu trữ</Button>}
        <Button variant="secondary" onClick={() => setEdit(true)}><Pencil />Sửa</Button>
        {c.status === 'DRAFT' && <Button variant="danger-soft" className="is-outlined" loading={del.isPending} onClick={() => del.mutate()}><Trash2 />Xóa</Button>}
      </>} />
      <article className="reg-card card enroll-card fit-card">
        <div className="reg-media">
          <img src={sportImage(c.sport?.name, c.id)} alt="" />
          {c.sport?.name && <Chip tone="ink">{c.sport.name}</Chip>}
        </div>
        <div className="reg-body">
          <header className="reg-head"><h2 className="enroll-title">{c.name}</h2><StatusChip status={c.status} label={COURSE_STATUS_LABEL[c.status]} /></header>
          <ul className="reg-meta">
            <li><Clock />{c.totalSessions} buổi × {c.sessionDurationMinutes} phút</li>
            <li><CalendarDays />Hiệu lực {c.validityDays} ngày</li>
            <li><Wallet />Giá <b>{money(c.price)}</b></li>
          </ul>
          <div className="reg-upcoming">
            <span className="reg-label">HLV phụ trách</span>
            <div className="session-pills">
              {assigned.length ? assigned.map((x) => <span key={x.coach.userId} className="session-pill"><b>{x.coach.user.displayName}</b>{x.customPrice ? <><i aria-hidden="true">·</i>{money(x.customPrice)}</> : null}</span>) : <span className="session-pill is-empty">Chưa phân công HLV</span>}
            </div>
          </div>
          <footer className="reg-foot">
            <span className="muted xs">Trung bình <b>{money(Math.round(Number(c.price) / Math.max(1, c.totalSessions)))}</b>/buổi · mỗi buổi {c.sessionDurationMinutes} phút</span>
            <Button size="sm" onClick={() => setAssignOpen(true)}><UserPlus />Phân công HLV</Button>
          </footer>
        </div>
      </article>

      <div className="grid grid-2" style={{ marginTop: 28, alignItems: 'start' }}>
        <section className="home-col">
          <div className="home-col-head"><h2 className="card-title">Mô tả</h2></div>
          {c.description ? (
            <div className="card card-pad desc-accent"><p className="detail-desc" style={{ whiteSpace: 'pre-line' }}>{c.description}</p></div>
          ) : <div className="card card-body" style={{ flex: 1 }}><Empty icon={<Dumbbell />} title="Chưa có mô tả">Bấm Sửa để thêm phần giới thiệu khóa cho hội viên.</Empty></div>}
        </section>
        <section className="home-col" style={{ alignSelf: 'stretch' }}>
          <div className="home-col-head"><h2 className="card-title">HLV phụ trách</h2><Chip tone="blue">{assigned.length} HLV</Chip></div>
          <div className="card occ-card" style={{ flex: 1 }}>
            {assigned.length ? (
              <ol className="occ-list">
                {assigned.map((x) => (
                  <li key={x.coach.userId}>
                    <Avatar name={x.coach.user.displayName} size="sm" />
                    <span className="occ-info"><b>{x.coach.user.displayName}</b><span className="muted xs">{x.customPrice ? `Giá riêng ${money(x.customPrice)}` : `Theo giá khóa ${money(c.price)}`}</span></span>
                    <Button size="sm" variant="secondary" onClick={() => setUnassignTarget({ id: x.coach.userId, name: x.coach.user.displayName })}><X />Ngừng phân công</Button>
                  </li>
                ))}
              </ol>
            ) : <Empty icon={<UserRound />} title="Chưa phân công HLV">Hội viên chỉ mua được khóa khi có ít nhất một HLV phụ trách.</Empty>}
          </div>
        </section>
      </div>
      {edit && <PCourseForm course={c} onClose={() => setEdit(false)} />}
      <Modal open={assignOpen} onClose={closeAssign} title="Phân công HLV" description={`${c.name}${c.sport?.name ? ` · ${c.sport.name}` : ''}`}
        footer={<>
          <Button variant="secondary" onClick={closeAssign}>Hủy</Button>
          <Button disabled={!coachId} loading={assign.isPending} onClick={() => assign.mutate()}><UserPlus />Phân công</Button>
        </>}>
        <div className="stack" style={{ ['--gap' as string]: '12px' }}>
          <Select label="Huấn luyện viên" required disabled={!assignable.length} placeholder={assignable.length ? 'Chọn HLV' : 'Không có HLV phù hợp'} value={coachId} onChange={(e) => setCoachId(e.target.value)} options={assignable.map((k) => ({ value: k.userId, label: k.user.displayName }))} />
          <Input label="Giá riêng (VND)" type="number" placeholder={`Để trống để theo giá khóa ${money(c.price)}`} value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} />
          <Note>{assignable.length ? `Chỉ hiện HLV dạy môn${c.sport?.name ? ` ${c.sport.name}` : ''} và chưa phụ trách khóa này.` : 'Tất cả HLV cùng môn đã phụ trách khóa này, hoặc chưa có HLV dạy môn này.'}</Note>
        </div>
      </Modal>
      <ConfirmDialog open={!!unassignTarget} onClose={() => setUnassignTarget(null)} tone="danger" title="Ngừng phân công HLV?" message={unassignTarget ? `${unassignTarget.name} sẽ không nhận thêm hội viên mới cho khóa này.` : ''} confirmLabel="Ngừng phân công" loading={unassign.isPending} onConfirm={() => unassignTarget && unassign.mutate(unassignTarget.id)} />
    </>
  )
}

function PCourseForm({ course, onClose }: { course: PCourse | null; onClose: () => void }) {
  const sports = useSports()
  const form = useForm({ name: course?.name ?? '', description: course?.description ?? '', sportId: course ? String(course.sportId) : '', totalSessions: String(course?.totalSessions ?? 12), sessionDurationMinutes: String(course?.sessionDurationMinutes ?? 60), validityDays: String(course?.validityDays ?? 90), price: course ? String(Number(course.price)) : '6000000' }, (v) => ({
    name: v.name.trim().length < 2 ? 'Nhập tên khóa' : undefined, sportId: !v.sportId ? 'Chọn môn' : undefined,
    sessionDurationMinutes: Number(v.sessionDurationMinutes) > 90 ? 'Tối đa 90 phút (vừa một ca)' : undefined, totalSessions: Number(v.totalSessions) < 2 ? 'Tối thiểu 2 buổi' : undefined,
  }))
  const save = useAction(() => {
    const v = form.values
    const body = { name: v.name.trim(), description: v.description.trim() || null, sportId: Number(v.sportId), totalSessions: Number(v.totalSessions), sessionDurationMinutes: Number(v.sessionDurationMinutes), validityDays: Number(v.validityDays), price: Number(v.price) }
    return course ? api.patch(`/private-courses/${course.id}`, body) : api.post('/private-courses', body)
  }, { success: 'Đã lưu khóa học', invalidate: ['/private-courses'], silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title={course ? 'Sửa khóa 1–1' : 'Tạo khóa 1–1'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <div className="form-grid">
          <Input label="Tên khóa" required {...form.bind('name')} />
          <Select label="Môn" required placeholder="Chọn môn" options={(sports.data ?? []).map((s) => ({ value: s.id, label: s.name }))} {...form.bind('sportId')} />
          <Input label="Giá (VND)" required type="number" {...form.bind('price')} />
          <Input label="Số buổi" required type="number" {...form.bind('totalSessions')} />
          <Input label="Phút/buổi" required type="number" {...form.bind('sessionDurationMinutes')} />
          <Input label="Hiệu lực (ngày)" required type="number" {...form.bind('validityDays')} />
        </div>
        <Textarea label="Mô tả" {...form.bind('description')} />
      </div>
    </Modal>
  )
}

/* ============================== Membership plans ============================== */
type Plan = { id: number; name: string; durationMonths: number; price: string; description?: string | null; status: string; _count?: { subscriptions: number } }
const PLAN_STATUS_LABEL: Record<string, string> = { ACTIVE: 'Đang bán', DRAFT: 'Bản nháp', INACTIVE: 'Ngưng bán', ARCHIVED: 'Lưu trữ' }
export function ManagerPlans() {
  const query = useApi<Plan[]>('/memberships/plans/manage')
  const [edit, setEdit] = useState<Plan | 'new' | null>(null)
  const [delPlan, setDelPlan] = useState<Plan | null>(null)
  const del = useAction((id: number) => api.delete(`/memberships/plans/manage/${id}`), { success: 'Đã xóa gói', invalidate: ['/memberships'], onSuccess: () => setDelPlan(null) })
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const kw = q.trim().toLowerCase()
  const all = asList<Plan>(query.data)
  const match = (p: Plan) => (!status || p.status === status) && (!kw || [p.name, p.description].some((v) => v?.toLowerCase().includes(kw)))
  return (
    <>
      <PageHeader title="Gói hội viên" subtitle="Giá, thời hạn và trạng thái bán của từng gói." actions={<Button onClick={() => setEdit('new')}><Plus />Tạo gói</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Tìm theo tên gói hoặc mô tả…" />
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái">
            <option value="">Mọi trạng thái ({all.length})</option>
            {['ACTIVE', 'DRAFT', 'INACTIVE', 'ARCHIVED'].map((st) => <option key={st} value={st}>{PLAN_STATUS_LABEL[st]} ({all.filter((p) => p.status === st).length})</option>)}
          </select>
        </div>
        <QueryState query={query} isEmpty={(d) => !asList<Plan>(d).filter(match).length} empty={<Empty icon={<IdCard />} title={all.length ? 'Không có gói phù hợp' : 'Chưa có gói'}>{all.length ? 'Thử từ khóa hoặc trạng thái khác.' : undefined}</Empty>}>
          {(d) => <DataTable rows={asList<Plan>(d).filter(match)} rowKey={(r) => r.id} columns={[
            { key: 'n', header: 'Gói', render: (r) => <div><b>{r.name}</b>{r.description && <div className="xs muted">{r.description}</div>}</div> },
            { key: 'd', header: 'Thời hạn', render: (r) => `${r.durationMonths} tháng` },
            { key: 'p', header: 'Giá', render: (r) => <b>{money(r.price)}</b> },
            { key: 'u', header: 'Đã bán', render: (r) => r._count?.subscriptions ?? '—' },
            { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} label={PLAN_STATUS_LABEL[r.status]} /> },
            { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <div className="row"><Button size="sm" variant="secondary" onClick={() => setEdit(r)}><Pencil />Sửa</Button>{r.status === 'DRAFT' && <Button size="sm" variant="danger-soft" className="is-outlined" onClick={() => setDelPlan(r)}><Trash2 />Xóa</Button>}</div> },
          ]} />}
        </QueryState>
      </Card>
      {edit && <PlanForm plan={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={!!delPlan} onClose={() => setDelPlan(null)} tone="danger" title={`Xóa ${delPlan?.name}?`} message="Chỉ xóa được gói ở trạng thái Bản nháp. Gói sẽ bị xóa vĩnh viễn." confirmLabel="Xóa" loading={del.isPending} onConfirm={() => delPlan && del.mutate(delPlan.id)} />
    </>
  )
}

function PlanForm({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const form = useForm({ name: plan?.name ?? '', durationMonths: String(plan?.durationMonths ?? 1), price: plan ? String(Number(plan.price)) : '', description: plan?.description ?? '', status: plan?.status ?? 'DRAFT' }, (v) => ({
    name: v.name.trim().length < 2 ? 'Nhập tên gói' : undefined, price: !(Number(v.price) > 0) ? 'Giá phải lớn hơn 0' : undefined, durationMonths: !(Number(v.durationMonths) >= 1 && Number(v.durationMonths) <= 36) ? 'Từ 1 đến 36 tháng' : undefined,
  }))
  const save = useAction(() => { const v = form.values; const body = { name: v.name.trim(), durationMonths: Number(v.durationMonths), price: Number(v.price), description: v.description.trim() || null, status: v.status }; return plan ? api.patch(`/memberships/plans/manage/${plan.id}`, body) : api.post('/memberships/plans/manage', body) }, { success: 'Đã lưu gói hội viên', invalidate: ['/memberships'], silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title={plan ? 'Sửa gói' : 'Tạo gói'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <div className="form-grid">
          <Input label="Tên gói" required {...form.bind('name')} />
          <Input label="Thời hạn (tháng)" required type="number" {...form.bind('durationMonths')} />
          <Input label="Giá (VND)" required type="number" {...form.bind('price')} />
          <Select label="Trạng thái" options={statusOptions(['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'], COURSE_STATUS_LABEL)} {...form.bind('status')} />
        </div>
        <Textarea label="Mô tả" {...form.bind('description')} />
      </div>
    </Modal>
  )
}


/** Chi tiết đổi lịch / hủy của một buổi học: lịch sử đổi lịch theo thứ tự và lý do hủy */
function SessionHistoryModal({ s, onClose }: { s: Session | null; onClose: () => void }) {
  return (
    <Modal open={!!s} onClose={onClose} title={<span className="row" style={{ gap: 10 }}>Chi tiết buổi học{s && <StatusChip status={s.status} />}</span>}
      description={s ? `${DAY_NAMES[new Date(s.startsAt).getDay()]}, ${date(s.startsAt)} · ${time(s.startsAt)}–${time(s.endsAt)}${s.room ? ` · ${s.room.name}` : ''}` : undefined}
      footer={<Button variant="secondary" onClick={onClose}>Đóng</Button>}>
      {s && (
        <div className="stack session-hist">
          {(s.changes ?? []).map((c, i) => (
            <div key={c.id} className="adj-box">
              <div className="adj-box-head"><b>Đổi lịch{(s.changes?.length ?? 0) > 1 ? ` lần ${i + 1}` : ''}</b><span className="xs muted">{dateTime(c.createdAt)}{c.changedBy ? ` · ${c.changedBy.displayName}` : ''}</span></div>
              <div className="adj-box-body">
                <Kv items={[
                  ['Lịch cũ', `${date(c.oldStartsAt)} · ${time(c.oldStartsAt)}${c.oldRoom ? ` · ${c.oldRoom.name}` : ''}`],
                  ['Lịch mới', `${date(c.newStartsAt)} · ${time(c.newStartsAt)}${c.newRoom ? ` · ${c.newRoom.name}` : ''}`],
                  ['Lý do', c.reason],
                ]} />
              </div>
            </div>
          ))}
          {s.status === 'CANCELLED' && (
            <div className="adj-box">
              <div className="adj-box-head"><b>Hủy buổi</b><span className="xs muted">{s.cancelledAt ? dateTime(s.cancelledAt) : ''}{s.cancelledBy ? ` · ${s.cancelledBy.displayName}` : ''}</span></div>
              <div className="adj-box-body">
                <Kv items={[['Lý do', s.cancelReason || 'Không có dữ liệu (buổi được hủy trước khi hệ thống lưu lý do)']]} />
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
