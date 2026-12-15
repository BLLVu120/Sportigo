import { useState } from 'react'
import { Banknote, Check, Lock, Plus, Trash2, TrendingDown, TrendingUp, Unlock, UserCog, Wallet } from 'lucide-react'
import { Alert, Avatar, Button, Card, Chip, ConfirmDialog, DataTable, Empty, Input, Modal, PageHeader, Pagination, PasswordInput, QueryState, SearchInput, Select, StatusChip, Tabs, Textarea } from '@/components/ui'
import { ImageUpload } from '@/components/ImageUpload'
import { useAction, useApi, useDebounced } from '@/lib/hooks'
import { api, asList, totalOf } from '@/lib/api'
import { date, isoMonth, money } from '@/lib/format'
import { isEmail, isPhone, useForm } from '@/lib/form'
import { ROLE_LABEL } from '@/lib/labels'
import { MemberProfileModal } from '@/pages/coach/CoachPages'

type UserRow = { id: number; email: string; phone?: string | null; displayName: string; avatarUrl?: string | null; role: string; status: string; code?: string | null; emailVerified: boolean; createdAt: string }
type Paged<T> = { items: T[]; page: number; pageSize: number; total: number }

/* ============================== Users ============================== */
export function ManagerUsers() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q)
  const query = useApi<Paged<UserRow>>('/users', { q: dq || undefined, role: 'MEMBER', status: status || undefined, page, pageSize: 20 })
  const [target, setTarget] = useState<{ user: UserRow; to: 'ACTIVE' | 'LOCKED' } | null>(null)
  const [del, setDel] = useState<UserRow | null>(null)
  const [profile, setProfile] = useState<number | null>(null)
  const changeStatus = useAction(({ id, to, reason }: { id: number; to: string; reason: string }) => api.patch(`/users/${id}/status`, { status: to, reason }), { success: 'Đã cập nhật trạng thái tài khoản', invalidate: ['/users'], onSuccess: () => setTarget(null) })
  const remove = useAction((id: number) => api.delete(`/users/${id}`), { success: 'Đã xóa tài khoản', invalidate: ['/users'], onSuccess: () => setDel(null) })
  return (
    <>
      <PageHeader title="Hội viên" subtitle="Tra cứu tài khoản hội viên, xem hồ sơ, khóa/mở khóa với lý do được ghi vào nhật ký." />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Tên, email, SĐT hoặc mã…" />
          <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="Trạng thái"><option value="">Mọi trạng thái</option><option value="ACTIVE">Hoạt động</option><option value="LOCKED">Đã khóa</option><option value="INACTIVE">Chưa kích hoạt</option></select>
        </div>
        <QueryState query={query} isEmpty={(d) => !asList(d).length} empty={<Empty title="Không tìm thấy hội viên" />}>
          {(d) => <>
            <DataTable rows={asList<UserRow>(d)} rowKey={(r) => r.id} onRowClick={(r) => setProfile(r.id)} columns={[
              { key: 'u', header: 'Hội viên', render: (r) => <span className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={r.displayName} src={r.avatarUrl} size="sm" /><span><b>{r.displayName}</b><br /><span className="xs muted">{r.email}</span></span></span> },
              { key: 'c', header: 'Mã hội viên', render: (r) => <span className="mono small">{r.code ?? '—'}</span> },
              { key: 'p', header: 'SĐT', render: (r) => r.phone ?? '—' },
              { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <div className="row" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                {r.status === 'LOCKED' || r.status === 'INACTIVE'
                  ? <Button size="sm" variant="primary-soft" onClick={() => setTarget({ user: r, to: 'ACTIVE' })}><Unlock />Mở khóa</Button>
                  : <Button size="sm" variant="violet-soft" onClick={() => setTarget({ user: r, to: 'LOCKED' })}><Lock />Khóa</Button>}
                <Button size="sm" variant="danger-soft" className="is-outlined" onClick={() => setDel(r)}><Trash2 />Xóa</Button>
              </div> },
            ]} />
            <Pagination page={page} pageSize={20} total={totalOf(d)} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
      <ConfirmDialog open={!!target} onClose={() => setTarget(null)} tone={target?.to === 'LOCKED' ? 'danger' : 'primary'}
        title={target?.to === 'LOCKED' ? `Khóa tài khoản ${target.user.displayName}?` : `Kích hoạt ${target?.user.displayName}?`}
        message={target?.to === 'LOCKED' ? 'Người dùng sẽ bị đăng xuất và không thể đăng nhập cho tới khi được mở khóa.' : 'Người dùng có thể đăng nhập trở lại.'}
        confirmLabel={target?.to === 'LOCKED' ? 'Khóa tài khoản' : 'Kích hoạt'} reason={{ label: 'Lý do (ghi vào nhật ký)', min: 3 }} loading={changeStatus.isPending}
        onConfirm={(reason) => target && changeStatus.mutate({ id: target.user.id, to: target.to, reason: reason ?? '' })} />
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} tone="danger" title={`Xóa tài khoản ${del?.displayName}?`} message="Tài khoản bị xóa mềm; dữ liệu giao dịch vẫn được giữ cho đối soát." confirmLabel="Xóa" loading={remove.isPending} onConfirm={() => del && remove.mutate(del.id)} />
      {profile && <MemberProfileModal id={profile} hideAssessments onClose={() => setProfile(null)} />}
    </>
  )
}

