import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Cake, CalendarClock, CheckCircle2, Clock3, History, XCircle, FileText, Headphones, IdCard, KeyRound, Lock, Mail, MessageSquare, Pencil, Phone, Plus, Send, ShieldCheck, Siren, Target, UserRound } from 'lucide-react'
import { Alert, Avatar, Button, Card, Chip, DataTable, Empty, Input, Loading, ErrorState, Modal, PageHeader, Pagination, PasswordInput, QueryState, SearchInput, Select, StatusChip, Tabs, Textarea, Note } from '@/components/ui'
import { ImageUpload } from '@/components/ImageUpload'
import { FilterField, FilterMenu } from '@/components/FilterCard'
import { OtpInput } from '@/components/OtpInput'
import { useAction, useApi, useDebounced } from '@/lib/hooks'
import { api, tokenStore } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { isPhone, useForm } from '@/lib/form'
import { date, dateTime, time } from '@/lib/format'
import { GENDER, PRIORITY, ROLE_LABEL, SUPPORT_CATEGORY } from '@/lib/labels'

/* ============================== Profile ============================== */
export function Profile() {
  const { user, reload, setUser } = useAuth()
  const [dialog, setDialog] = useState<'info' | 'security' | null>(null)
  const [secTab, setSecTab] = useState<'password' | 'email'>('password')
  const m = user?.member
  const initial = () => ({
    displayName: user?.displayName ?? '', phone: user?.phone ?? '', avatarUrl: user?.avatarUrl ?? '',
    dateOfBirth: m?.dateOfBirth?.slice(0, 10) ?? '', gender: m?.gender ?? '', emergencyContact: m?.emergencyContact ?? '', trainingGoal: m?.trainingGoal ?? '', bio: user?.coach?.bio ?? '',
  })
  const form = useForm(initial(), (v) => ({
    displayName: v.displayName.trim().length < 2 ? 'Họ tên cần ít nhất 2 ký tự' : undefined,
    phone: v.phone && !isPhone(v.phone) ? 'Số điện thoại không hợp lệ' : undefined,
  }))
  const save = useAction(() => {
    const v = form.values
    const body: Record<string, unknown> = { displayName: v.displayName.trim(), avatarUrl: v.avatarUrl || null }
    if (v.phone) body.phone = v.phone.trim()
    if (user?.role === 'MEMBER') Object.assign(body, { dateOfBirth: v.dateOfBirth || null, gender: v.gender || null, emergencyContact: v.emergencyContact.trim() || null, trainingGoal: v.trainingGoal.trim() || null })
    if (user?.role === 'COACH') body.bio = v.bio.trim() || null
    return api.patch('/users/me', body)
  }, { success: 'Đã lưu hồ sơ', onSuccess: () => { void reload(); setDialog(null) }, silentError: true })

  if (!user) return null
  const submit = (e: FormEvent) => { e.preventDefault(); if (form.check()) save.mutate(undefined, { onError: (err) => form.applyApiError(err) }) }
  const openInfo = () => { form.reset(initial()); setDialog('info') }
  const empty = <span className="muted text-none">Chưa cập nhật</span>
  const tiles: { icon: ReactNode; label: string; value: ReactNode; wide?: boolean }[] = [
    { icon: <Mail />, label: 'Email đăng nhập', value: user.email },
    { icon: <Phone />, label: 'Số điện thoại', value: user.phone || empty },
    ...(user.role === 'MEMBER' ? [
      { icon: <IdCard />, label: 'Mã hội viên', value: m?.memberCode ?? empty },
      { icon: <Cake />, label: 'Ngày sinh', value: m?.dateOfBirth ? date(m.dateOfBirth) : empty },
      { icon: <UserRound />, label: 'Giới tính', value: m?.gender ? GENDER[m.gender] ?? m.gender : empty },
      { icon: <Siren />, label: 'Liên hệ khẩn cấp', value: m?.emergencyContact || empty },
      { icon: <Target />, label: 'Mục tiêu tập luyện', value: m?.trainingGoal || empty, wide: true },
    ] : []),
    ...(user.role === 'COACH' ? [{ icon: <FileText />, label: 'Giới thiệu bản thân', value: user.coach?.bio || empty, wide: true }] : []),
  ]

  return (
    <>
      <PageHeader title="Hồ sơ & bảo mật" subtitle="Cập nhật thông tin cá nhân, mật khẩu và email đăng nhập." />
      <div className="profile-head card card-pad">
        <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
        <div className="profile-id">
          <div className="profile-name"><h2>{user.displayName}</h2><Chip tone="blue">{ROLE_LABEL[user.role]}</Chip></div>
          <p className="muted small">{user.email}{m?.memberCode ? ` · Mã ${m.memberCode}` : ''}</p>
        </div>
        <div className="profile-tabs">
          <Button onClick={openInfo}><Pencil />Chỉnh sửa hồ sơ</Button>
          <Button variant="secondary" onClick={() => { setSecTab('password'); setDialog('security') }}><Lock />Mật khẩu & email</Button>
        </div>
      </div>

      <div className={`info-grid${user.role === 'COACH' || tiles.filter((t) => !t.wide).length === 2 ? ' is-two' : ''}`}>
        {tiles.map((t) => (
          <div key={t.label} className={`card info-tile ${t.wide ? 'is-wide' : ''}`}>
            <span className="info-icon" aria-hidden="true">{t.icon}</span>
            <div><span className="muted xs">{t.label}</span><b>{t.value}</b></div>
          </div>
        ))}
      </div>

      <Modal open={dialog === 'info'} onClose={() => setDialog(null)} size="lg" title="Chỉnh sửa hồ sơ" description="Thông tin hiển thị với huấn luyện viên và lễ tân."
        footer={<><Button variant="secondary" onClick={() => setDialog(null)}>Hủy</Button><Button type="submit" form="profile-form" loading={save.isPending}>Lưu thay đổi</Button></>}>
        <form id="profile-form" className="stack" onSubmit={submit} noValidate>
          {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
          <ImageUpload label="Ảnh đại diện" purpose="avatar" round value={form.values.avatarUrl} onChange={(url) => form.set('avatarUrl', url ?? '')} />
          <div className="form-grid">
            <Input label="Họ và tên" required {...form.bind('displayName')} />
            <Input label="Số điện thoại" inputMode="tel" {...form.bind('phone')} />
            {user.role === 'MEMBER' && <>
              <Input label="Ngày sinh" type="date" {...form.bind('dateOfBirth')} />
              <Select label="Giới tính" placeholder="Chưa chọn" options={Object.entries(GENDER).map(([value, label]) => ({ value, label }))} {...form.bind('gender')} />
              <Input label="Liên hệ khẩn cấp" placeholder="Tên – số điện thoại" wrapClass="full" {...form.bind('emergencyContact')} />
              <Textarea label="Mục tiêu tập luyện" wrapClass="full" placeholder="VD: Giảm 5kg, bơi được 1km…" {...form.bind('trainingGoal')} />
            </>}
            {user.role === 'COACH' && <Textarea label="Giới thiệu bản thân" wrapClass="full" {...form.bind('bio')} />}
          </div>
        </form>
      </Modal>

      <Modal open={dialog === 'security'} onClose={() => setDialog(null)} title="Mật khẩu & email" description="Đổi mật khẩu hoặc email dùng để đăng nhập.">
        <div className="security-tabs"><Tabs value={secTab} onChange={setSecTab} items={[{ value: 'password', label: 'Đổi mật khẩu' }, { value: 'email', label: 'Đổi email đăng nhập' }]} /></div>
        {secTab === 'password'
          ? <ChangePassword onSession={(token) => { tokenStore.set(token); void reload() }} />
          : <ChangeEmail onDone={(email) => setUser({ ...user, email })} />}
      </Modal>
    </>
  )
}

function ChangePassword({ onSession }: { onSession: (token: string) => void }) {
  const form = useForm({ currentPassword: '', newPassword: '', confirmPassword: '' }, (v) => ({
    currentPassword: !v.currentPassword ? 'Nhập mật khẩu hiện tại' : undefined,
    newPassword: v.newPassword.length < 8 || v.newPassword.length > 72 ? 'Mật khẩu mới dài 8–72 ký tự' : undefined,
    confirmPassword: v.confirmPassword !== v.newPassword ? 'Mật khẩu xác nhận không khớp' : undefined,
  }))
  const action = useAction(() => api.put<{ accessToken?: string }>('/users/me/password', form.values), {
    success: 'Đã đổi mật khẩu', silentError: true, onSuccess: (r) => { if (r.accessToken) onSession(r.accessToken); form.reset() },
  })
  return (
    <section className="security-section">
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (form.check()) action.mutate(undefined, { onError: (err) => form.applyApiError(err) }) }} noValidate>
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <PasswordInput label="Mật khẩu hiện tại" required icon={<Lock />} autoComplete="current-password" {...form.bind('currentPassword')} />
        <PasswordInput label="Mật khẩu mới" required icon={<KeyRound />} autoComplete="new-password" {...form.bind('newPassword')} />
        <PasswordInput label="Xác nhận mật khẩu mới" required icon={<ShieldCheck />} autoComplete="new-password" {...form.bind('confirmPassword')} />
        <div className="security-foot"><Button type="submit" loading={action.isPending}>Cập nhật mật khẩu</Button></div>
      </form>
    </section>
  )
}

