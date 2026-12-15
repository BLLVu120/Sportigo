import { useState } from 'react'
import { Check, X, Download, FileText, HandCoins, Pencil, Plus, ScrollText, TicketPercent } from 'lucide-react'
import { Alert, Button, Card, Chip, DataTable, Empty, Input, Kv, Modal, PageHeader, Pagination, QueryState, Select, StatusChip, Textarea, Note, SearchInput } from '@/components/ui'
import { FilterField, FilterMenu } from '@/components/FilterCard'
import { useAction, useApi, useDebounced } from '@/lib/hooks'
import { api, asList, download, totalOf } from '@/lib/api'
import { date, dateTime, isoDay, time, isoToLocal, money, toNumber } from '@/lib/format'
import { CHANNEL, ITEM_TYPE, statusLabel } from '@/lib/labels'
import { useForm } from '@/lib/form'

/* ============================== Payments ============================== */
type Payment = { id: number; reference: string; amount: string; channel: string; status: string; paidAt?: string | null; createdAt: string; paymentMethod?: { name?: string; code?: string }; order: { id: number; orderNumber: string; memberId: number; member?: { memberCode: string; user: { displayName: string } }; invoice?: { id: number; invoiceNumber?: string } | null; items: { id: number; itemName: string; itemType: string }[] } }

export function ManagerPayments() {
  const [q, setQ] = useState('')
  const debounced = useDebounced(q)
  const [status, setStatus] = useState('')
  const [channel, setChannel] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const query = useApi<{ items: Payment[]; total: number }>('/payments', { q: debounced.trim() || undefined, status: status || undefined, channel: channel || undefined, from: from || undefined, to: to ? `${to}T23:59:59` : undefined, page, limit: 20 })
  const reset = () => setPage(1)
  return (
    <>
      <PageHeader title="Giao dịch thanh toán" subtitle="Mọi khoản thu qua VNPay, tại quầy và ví Sportigo." />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={(v) => { setQ(v); reset() }} placeholder="Mã đơn, mã GD, hội viên…" />
          <FilterMenu active={[status, channel, from, to].filter(Boolean).length} onReset={() => { setStatus(''); setChannel(''); setFrom(''); setTo(''); reset() }}>
            <FilterField label="Trạng thái"><select className="select" value={status} onChange={(e) => { setStatus(e.target.value); reset() }}><option value="">Mọi trạng thái</option>{['SUCCESS', 'PENDING', 'FAILED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].map((st) => <option key={st} value={st}>{statusLabel(st)}</option>)}</select></FilterField>
            <FilterField label="Kênh"><select className="select" value={channel} onChange={(e) => { setChannel(e.target.value); reset() }}><option value="">Mọi kênh</option>{Object.entries(CHANNEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></FilterField>
            <FilterField label="Từ ngày"><input className="input" type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); reset() }} /></FilterField>
            <FilterField label="Đến ngày"><input className="input" type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); reset() }} /></FilterField>
          </FilterMenu>
        </div>
        <QueryState query={query} isEmpty={(d) => !asList(d).length} empty={<Empty icon={<HandCoins />} title="Không có giao dịch" />}>
          {(d) => <>
            <DataTable rows={asList<Payment>(d)} rowKey={(r) => r.id} columns={[
              { key: 'r', header: 'Đơn / giao dịch', render: (r) => <div className="nowrap"><b>{r.order.orderNumber}</b><div className="xs muted">{r.reference}</div></div> },
              { key: 'm', header: 'Hội viên', render: (r) => r.order.member ? <div className="nowrap"><b>{r.order.member.user.displayName}</b><div className="xs muted">{r.order.member.memberCode}</div></div> : '—' },
              { key: 'i', header: 'Dịch vụ', render: (r) => <span className="small">{r.order.items.map((i) => i.itemName).join(', ') || '—'}</span> },
              { key: 'c', header: 'Kênh', render: (r) => <Chip tone={r.channel === 'ONLINE' ? 'blue' : r.channel === 'WALLET' ? 'sky' : 'gray'}>{CHANNEL[r.channel] ?? r.channel}</Chip> },
              { key: 'a', header: 'Số tiền', render: (r) => <b className="cash-amount">{money(r.amount)}</b> },
              { key: 't', header: 'Thời gian', render: (r) => <div><b>{time(r.paidAt ?? r.createdAt)}</b><div className="xs muted">{date(r.paidAt ?? r.createdAt)}</div></div> },
              { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
              { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => r.order.invoice ? <Button size="sm" variant="secondary" onClick={() => download(`/invoices/${r.order.invoice!.id}/pdf`, undefined, `hoa-don-${r.order.orderNumber}.pdf`)}><FileText />Hóa đơn</Button> : null },
            ]} />
            <Pagination page={page} pageSize={20} total={totalOf(d)} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
    </>
  )
}