/* ============================== Staff ============================== */
type StaffRow = { id: number; email: string; phone?: string | null; displayName: string; avatarUrl?: string | null; role: 'COACH' | 'RECEPTIONIST'; status: string; emailVerified: boolean; staffCode?: string | null; hiredAt?: string | null; bio?: string | null; coachStatus?: string | null }

export function ManagerStaff() {
  const [role, setRole] = useState<'' | 'COACH' | 'RECEPTIONIST'>('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q)
  const query = useApi<Paged<StaffRow>>('/staff', { q: dq || undefined, role: role || undefined, page, pageSize: 20 })
  const [create, setCreate] = useState(false)
  const [pay, setPay] = useState<StaffRow | null>(null)
  return (
    <>
      <PageHeader title="Nhân sự" subtitle="Huấn luyện viên và lễ tân: hồ sơ, mã nhân sự, lương cơ bản và phụ cấp." actions={<Button onClick={() => setCreate(true)}><Plus />Thêm nhân sự</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Tên, email, mã nhân sự…" />
          <select className="select" value={role} onChange={(e) => { setRole(e.target.value as typeof role); setPage(1) }} aria-label="Lọc vai trò">
            <option value="">Mọi vai trò</option>
            <option value="COACH">Huấn luyện viên</option>
            <option value="RECEPTIONIST">Lễ tân</option>
          </select>
        </div>
        <QueryState query={query} isEmpty={(d) => !asList(d).length} empty={<Empty icon={<UserCog />} title="Chưa có nhân sự" />}>
          {(d) => <>
            <DataTable rows={asList<StaffRow>(d)} rowKey={(r) => r.id} columns={[
              { key: 'u', header: 'Nhân sự', render: (r) => <span className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={r.displayName} src={r.avatarUrl} size="sm" /><span><b>{r.displayName}</b><br /><span className="xs muted">{r.email}</span></span></span> },
              { key: 'c', header: 'Mã', render: (r) => <span className="mono small">{r.staffCode ?? '—'}</span> },
              { key: 'r', header: 'Vai trò', render: (r) => <Chip tone={r.role === 'COACH' ? 'lime' : 'sky'}>{ROLE_LABEL[r.role]}</Chip> },
              { key: 'h', header: 'Ngày vào làm', render: (r) => r.hiredAt ? date(r.hiredAt) : '—' },
              { key: 's', header: 'Trạng thái', render: (r) => <div className="row" style={{ ['--gap' as string]: '4px' }}><StatusChip status={r.status} />{r.coachStatus && r.coachStatus !== 'ACTIVE' && <StatusChip status={r.coachStatus} />}{!r.emailVerified && <Chip tone="orange">Chưa xác minh email</Chip>}</div> },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => <div className="row"><Button size="sm" variant="primary-soft" onClick={() => setPay(r)}><Wallet />Lương</Button></div> },
            ]} />
            <Pagination page={page} pageSize={20} total={totalOf(d)} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
      {create && <CreateStaffModal onClose={() => setCreate(false)} />}
      {pay && <CompensationModal staff={pay} onClose={() => setPay(null)} />}
    </>
  )
}

function CreateStaffModal({ onClose }: { onClose: () => void }) {
  const form = useForm({ role: 'COACH', displayName: '', email: '', phone: '', password: '', hiredAt: '', bio: '', avatarUrl: '' }, (v) => ({
    displayName: v.displayName.trim().length < 2 ? 'Nhập họ tên' : undefined,
    email: !isEmail(v.email) ? 'Email không hợp lệ' : undefined,
    phone: !isPhone(v.phone) ? 'Số điện thoại không hợp lệ' : undefined,
    password: v.password.length < 8 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password) ? 'Tối thiểu 8 ký tự, gồm chữ và số' : undefined,
  }))
  const save = useAction(() => {
    const v = form.values
    return api.post('/staff', { role: v.role, displayName: v.displayName.trim(), email: v.email.trim(), phone: v.phone.trim(), password: v.password, ...(v.hiredAt ? { hiredAt: v.hiredAt } : {}), ...(v.avatarUrl ? { avatarUrl: v.avatarUrl } : {}), ...(v.role === 'COACH' && v.bio.trim() ? { bio: v.bio.trim() } : {}) })
  }, { success: 'Đã tạo tài khoản nhân sự. Email xác minh đã được gửi.', invalidate: ['/staff', '/users'], silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} size="lg" title="Thêm nhân sự" description="Mã nhân sự được tạo tự động. Nhân sự đổi mật khẩu sau khi xác minh email."
      footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Tạo tài khoản</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <ImageUpload label="Ảnh đại diện" purpose="avatar" value={form.values.avatarUrl} onChange={(u) => form.set('avatarUrl', u ?? '')} />
        <div className="form-grid">
          <Select label="Vai trò" required value={form.values.role} onChange={(e) => form.set('role', e.target.value)} options={[{ value: 'COACH', label: 'Huấn luyện viên' }, { value: 'RECEPTIONIST', label: 'Lễ tân' }]} />
          <Input label="Họ tên" required {...form.bind('displayName')} />
          <Input label="Số điện thoại" required {...form.bind('phone')} />
          <Input label="Email" type="email" required {...form.bind('email')} />
          <Input label="Ngày vào làm" type="date" {...form.bind('hiredAt')} />
          <PasswordInput label="Mật khẩu ban đầu" required hint="Tối thiểu 8 ký tự, gồm chữ và số" {...form.bind('password')} />
        </div>
        {form.values.role === 'COACH' && <Textarea label="Giới thiệu HLV" placeholder="Kinh nghiệm, chứng chỉ, môn phụ trách…" {...form.bind('bio')} />}
      </div>
    </Modal>
  )
}

const digits = (v: string) => v.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
const moneyText = (v: string) => (v ? Number(v).toLocaleString('vi-VN') : '')
/** Tháng từ 12 tháng trước đến 24 tháng sau, dạng YYYY-MM */
const monthOptions = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 12); return Array.from({ length: 37 }, () => { const v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; d.setMonth(d.getMonth() + 1); return { value: v, label: `Tháng ${monthText(v)}` } }) }
const monthText = (m: string) => { const [y, mo] = m.slice(0, 7).split('-'); return mo ? `${mo}/${y}` : m }
type Compensation = { id: number; baseSalary: string; effectiveFromMonth: string; effectiveToMonth?: string | null }
type RecurringItem = { id: number; name: string; kind: 'ALLOWANCE' | 'DEDUCTION'; amount: string; effectiveFromMonth: string; effectiveToMonth?: string | null; isActive: boolean }