function ChangeEmail({ onDone }: { onDone: (email: string) => void }) {
  const [step, setStep] = useState<'request' | 'confirm'>('request')
  const [code, setCode] = useState('')
  const form = useForm({ newEmail: '', currentPassword: '' })
  const request = useAction(() => api.post('/users/me/email-change', { newEmail: form.values.newEmail.trim(), currentPassword: form.values.currentPassword }), {
    success: 'Đã gửi mã OTP tới email mới', silentError: true, onSuccess: () => setStep('confirm'),
  })
  const confirm = useAction(() => api.post<{ email?: string }>('/users/me/email-change/confirm', { code }), {
    success: 'Đã đổi email đăng nhập', onSuccess: (r) => { onDone(r.email ?? form.values.newEmail); setStep('request'); setCode(''); form.reset() },
  })
  return (
    <section className="security-section">
      {step === 'request' ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); request.mutate(undefined, { onError: (err) => form.applyApiError(err) }) }} noValidate>
          {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
          <Input label="Email mới" required type="email" icon={<Mail />} {...form.bind('newEmail')} />
          <PasswordInput label="Mật khẩu hiện tại" required icon={<Lock />} autoComplete="current-password" {...form.bind('currentPassword')} />
          <div className="security-foot"><Button type="submit" loading={request.isPending}>Gửi mã xác minh</Button></div>
        </form>
      ) : (
        <div className="stack">
          <Note>Nhập mã 6 số đã gửi tới <b>{form.values.newEmail}</b>.</Note>
          <OtpInput value={code} onChange={setCode} />
          <div className="security-foot"><Button variant="secondary" onClick={() => setStep('request')}>Quay lại</Button><Button loading={confirm.isPending} disabled={code.length !== 6} onClick={() => confirm.mutate()}>Xác nhận</Button></div>
        </div>
      )}
    </section>
  )
}