/* ============================== Refunds ============================== */
type Refund = { id: number; status: string; requestedAmount: string; approvedAmount?: string | null; reason: string; reviewNote?: string | null; requestedAt: string; reviewedAt?: string | null; completedAt?: string | null; member: { memberCode: string; user: { displayName: string; email: string } }; orderItem: { itemName: string; itemType: string; finalPrice?: string; unitPrice?: string; order: { orderNumber: string } }; payment?: { channel: string; reference: string; amount: string } | null }

export function ManagerRefunds() {
  const query = useApi<Refund[]>('/refund-requests')
  const [status, setStatus] = useState('OPEN')
  const [open, setOpen] = useState<Refund | null>(null)
  const [q, setQ] = useState('')
  const kw = q.trim().toLowerCase()
  const list = (query.data ?? []).filter((r) => status === 'ALL' || (status === 'OPEN' ? ['REQUESTED', 'UNDER_REVIEW', 'APPROVED'].includes(r.status) : r.status === status)).filter((r) => !kw || [r.member.user.displayName, r.member.memberCode, r.orderItem.itemName, r.orderItem.order.orderNumber].some((v) => v?.toLowerCase().includes(kw)))
  const count = (s: string[]) => (query.data ?? []).filter((r) => s.includes(r.status)).length
  return (
    <>
      <PageHeader title="Yêu cầu hoàn tiền" subtitle="Tiếp nhận → xem xét → duyệt hoặc từ chối → hoàn tất chuyển tiền." />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Tìm theo hội viên, dịch vụ hoặc mã đơn…" />
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Lọc trạng thái">
            <option value="OPEN">Cần xử lý ({count(['REQUESTED', 'UNDER_REVIEW', 'APPROVED'])})</option>
            <option value="COMPLETED">Đã hoàn ({count(['COMPLETED'])})</option>
            <option value="REJECTED">Từ chối ({count(['REJECTED'])})</option>
            <option value="ALL">Tất cả</option>
          </select>
        </div>
        <QueryState query={query} isEmpty={() => !list.length} empty={<Empty icon={<HandCoins />} title={kw ? 'Không có yêu cầu phù hợp' : 'Không có yêu cầu'}>{kw ? 'Thử từ khóa khác.' : undefined}</Empty>}>
          {() => <DataTable rows={list} rowKey={(r) => r.id} onRowClick={setOpen} columns={[
            { key: 'm', header: 'Hội viên', render: (r) => <div className="nowrap"><b>{r.member.user.displayName}</b><div className="xs muted">{r.member.memberCode}</div></div> },
            { key: 'i', header: 'Dịch vụ', render: (r) => <div><span className="small">{r.orderItem.itemName}</span><div className="xs muted">{ITEM_TYPE[r.orderItem.itemType] ?? r.orderItem.itemType} · {r.orderItem.order.orderNumber}</div></div> },
            { key: 'a', header: 'Yêu cầu', render: (r) => <div><b>{money(r.requestedAmount)}</b>{r.approvedAmount && <div className="xs muted">Duyệt {money(r.approvedAmount)}</div>}</div> },
            { key: 't', header: 'Ngày gửi', render: (r) => <span className="small muted">{date(r.requestedAt)}</span> },
            { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.status} /> },
          ]} />}
        </QueryState>
      </Card>
      {open && <RefundModal refund={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function RefundModal({ refund: r, onClose }: { refund: Refund; onClose: () => void }) {
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState(String(toNumber(r.requestedAmount)))
  const review = useAction((decision: 'REVIEW' | 'APPROVE' | 'REJECT') => api.patch(`/refund-requests/${r.id}/review`, { decision, note: note.trim(), ...(decision === 'APPROVE' ? { approvedAmount: Number(amount) } : {}) }), { success: 'Đã cập nhật yêu cầu', invalidate: ['/refund-requests', '/payments'], onSuccess: onClose })
  const complete = useAction(() => api.post(`/refund-requests/${r.id}/complete`), { success: 'Đã hoàn tất hoàn tiền', invalidate: ['/refund-requests', '/payments'], onSuccess: onClose })
  const noteOk = note.trim().length >= 3
  const steps = ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'COMPLETED']
  const idx = r.status === 'REJECTED' ? 2 : steps.indexOf(r.status)
  return (
    <Modal open onClose={onClose} size="lg" title="Yêu cầu hoàn tiền" description={ITEM_TYPE[r.orderItem.itemType] ? `${ITEM_TYPE[r.orderItem.itemType]} · gửi ${date(r.requestedAt)}` : undefined}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Đóng</Button>
        {r.status === 'REQUESTED' && <Button disabled={!noteOk} loading={review.isPending} onClick={() => review.mutate('REVIEW')}>Tiếp nhận xem xét</Button>}
        {r.status === 'UNDER_REVIEW' && <><Button variant="secondary" disabled={!noteOk} loading={review.isPending && review.variables === 'REJECT'} onClick={() => review.mutate('REJECT')}><X />Từ chối</Button><Button disabled={!noteOk || !(Number(amount) > 0) || Number(amount) > toNumber(r.requestedAmount)} loading={review.isPending && review.variables === 'APPROVE'} onClick={() => review.mutate('APPROVE')}><Check />Duyệt {money(amount)}</Button></>}
        {r.status === 'APPROVED' && <Button loading={complete.isPending} onClick={() => complete.mutate()}>Xác nhận đã hoàn tiền</Button>}
      </>}>
      <div className="stack" style={{ ['--gap' as string]: '20px' }}>
        <ol className="stepper" aria-label="Tiến trình">
          {['Tiếp nhận', 'Xem xét', r.status === 'REJECTED' ? 'Từ chối' : 'Duyệt', 'Hoàn tất'].map((s, i) => <li key={s} className={i < idx ? 'is-done' : i === idx ? (r.status === 'REJECTED' ? 'is-error' : 'is-current') : ''}><span>{i + 1}</span>{s}</li>)}
        </ol>
        <div className="cash-confirm">
          <div className="cash-hero">
            <span className="cash-hero-copy"><span className="cash-hero-label">Số tiền yêu cầu hoàn</span><span className="xs muted">{r.approvedAmount ? `Đã duyệt ${money(r.approvedAmount)}` : 'Chưa duyệt'}</span></span>
            <b className="cash-hero-value">{money(r.requestedAmount)}</b>
          </div>
          <div className="confirm-summary"><Kv items={[
            ['Họ tên', r.member.user.displayName],
            ['Mã hội viên', r.member.memberCode],
            ['Đơn hàng', r.orderItem.order.orderNumber],
            ['Dịch vụ', r.orderItem.itemName],
            ['Giao dịch gốc', r.payment ? `${CHANNEL[r.payment.channel] ?? r.payment.channel} · ${money(r.payment.amount)}` : 'Ví Sportigo'],
            ['Ngày gửi', dateTime(r.requestedAt)],
          ]} /></div>
        </div>
        <p className="assess-comment"><b>Lý do hội viên:</b> {r.reason}</p>
        {r.reviewNote && <p className="assess-comment is-rec"><b>Ghi chú xử lý:</b> {r.reviewNote}</p>}
        {['REQUESTED', 'UNDER_REVIEW'].includes(r.status) && <>
          {r.status === 'UNDER_REVIEW' && <Input label="Số tiền duyệt hoàn (VND)" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} hint={`Tối đa ${money(r.requestedAmount)}`} />}
          <Textarea label="Ghi chú xử lý" required value={note} onChange={(e) => setNote(e.target.value)} hint="Hội viên sẽ thấy ghi chú này." />
        </>}
        {r.status === 'APPROVED' && <Note>Hoàn {money(r.approvedAmount)} về {r.payment?.channel === 'ONLINE' ? 'tài khoản VNPay của hội viên' : 'ví Sportigo'}, rồi bấm xác nhận.</Note>}
      </div>
    </Modal>
  )
}