function CompensationModal({ staff, onClose }: { staff: StaffRow; onClose: () => void }) {
  const comp = useApi<Compensation[] | Compensation | null>(`/payroll/compensations/${staff.id}`)
  const items = useApi<RecurringItem[]>(`/payroll/recurring-items/${staff.id}`)
  const history = asList<Compensation>(Array.isArray(comp.data) ? comp.data : comp.data ? [comp.data] : [])
  const [salary, setSalary] = useState({ baseSalary: '', effectiveFromMonth: isoMonth(), effectiveToMonth: '' })
  const [item, setItem] = useState({ name: '', kind: 'ALLOWANCE', amount: '', effectiveFromMonth: isoMonth() })
  const [tab, setTab] = useState<'salary' | 'items'>('salary')
  const itemList = asList<RecurringItem>(items.data)
  const nowMonth = isoMonth()
  const current = history.find((h) => h.effectiveFromMonth <= nowMonth && (!h.effectiveToMonth || h.effectiveToMonth >= nowMonth)) ?? history[0]
  const saveSalary = useAction(() => api.put(`/payroll/compensations/${staff.id}`, { baseSalary: Math.round(Number(salary.baseSalary)), effectiveFromMonth: salary.effectiveFromMonth, effectiveToMonth: salary.effectiveToMonth || null }), { success: 'Đã cập nhật lương cơ bản', invalidate: ['/payroll/compensations'], onSuccess: () => setSalary((s) => ({ ...s, baseSalary: '' })) })
  const addItem = useAction(() => api.post(`/payroll/recurring-items/${staff.id}`, { name: item.name.trim(), kind: item.kind, amount: Math.round(Number(item.amount)), effectiveFromMonth: item.effectiveFromMonth, isActive: true }), { success: 'Đã thêm khoản định kỳ', invalidate: ['/payroll/recurring-items'], onSuccess: () => setItem((s) => ({ ...s, name: '', amount: '' })) })
  const toggleItem = useAction((r: RecurringItem) => api.patch(`/payroll/recurring-items/${r.id}`, { name: r.name, kind: r.kind, amount: Number(r.amount), effectiveFromMonth: r.effectiveFromMonth, effectiveToMonth: r.effectiveToMonth ?? null, isActive: !r.isActive }), { invalidate: ['/payroll/recurring-items'] })
  return (
    <Modal open onClose={onClose} size="lg" title={`Lương & phụ cấp · ${staff.displayName}`} description="Thay đổi áp dụng cho các kỳ lương chưa duyệt." footer={<Button variant="secondary" onClick={onClose}>Đóng</Button>}>
      <div className="stack" style={{ ['--gap' as string]: '18px' }}>
        <div style={{ marginTop: -8 }}><Tabs value={tab} onChange={setTab} items={[{ value: 'salary', label: 'Lương cơ bản' }, { value: 'items', label: 'Phụ cấp & khấu trừ', count: itemList.length }]} /></div>
        {tab === 'salary' && <section className="stack" style={{ ['--gap' as string]: '12px' }}>
          <div className="cash-hero">
            <span className="cash-hero-copy"><span className="cash-hero-label">Lương cơ bản hiện tại</span><span className="xs muted">{current ? `Áp dụng từ ${monthText(current.effectiveFromMonth)}${current.effectiveToMonth ? ` đến ${monthText(current.effectiveToMonth)}` : ''}` : 'Chưa thiết lập'}</span></span>
            <b className="cash-hero-value">{current ? money(current.baseSalary) : '—'}</b>
          </div>
          {history.length > 1 && (
            <ol className="metric-list">
              {history.filter((h) => h !== current).map((h) => (
                <li key={h.id}><span className="occ-info grow"><b>{money(h.baseSalary)}</b><span className="muted xs">{monthText(h.effectiveFromMonth)} → {h.effectiveToMonth ? monthText(h.effectiveToMonth) : 'nay'}</span></span><Chip tone="gray">Đã thay</Chip></li>
              ))}
            </ol>
          )}
          <section className="adj-box">
            <div className="adj-box-head"><b>Điều chỉnh lương cơ bản</b><Button size="sm" disabled={salary.baseSalary === '' || !salary.effectiveFromMonth} loading={saveSalary.isPending} onClick={() => saveSalary.mutate()}><Check />Lưu lương cơ bản</Button></div>
            <div className="adj-box-body">
              <div className="row-form">
                <Input label="Mức lương" inputMode="numeric" placeholder="VD: 12.000.000" aside={<span className="xs muted">VND</span>} value={moneyText(salary.baseSalary)} onChange={(e) => setSalary({ ...salary, baseSalary: digits(e.target.value) })} />
                <Select label="Từ tháng" options={monthOptions()} value={salary.effectiveFromMonth} onChange={(e) => setSalary({ ...salary, effectiveFromMonth: e.target.value })} />
                <Select label="Đến tháng" options={[{ value: '', label: 'Không thời hạn' }, ...monthOptions().filter((o) => o.value >= salary.effectiveFromMonth)]} value={salary.effectiveToMonth} onChange={(e) => setSalary({ ...salary, effectiveToMonth: e.target.value })} />
              </div>
            </div>
          </section>
        </section>}
        {tab === 'items' && <section className="stack" style={{ ['--gap' as string]: '12px' }}>
          <section className="adj-box">
          <div className="adj-box-head"><b>Phụ cấp & khấu trừ định kỳ</b><Chip tone="blue">{itemList.length} khoản</Chip></div>
          {itemList.length ? (
            <ol className="metric-list is-flush">
              {itemList.map((it) => (
                <li key={it.id} className={it.isActive ? '' : 'is-off'}>
                  <span className={`metric-dir${it.kind === 'DEDUCTION' ? ' is-minus' : ''}`}>{it.kind === 'ALLOWANCE' ? <TrendingUp /> : <TrendingDown />}</span>
                  <span className="occ-info grow">
                    <span className="occ-title"><b>{it.name}</b><Chip tone={it.kind === 'ALLOWANCE' ? 'lime' : 'orange'}>{it.kind === 'ALLOWANCE' ? 'Phụ cấp' : 'Khấu trừ'}</Chip>{!it.isActive && <Chip tone="gray">Đã tắt</Chip>}</span>
                    <span className="muted xs">Từ {monthText(it.effectiveFromMonth)}{it.effectiveToMonth ? ` đến ${monthText(it.effectiveToMonth)}` : ''}</span>
                  </span>
                  <b className="nowrap">{it.kind === 'DEDUCTION' ? '−' : '+'}{money(it.amount)}</b>
                  <label className="switch" title={it.isActive ? 'Đang áp dụng' : 'Đã tắt'}><input type="checkbox" role="switch" checked={it.isActive} disabled={toggleItem.isPending && toggleItem.variables?.id === it.id} onChange={() => toggleItem.mutate(it)} aria-label={`${it.isActive ? 'Tắt' : 'Bật'} khoản ${it.name}`} /></label>
                </li>
              ))}
            </ol>
          ) : <div className="card-body"><Empty icon={<Banknote />} title="Chưa có khoản định kỳ" /></div>}
          </section>
          <section className="adj-box">
            <div className="adj-box-head"><b>Thêm khoản định kỳ</b><Button size="sm" variant="primary-soft" disabled={!item.name.trim() || item.amount === ''} loading={addItem.isPending} onClick={() => addItem.mutate()}><Plus />Thêm khoản</Button></div>
            <div className="adj-box-body">
              <div className="row-form">
                <Input label="Tên khoản" placeholder="VD: Phụ cấp xăng xe" value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} />
                <Select label="Loại" value={item.kind} onChange={(e) => setItem({ ...item, kind: e.target.value })} options={[{ value: 'ALLOWANCE', label: 'Phụ cấp (+)' }, { value: 'DEDUCTION', label: 'Khấu trừ (−)' }]} />
                <Input label="Số tiền" inputMode="numeric" placeholder="VD: 500.000" aside={<span className="xs muted">VND</span>} value={moneyText(item.amount)} onChange={(e) => setItem({ ...item, amount: digits(e.target.value) })} />
                <Select label="Áp dụng từ tháng" options={monthOptions()} value={item.effectiveFromMonth} onChange={(e) => setItem({ ...item, effectiveFromMonth: e.target.value })} />
              </div>
            </div>
          </section>
        </section>}
      </div>
    </Modal>
  )
}