/* ============================== Support ============================== */
type Ticket = { id: number; subject: string; category: string; priority: string; status: string; createdAt: string; updatedAt?: string; requester: { id: number; displayName: string }; assignee: { id: number; displayName: string } | null; messageCount: number }
type TicketDetail = Ticket & { description: string; messages: { id: number; content: string; isInternal: boolean; sentAt: string; sender: { id: number; displayName: string; role: string } }[] }

// note: nhãn trạng thái yêu cầu hỗ trợ, dùng chung cho bộ lọc, bảng, thẻ chi tiết và hộp thoại xử lý
const TICKET_STATUS: Record<string, string> = { OPEN: 'Mới', ASSIGNED: 'Đã phân công', IN_PROGRESS: 'Đang xử lý', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng', CANCELLED: 'Đã hủy' }

export function SupportList({ base, staff }: { base: string; staff?: boolean }) {
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [q, setQ] = useState('')
  const [mine, setMine] = useState(false)
  const [page, setPage] = useState(1)
  const navigate = useNavigate()
  const debounced = useDebounced(q)
  const query = useApi<{ items: Ticket[]; total: number }>('/support-requests', staff
    ? { status: status || undefined, priority: priority || undefined, q: debounced || undefined, mine: mine ? 'true' : undefined, page, pageSize: 20 }
    : { status: status || undefined, priority: priority || undefined, q: debounced || undefined, page, pageSize: 20 })
  const [creating, setCreating] = useState(false)
  return (
    <>
      <PageHeader title={staff ? 'Yêu cầu hỗ trợ' : 'Trung tâm hỗ trợ'} subtitle={staff ? 'Tiếp nhận, phân công và phản hồi yêu cầu của hội viên.' : 'Gửi câu hỏi hoặc vấn đề — đội ngũ Sportigo phản hồi trong giờ làm việc.'}
        actions={!staff && <Button onClick={() => setCreating(true)}><Plus />Tạo yêu cầu</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder={staff ? 'Tìm chủ đề, hội viên…' : 'Tìm theo chủ đề…'} />
          <FilterMenu active={(status ? 1 : 0) + (priority ? 1 : 0)} onReset={() => { setStatus(''); setPriority(''); setPage(1) }}>
          <FilterField label="Trạng thái">
          <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="Lọc trạng thái">
            <option value="">Mọi trạng thái</option>{Object.entries(TICKET_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          </FilterField>
          <FilterField label="Ưu tiên">
          <select className="select" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1) }} aria-label="Lọc ưu tiên"><option value="">Mọi mức ưu tiên</option>{Object.entries(PRIORITY).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
          </FilterField>
          </FilterMenu>
          {staff && <button type="button" className={`btn btn-secondary filter-menu-btn${mine ? ' is-active' : ''}`} aria-pressed={mine} onClick={() => { setMine(!mine); setPage(1) }}><UserRound />Chỉ của tôi</button>}
        </div>
        <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<Empty icon={<Headphones />} title="Chưa có yêu cầu nào" action={!staff && <Button onClick={() => setCreating(true)}>Gửi yêu cầu đầu tiên</Button>} />}>
          {(d) => <>
            <DataTable rows={d.items} rowKey={(r) => r.id} onRowClick={(r) => navigate(`${base}/support/${r.id}`)} columns={[
              { key: 's', header: 'Chủ đề', render: (r) => <div><Link to={`${base}/support/${r.id}`} className="strong" onClick={(e) => e.stopPropagation()}>#{r.id} · {r.subject}</Link><div className="xs muted">{SUPPORT_CATEGORY[r.category] ?? r.category}</div></div> },
              ...(staff ? [{ key: 'r', header: 'Hội viên', render: (r: Ticket) => <b className="nowrap">{r.requester.displayName}</b> }] : []),
              { key: 'p', header: 'Ưu tiên', render: (r) => <Chip tone={PRIORITY[r.priority]?.[1]}>{PRIORITY[r.priority]?.[0]}</Chip> },
              { key: 'st', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} label={TICKET_STATUS[r.status]} /> },
              { key: 'a', header: 'Phụ trách', render: (r) => r.assignee ? <b className="nowrap">{r.assignee.displayName}</b> : <span className="muted">—</span> },
              { key: 't', header: 'Cập nhật', render: (r) => <div className="nowrap"><b>{time(r.updatedAt ?? r.createdAt)}</b><div className="xs muted">{date(r.updatedAt ?? r.createdAt)}</div></div> },
            ]} />
            <Pagination page={page} pageSize={20} total={d.total} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
      {!staff && <CreateTicket open={creating} onClose={() => setCreating(false)} />}
    </>
  )
}

function CreateTicket({ open, onClose }: { open: boolean; onClose: () => void }) {
  const form = useForm({ subject: '', category: 'OTHER', description: '', priority: 'MEDIUM' }, (v) => ({
    subject: v.subject.trim().length < 5 ? 'Chủ đề cần ít nhất 5 ký tự' : undefined,
    description: v.description.trim().length < 10 ? 'Nội dung cần ít nhất 10 ký tự' : undefined,
  }))
  const action = useAction(() => api.post('/support-requests', form.values), { success: 'Đã gửi yêu cầu hỗ trợ', invalidate: ['/support-requests'], silentError: true, onSuccess: () => { form.reset(); onClose() } })
  return (
    <Modal open={open} onClose={onClose} title="Yêu cầu hỗ trợ mới" footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={action.isPending} onClick={() => { if (form.check()) action.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Gửi yêu cầu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <Input label="Chủ đề" required {...form.bind('subject')} />
        <div className="form-grid">
          <Select label="Danh mục" options={Object.entries(SUPPORT_CATEGORY).map(([value, label]) => ({ value, label }))} {...form.bind('category')} />
          <Select label="Mức độ" options={Object.entries(PRIORITY).map(([value, [label]]) => ({ value, label }))} {...form.bind('priority')} />
        </div>
        <Textarea label="Mô tả chi tiết" required rows={5} {...form.bind('description')} />
      </div>
    </Modal>
  )
}

export function SupportThread({ base, staff }: { base: string; staff?: boolean }) {
  const { id } = useParams()
  const { user } = useAuth()
  const query = useApi<TicketDetail>(`/support-requests/${id}`)
  const staffList = useApi<{ items: { id: number; displayName: string; role: string }[] }>(staff ? '/users' : null, { role: user?.role === 'CENTER_MANAGER' ? undefined : 'RECEPTIONIST', status: 'ACTIVE', pageSize: 100 })
  const [content, setContent] = useState('')
  const [internal, setInternal] = useState(false)
  const [handling, setHandling] = useState(false)
  const [draft, setDraft] = useState<{ assigneeId: number | ''; status: string }>({ assigneeId: '', status: '' })
  const send = useAction(() => api.post(`/support-requests/${id}/messages`, staff ? { content, isInternal: internal } : { content }), { invalidate: [`/support-requests`], onSuccess: () => setContent('') })
  const update = useAction((body: Record<string, unknown>) => api.patch(`/support-requests/${id}`, body), { success: 'Đã cập nhật yêu cầu', invalidate: ['/support-requests'] })
  const cancel = useAction(() => api.post(`/support-requests/${id}/cancel`), { success: 'Đã hủy yêu cầu', invalidate: ['/support-requests'] })
  useEffect(() => { document.querySelector('.thread-end')?.scrollIntoView({ block: 'nearest' }) }, [query.data?.messages.length])

  if (query.isLoading) return <Loading />
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />
  const t = query.data
  const closed = ['CLOSED', 'CANCELLED'].includes(t.status)
  const dirty = draft.assigneeId !== (t.assignee?.id ?? '') || draft.status !== t.status
  const assignees = (staffList.data?.items ?? []).filter((u) => u.role === 'RECEPTIONIST' || u.role === 'CENTER_MANAGER')

  const assigneeBox = <div className={`assignee-box${!t.assignee && !closed ? ' is-waiting' : ''}`}>{t.assignee ? <Avatar name={t.assignee.displayName} size="sm" /> : <span className="info-icon"><Clock3 /></span>}<div><b>{t.assignee ? t.assignee.displayName : closed ? 'Không có người phụ trách' : 'Chờ phân công'}</b><span className="xs muted">{closed ? 'Yêu cầu đã đóng' : t.assignee ? staff ? (t.assignee.id === user?.id ? 'Bạn đang phụ trách' : 'Đang phụ trách yêu cầu') : 'Đang hỗ trợ bạn' : staff ? 'Bấm "Xử lý yêu cầu" để phân công' : 'Lễ tân sẽ tiếp nhận sớm'}</span></div></div>

  return (
    <>
      <Link to={`${base}/support`} className="back-link dark" style={{ marginBottom: 16 }}><ArrowLeft size={16} />Danh sách yêu cầu</Link>
      <PageHeader title="Chi tiết yêu cầu" subtitle={staff ? 'Phản hồi hội viên, phân công và cập nhật trạng thái xử lý.' : 'Trao đổi với đội ngũ Sportigo về vấn đề của bạn.'} />
      <section className="card ticket-hero">
        <span className="ticket-hero-icon"><Headphones /></span>
        <div className="ticket-hero-main">
          <span className="xs muted"><b style={{ fontSize: 'inherit', fontWeight: 700 }}>Yêu cầu #{t.id}</b> · {dateTime(t.createdAt)}{staff ? ` · gửi bởi ${t.requester.displayName}` : ''}</span>
          <div className="ticket-hero-head">
            <h2 className="ticket-hero-title">{t.subject}</h2>
            <StatusChip status={t.status} label={TICKET_STATUS[t.status]} />
            <Chip tone={PRIORITY[t.priority]?.[1]}>Ưu tiên {PRIORITY[t.priority]?.[0]?.toLowerCase()}</Chip>
            <Chip tone="gray">{SUPPORT_CATEGORY[t.category] ?? t.category}</Chip>
          </div>
        </div>
        {staff && <div className="ticket-hero-actions">
          <Button onClick={() => { setDraft({ assigneeId: t.assignee?.id ?? '', status: t.status }); setHandling(true) }}><Pencil />Xử lý yêu cầu</Button>
        </div>}
        {!staff && !closed && <div className="ticket-hero-actions">
          <Button variant="danger-soft" className="is-outlined" loading={cancel.isPending} onClick={() => cancel.mutate()}><XCircle />Hủy yêu cầu</Button>
        </div>}
      </section>
      {staff && <Modal open={handling} onClose={() => setHandling(false)} title={`Xử lý yêu cầu #${t.id}`} description={t.subject} footer={<><Button variant="secondary" onClick={() => setHandling(false)}>Hủy</Button><Button disabled={closed || !dirty} loading={update.isPending} onClick={() => update.mutate({ ...(draft.assigneeId !== (t.assignee?.id ?? '') ? { assigneeId: draft.assigneeId } : {}), ...(draft.status !== t.status ? { status: draft.status } : {}) }, { onSuccess: () => setHandling(false) })}>Cập nhật</Button></>}>
              <div className="stack">
                <Select label="Người phụ trách" placeholder="Chưa phân công" value={draft.assigneeId} onChange={(e) => e.target.value && setDraft((d) => ({ ...d, assigneeId: Number(e.target.value) }))} options={assignees.map((u) => ({ value: u.id, label: `${u.displayName} (${ROLE_LABEL[u.role]})` }))} disabled={closed} />
                <div className="stack" style={{ ['--gap' as string]: '8px' }}>
                  <span className="field-label">Chuyển trạng thái</span>
                  <div className="ticket-steps" role="group" aria-label="Chuyển trạng thái">
                    {([['IN_PROGRESS', <Clock3 key="i" />, 'Đang xử lý', 'Đã tiếp nhận, đang xử lý', 'is-blue'], ['RESOLVED', <CheckCircle2 key="i" />, 'Đã giải quyết', 'Vấn đề đã được xử lý xong', 'is-lime'], ['CLOSED', <Lock key="i" />, 'Đóng yêu cầu', 'Kết thúc, không nhận tin mới', 'is-gray']] as const).map(([st, icon, label, hint, tone]) => {
                      const current = t.status === st
                      const selected = draft.status === st
                      return (
                        <button key={st} type="button" className={`ticket-step ${tone}${selected ? ' is-selected' : ''}`} disabled={closed || update.isPending} aria-pressed={selected} onClick={() => setDraft((d) => ({ ...d, status: st }))}>
                          <span className="ticket-step-icon">{icon}</span>
                          <span className="ticket-step-text"><b>{label}</b><span>{hint}</span></span>
                          {current && <span className="ticket-step-tag">Hiện tại</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
      </Modal>}
      <div className="thread-layout">
        <section>
        <div className="home-col-head"><span className="row" style={{ ['--gap' as string]: '8px' }}><h2 className="card-title">Trao đổi</h2><Chip tone="blue">{t.messages.length + 1} tin nhắn</Chip>{closed && <Chip tone="gray"><Lock size={12} />Yêu cầu đã đóng</Chip>}</span></div>
        <Card pad={false} className="thread-card">
          <div className={`thread ${closed ? 'is-closed' : ''}`}>
            <div className={`msg is-origin ${t.requester.id === user?.id ? 'is-me' : 'is-them'}`}>
              <Avatar name={t.requester.displayName} size="sm" />
              <div className="msg-bubble">
                <div className="msg-meta"><b>{t.requester.id === user?.id ? 'Bạn' : t.requester.displayName}</b><span className="msg-sub">Mô tả yêu cầu</span></div>
                <p>{t.description}</p><time className="xs muted">{dateTime(t.createdAt)}</time>
              </div>
            </div>
            {t.messages.map((msg) => {
              const me = msg.sender.id === user?.id
              return (
                <div key={msg.id} className={`msg ${me ? 'is-me' : 'is-them'} ${msg.isInternal ? 'is-internal' : ''}`}>
                  <Avatar name={msg.sender.displayName} size="sm" />
                  <div className="msg-bubble">
                    <div className="msg-meta"><b>{me ? 'Bạn' : msg.sender.displayName}</b><span className="msg-sub">{ROLE_LABEL[msg.sender.role] ?? msg.sender.role}</span>{msg.isInternal && <span className="msg-tag is-internal"><Lock size={11} />Ghi chú nội bộ</span>}</div>
                    <p>{msg.content}</p><time className="xs muted">{dateTime(msg.sentAt)}</time>
                  </div>
                </div>
              )
            })}
            <span className="thread-end" />
          </div>
          {!closed && (
            <form className="composer" onSubmit={(e) => { e.preventDefault(); if (content.trim()) send.mutate() }}>
              <div className={`composer-box ${internal ? 'is-internal' : ''}`}>
                <textarea rows={3} placeholder={internal ? 'Viết ghi chú nội bộ…' : 'Nhập tin nhắn…'} value={content} onChange={(e) => setContent(e.target.value)} aria-label="Tin nhắn" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && content.trim()) send.mutate() }} />
                <div className="composer-foot">
                  {staff ? <button type="button" className={`internal-toggle${internal ? ' is-on' : ''}`} aria-pressed={internal} onClick={() => setInternal(!internal)} title="Hội viên không thấy ghi chú nội bộ"><Lock />{internal ? 'Ghi chú nội bộ · hội viên không thấy' : 'Ghi chú nội bộ'}</button> : <span className="xs muted">Ctrl + Enter để gửi</span>}
                  <Button type="submit" size="sm" loading={send.isPending} disabled={!content.trim()}><Send />Gửi</Button>
                </div>
              </div>
            </form>
          )}
        </Card>
        </section>
        <aside className="stack">
          <section>
          <div className="home-col-head"><h2 className="card-title">Xử lý</h2></div>
          {assigneeBox}
          </section>
          <section>
          <div className="home-col-head"><h2 className="card-title">Thông tin</h2></div>
          <Card>
            <ul className="ticket-facts">
              <li><span className="info-icon"><MessageSquare /></span><span className="xs muted">Tin nhắn</span><b>{t.messages.length + 1}</b></li>
              <li><span className="info-icon"><CalendarClock /></span><span className="xs muted">Tạo lúc</span><b>{dateTime(t.createdAt)}</b></li>
              <li><span className="info-icon"><History /></span><span className="xs muted">Cập nhật gần nhất</span><b>{dateTime(t.messages.at(-1)?.sentAt ?? t.createdAt)}</b></li>
            </ul>
          </Card>
          </section>
        </aside>
      </div>
    </>
  )
}