/* ============================== Promotions ============================== */
type Promotion = { id: number; code: string; name: string; discountType: 'PERCENTAGE' | 'FIXED_AMOUNT'; discountValue: string; maxDiscount?: string | null; minOrderAmount: string; applicableType: string; startAt: string; endAt: string; totalUsageLimit?: number | null; perMemberLimit?: number | null; isPublic: boolean; status: string }

/** Nhãn trạng thái khuyến mãi — dùng chung cho bảng, ô lọc và form */
const PROMO_STATUS_LABEL: Record<string, string> = { DRAFT: 'Bản nháp', ACTIVE: 'Đang chạy', INACTIVE: 'Tạm dừng', EXPIRED: 'Hết hạn' }

export function ManagerPromotions() {
  const query = useApi<Promotion[]>('/promotions')
  const [edit, setEdit] = useState<Promotion | 'new' | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const kw = q.trim().toLowerCase()
  const all = asList<Promotion>(query.data)
  const list = all.filter((p) => (!status || p.status === status) && (!kw || [p.code, p.name].some((v) => v.toLowerCase().includes(kw))))
  return (
    <>
      <PageHeader title="Khuyến mãi" subtitle="Mã giảm giá theo phần trăm hoặc số tiền, giới hạn lượt dùng và phạm vi dịch vụ." actions={<Button onClick={() => setEdit('new')}><Plus />Tạo mã</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={setQ} placeholder="Tìm theo mã hoặc tên chương trình…" />
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái">
            <option value="">Mọi trạng thái ({all.length})</option>
            {['ACTIVE', 'DRAFT', 'INACTIVE', 'EXPIRED'].map((st) => <option key={st} value={st}>{PROMO_STATUS_LABEL[st]} ({all.filter((p) => p.status === st).length})</option>)}
          </select>
        </div>
        <QueryState query={query} isEmpty={() => !list.length} empty={<Empty icon={<TicketPercent />} title={all.length ? 'Không có mã phù hợp' : 'Chưa có mã khuyến mãi'}>{all.length ? 'Thử từ khóa hoặc trạng thái khác.' : undefined}</Empty>}>
          {() => <DataTable rows={list} rowKey={(p) => p.id} columns={[
            { key: 'c', header: 'Mã', render: (p) => <div className="nowrap"><span className="promo-code mono">{p.code}</span><div className="xs muted" style={{ marginTop: 4 }}>{p.name}</div></div> },
            { key: 'v', header: 'Mức giảm', render: (p) => <div className="nowrap"><b className="text-orange">{p.discountType === 'PERCENTAGE' ? `−${toNumber(p.discountValue)}%` : `−${money(p.discountValue)}`}</b>{p.maxDiscount ? <div className="xs muted">Tối đa {money(p.maxDiscount)}</div> : null}</div> },
            { key: 'm', header: 'Điều kiện', render: (p) => <div className="nowrap small">{toNumber(p.minOrderAmount) > 0 ? `Đơn từ ${money(p.minOrderAmount)}` : 'Không yêu cầu'}<div className="xs muted">{p.applicableType === 'ALL' ? 'Mọi dịch vụ' : ITEM_TYPE[p.applicableType] ?? p.applicableType}</div></div> },
            { key: 't', header: 'Hiệu lực', render: (p) => <div className="nowrap"><b>{date(p.startAt)}</b><div className="xs muted">đến {date(p.endAt)}</div></div> },
            { key: 'p', header: 'Hiển thị', render: (p) => <Chip tone={p.isPublic ? 'blue' : 'gray'}>{p.isPublic ? 'Công khai' : 'Mã riêng'}</Chip> },
            { key: 's', header: 'Trạng thái', render: (p) => <StatusChip status={p.status} label={PROMO_STATUS_LABEL[p.status]} /> },
            { key: 'x', header: 'Thao tác', className: 'actions', render: (p) => <Button size="sm" variant="secondary" onClick={() => setEdit(p)}><Pencil />Sửa</Button> },
          ]} />}
        </QueryState>
      </Card>
      {edit && <PromotionForm promo={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function PromotionForm({ promo: p, onClose }: { promo: Promotion | null; onClose: () => void }) {
  const form = useForm({
    code: p?.code ?? '', name: p?.name ?? '', discountType: p?.discountType ?? 'PERCENTAGE', discountValue: p ? String(toNumber(p.discountValue)) : '10', maxDiscount: p?.maxDiscount ? String(toNumber(p.maxDiscount)) : '',
    minOrderAmount: p ? String(toNumber(p.minOrderAmount)) : '0', applicableType: p?.applicableType ?? 'ALL', startAt: isoToLocal(p?.startAt) || `${isoDay()}T00:00`, endAt: isoToLocal(p?.endAt),
    totalUsageLimit: p?.totalUsageLimit ? String(p.totalUsageLimit) : '', perMemberLimit: p?.perMemberLimit ? String(p.perMemberLimit) : '1', isPublic: p?.isPublic ?? true, status: p?.status ?? 'DRAFT',
  }, (v) => ({
    code: !/^[A-Za-z0-9_-]{3,50}$/.test(v.code.trim()) ? '3–50 ký tự chữ, số, - hoặc _' : undefined,
    name: v.name.trim().length < 2 ? 'Nhập tên chương trình' : undefined,
    discountValue: !(Number(v.discountValue) > 0) ? 'Phải lớn hơn 0' : v.discountType === 'PERCENTAGE' && Number(v.discountValue) > 100 ? 'Tối đa 100%' : undefined,
    endAt: !v.endAt ? 'Chọn thời gian kết thúc' : v.endAt <= v.startAt ? 'Phải sau thời gian bắt đầu' : undefined,
  }))
  const save = useAction(() => {
    const v = form.values
    const body = { code: v.code.trim().toUpperCase(), name: v.name.trim(), discountType: v.discountType, discountValue: Number(v.discountValue), maxDiscount: v.maxDiscount ? Number(v.maxDiscount) : null, minOrderAmount: Number(v.minOrderAmount || 0), applicableType: v.applicableType, startAt: new Date(v.startAt).toISOString(), endAt: new Date(v.endAt).toISOString(), totalUsageLimit: v.totalUsageLimit ? Number(v.totalUsageLimit) : null, perMemberLimit: v.perMemberLimit ? Number(v.perMemberLimit) : null, isPublic: v.isPublic, status: v.status }
    return p ? api.patch(`/promotions/${p.id}`, body) : api.post('/promotions', body)
  }, { success: 'Đã lưu khuyến mãi', invalidate: ['/promotions'], silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} size="lg" title={p ? `Sửa mã ${p.code}` : 'Tạo mã khuyến mãi'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <div className="form-grid">
          <Input label="Mã" required placeholder="VD: SUMMER25" {...form.bind('code')} style={{ textTransform: 'uppercase' }} />
          <Input label="Tên chương trình" required {...form.bind('name')} />
          <Select label="Kiểu giảm" options={[{ value: 'PERCENTAGE', label: 'Phần trăm (%)' }, { value: 'FIXED_AMOUNT', label: 'Số tiền (VND)' }]} {...form.bind('discountType')} />
          <Input label={form.values.discountType === 'PERCENTAGE' ? 'Mức giảm (%)' : 'Mức giảm (VND)'} type="number" required {...form.bind('discountValue')} />
          {form.values.discountType === 'PERCENTAGE' && <Input label="Giảm tối đa (VND)" type="number" placeholder="Không giới hạn" {...form.bind('maxDiscount')} />}
          <Input label="Đơn tối thiểu (VND)" type="number" {...form.bind('minOrderAmount')} />
          <Select label="Áp dụng cho" options={[{ value: 'ALL', label: 'Mọi dịch vụ' }, { value: 'GROUP_CLASS', label: 'Lớp nhóm' }, { value: 'PRIVATE_COURSE', label: 'Khóa 1–1' }, { value: 'MEMBERSHIP', label: 'Gói hội viên' }]} {...form.bind('applicableType')} />
          <Select label="Trạng thái" options={Object.entries(PROMO_STATUS_LABEL).map(([value, label]) => ({ value, label }))} {...form.bind('status')} />
          <Input label="Bắt đầu" required type="datetime-local" {...form.bind('startAt')} />
          <Input label="Kết thúc" required type="datetime-local" {...form.bind('endAt')} />
          <Input label="Tổng lượt dùng" type="number" placeholder="Không giới hạn" {...form.bind('totalUsageLimit')} />
          <Input label="Lượt/hội viên" type="number" placeholder="Không giới hạn" {...form.bind('perMemberLimit')} />
        </div>
        <label className={`status-toggle${form.values.isPublic ? ' is-on' : ''}`}><span className="status-toggle-copy"><b>{form.values.isPublic ? 'Công khai' : 'Mã riêng'}</b></span><span className="switch"><input type="checkbox" role="switch" aria-label="Hiển thị công khai cho hội viên khi thanh toán" checked={form.values.isPublic} onChange={(e) => form.set('isPublic', e.target.checked)} /></span></label>
      </div>
    </Modal>
  )
}

/* ============================== Audit logs ============================== */
type Audit = { id: number; action: string; entityType: string; entityId: string; oldData?: unknown; newData?: unknown; ipAddress?: string | null; createdAt: string; actor?: { displayName: string; email: string } | null }

export function ManagerAudit() {
  const [q, setQ] = useState('')
  const debounced = useDebounced(q)
  const [action, setAction] = useState('')
  const [entityType, setEntityType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Audit | null>(null)
  const filters = { q: debounced.trim() || undefined, action: action || undefined, entityType: entityType || undefined, from: from || undefined, to: to ? `${to}T23:59:59` : undefined }
  const query = useApi<{ items: Audit[]; total: number; facets: { actions: string[]; entityTypes: string[] } }>('/audit-logs', { ...filters, page, limit: 30 })
  const facets = query.data?.facets
  return (
    <>
      <PageHeader title="Nhật ký hệ thống" subtitle="Mọi thao tác quan trọng: ai làm, lúc nào, dữ liệu trước và sau." actions={<Button variant="secondary" onClick={() => download('/audit-logs/export', filters, 'nhat-ky.xlsx')}><Download />Xuất Excel</Button>} />
      <Card pad={false}>
        <div className="toolbar">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Tìm theo người thực hiện, hành động hoặc đối tượng…" />
          <FilterMenu active={[action, entityType, from, to].filter(Boolean).length} onReset={() => { setAction(''); setEntityType(''); setFrom(''); setTo(''); setPage(1) }}>
            <FilterField label="Hành động">
              <select className="select" value={action} onChange={(e) => { setAction(e.target.value); setPage(1) }} aria-label="Hành động"><option value="">Mọi hành động</option>{facets?.actions.map((a) => <option key={a} value={a}>{a}</option>)}</select>
            </FilterField>
            <FilterField label="Đối tượng">
              <select className="select" value={entityType} onChange={(e) => { setEntityType(e.target.value); setPage(1) }} aria-label="Đối tượng"><option value="">Mọi đối tượng</option>{facets?.entityTypes.map((a) => <option key={a} value={a}>{a}</option>)}</select>
            </FilterField>
            <FilterField label="Từ ngày">
              <input className="input" type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1) }} aria-label="Từ ngày" />
            </FilterField>
            <FilterField label="Đến ngày">
              <input className="input" type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1) }} aria-label="Đến ngày" />
            </FilterField>
          </FilterMenu>
        </div>
        <QueryState query={query} isEmpty={(d) => !d.items.length} empty={<Empty icon={<ScrollText />} title="Không có bản ghi" />}>
          {(d) => <>
            <DataTable rows={d.items} rowKey={(r) => r.id} onRowClick={setOpen} columns={[
              { key: 't', header: 'Thời gian', render: (r) => <div><b>{time(r.createdAt)}</b><div className="xs muted">{date(r.createdAt)}</div></div> },
              { key: 'a', header: 'Người thực hiện', render: (r) => r.actor ? <div className="nowrap"><b>{r.actor.displayName}</b><div className="xs muted">{r.actor.email}</div></div> : <span className="muted small">Hệ thống</span> },
              { key: 'c', header: 'Hành động', render: (r) => <span className="mono small">{r.action}</span> },
              { key: 'e', header: 'Đối tượng', render: (r) => <Chip tone="gray">{r.entityType} #{r.entityId}</Chip> },
            ]} />
            <Pagination page={page} pageSize={30} total={totalOf(d)} onChange={setPage} />
          </>}
        </QueryState>
      </Card>
      {open && (
        <Modal open onClose={() => setOpen(null)} size="lg" title={open.action} description={`${open.entityType} #${open.entityId} · ${dateTime(open.createdAt)}${open.ipAddress ? ` · IP ${open.ipAddress}` : ''}`}>
          <div className="grid grid-2 diff-grid">
            <section className="adj-box"><div className="adj-box-head"><b>Trước</b></div><pre className="code-block diff-code">{open.oldData ? JSON.stringify(open.oldData, null, 2) : '—'}</pre></section>
            <section className="adj-box"><div className="adj-box-head"><b>Sau</b></div><pre className="code-block diff-code">{open.newData ? JSON.stringify(open.newData, null, 2) : '—'}</pre></section>
          </div>
        </Modal>
      )}
    </>
  )
}
