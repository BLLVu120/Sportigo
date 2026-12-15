import { useState } from 'react'
import { Building2, CheckCircle2, Eye, EyeOff, XCircle, Gavel, Pencil, Plus, Trash2 } from 'lucide-react'
import { Alert, Button, Card, Chip, ConfirmDialog, DataTable, Empty, Input, Kv, Modal, PageHeader, QueryState, Select, StatusChip, Tabs, Textarea } from '@/components/ui'
import { ImageUpload } from '@/components/ImageUpload'
import { useAction, useApi } from '@/lib/hooks'
import { api, asList } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { useForm } from '@/lib/form'
import { facilityImage } from '@/lib/images'

/* ============================== Disputes ============================== */
type Dispute = { id: number; sessionDate: string; startsAt: string; endsAt: string; courseName: string; coachName: string; memberName: string; memberCode: string; disputeReason?: string | null; recordedAt?: string | null; status?: string; resolutionNote?: string | null; resolvedAt?: string | null; resolvedBy?: { displayName: string } | null }

export function ManagerDisputes() {
  const [view, setView] = useState<'PENDING' | 'RESOLVED'>('PENDING')
  const query = useApi<Dispute[]>('/private-courses/attendances/disputes', { status: view })
  const [detail, setDetail] = useState<Dispute | null>(null)
  const [target, setTarget] = useState<{ d: Dispute; decision: 'CONFIRM' | 'REJECT' } | null>(null)
  const resolve = useAction(({ id, decision, note }: { id: number; decision: string; note: string }) => api.post(`/private-courses/attendances/${id}/resolve`, { decision, note }), { success: 'Đã giải quyết khiếu nại', invalidate: ['/private-courses'], onSuccess: () => setTarget(null) })
  return (
    <>
      <PageHeader title="Khiếu nại điểm danh 1–1" subtitle="Hội viên không đồng ý với buổi HLV đã ghi nhận. Quyết định của bạn là cuối cùng." />
      <div style={{ marginBottom: 20 }}><Tabs value={view} onChange={setView} items={[{ value: 'PENDING', label: 'Chờ xử lý' }, { value: 'RESOLVED', label: 'Đã xử lý' }]} /></div>
      <Card pad={false}>
        <QueryState query={query} isEmpty={(d) => !asList(d).length} empty={<Empty icon={<Gavel />} title={view === 'PENDING' ? 'Không có khiếu nại' : 'Chưa có khiếu nại đã xử lý'}>{view === 'PENDING' ? 'Mọi buổi 1–1 đã được hội viên xác nhận.' : 'Khiếu nại sau khi xử lý sẽ hiện ở đây kèm ghi chú quyết định.'}</Empty>}>
          {(d) => <DataTable rows={asList<Dispute>(d)} rowKey={(r) => r.id} columns={[
            { key: 's', header: 'Buổi', render: (r) => <div className="nowrap"><b>{r.courseName}</b><div className="xs muted">{dateTime(r.startsAt)}</div></div> },
            { key: 'm', header: 'Hội viên', render: (r) => <div className="nowrap"><b>{r.memberName}</b><div className="xs muted">{r.memberCode}</div></div> },
            { key: 'c', header: 'HLV ghi nhận', render: (r) => <div className="nowrap"><b>{r.coachName}</b>{r.recordedAt && <div className="xs muted">{dateTime(r.recordedAt)}</div>}</div> },
            { key: 'r', header: 'Lý do khiếu nại', render: (r) => <span className="small">{r.disputeReason ?? '—'}</span> },
            ...(view === 'RESOLVED' ? [{ key: 'st', header: 'Kết quả', render: (r: Dispute) => <StatusChip status={r.status} label={r.status === 'CONFIRMED' ? 'Giữ buổi' : 'Hủy ghi nhận'} /> }] : []),
            { key: 'x', header: 'Thao tác', className: 'actions', render: (r) => view === 'RESOLVED' ? <Button size="sm" variant="secondary" onClick={() => setDetail(r)}><Eye />Xem chi tiết</Button> : <div className="row"><Button size="sm" variant="secondary" onClick={() => setTarget({ d: r, decision: 'CONFIRM' })}><CheckCircle2 />Giữ buổi</Button><Button size="sm" variant="secondary" onClick={() => setTarget({ d: r, decision: 'REJECT' })}><XCircle />Hủy ghi nhận</Button></div> },
          ]} />}
        </QueryState>
      </Card>
      <ConfirmDialog open={!!target} onClose={() => setTarget(null)} tone={target?.decision === 'REJECT' ? 'danger' : 'primary'}
        title={target?.decision === 'CONFIRM' ? 'Giữ buổi đã ghi nhận?' : 'Hủy ghi nhận buổi này?'}
        message={target?.decision === 'CONFIRM' ? 'Buổi được tính là đã học và trừ vào gói của hội viên.' : 'Buổi được hoàn lại vào gói của hội viên; HLV không được tính công buổi này.'}
        confirmLabel={target?.decision === 'CONFIRM' ? 'Giữ buổi' : 'Hủy ghi nhận'} reason={{ label: 'Ghi chú quyết định', min: 5 }} loading={resolve.isPending}
        onConfirm={(note) => target && resolve.mutate({ id: target.d.id, decision: target.decision, note: note ?? '' })} />
      <Modal open={!!detail} onClose={() => setDetail(null)} title={<span className="row" style={{ ['--gap' as string]: '10px' }}>Chi tiết khiếu nại{detail && <StatusChip status={detail.status} label={detail.status === 'CONFIRMED' ? 'Giữ buổi' : 'Hủy ghi nhận'} />}</span>} description={detail ? `${detail.courseName} · ${dateTime(detail.startsAt)}` : undefined}
        footer={<Button variant="secondary" onClick={() => setDetail(null)}>Đóng</Button>}>
        {detail && <div className="confirm-summary"><Kv items={[
          ['Hội viên', `${detail.memberName} · ${detail.memberCode}`],
          ['HLV ghi nhận', detail.coachName],
          ['Lý do khiếu nại', detail.disputeReason || '—'],
          ['Quyết định', detail.status === 'CONFIRMED' ? 'Giữ buổi — trừ vào gói' : 'Hủy ghi nhận — hoàn buổi vào gói'],
          ['Ghi chú quyết định', detail.resolutionNote || '—'],
          ['Người xử lý', detail.resolvedBy?.displayName ?? '—'],
          ['Thời điểm', detail.resolvedAt ? dateTime(detail.resolvedAt) : '—'],
        ]} /></div>}
      </Modal>
    </>
  )
}

/* ============================== Landing facilities ============================== */
type LandingFacility = { id: number; name: string; description?: string | null; imageUrl?: string | null; sortOrder: number; isActive: boolean }

const FACILITIES_URL = '/landing-facilities'
const FACILITY_INVALIDATE = [FACILITIES_URL, '/public/landing']

export function ManagerLandingFacilities() {
  const query = useApi<LandingFacility[]>(FACILITIES_URL)
  const [edit, setEdit] = useState<LandingFacility | 'new' | null>(null)
  const [del, setDel] = useState<LandingFacility | null>(null)
  const all = query.data ?? []
  const toggle = useAction((f: LandingFacility) => api.put(`${FACILITIES_URL}/${f.id}`, { isActive: !f.isActive }), { success: 'Đã cập nhật hiển thị', invalidate: FACILITY_INVALIDATE })
  const remove = useAction((id: number) => api.delete(`${FACILITIES_URL}/${id}`), { success: 'Đã xóa cơ sở vật chất', invalidate: FACILITY_INVALIDATE, onSuccess: () => setDel(null) })
  // Mục mới mặc định đứng cuối danh sách
  const nextOrder = all.reduce((max, f) => Math.max(max, f.sortOrder), 0) + 10
  return (
    <>
      <PageHeader title="Cơ sở vật chất" subtitle={`Các thẻ ở mục “Cơ sở vật chất” trên trang chủ · ${all.filter((f) => f.isActive).length}/${all.length} đang hiển thị.`} actions={<Button onClick={() => setEdit('new')}><Plus />Thêm mục</Button>} />
      <Card pad={false}>
        <QueryState query={query} isEmpty={(d) => !d.length} empty={<Empty icon={<Building2 />} title="Chưa có cơ sở vật chất">Thêm mục đầu tiên để hiển thị ở trang chủ.</Empty>}>
          {(list) => <DataTable rows={list} rowKey={(f) => f.id} columns={[
            { key: 'o', header: 'Thứ tự', render: (f) => <span className="tabular">{f.sortOrder}</span> },
            { key: 'n', header: 'Tên', render: (f) => <div className="row" style={{ ['--gap' as string]: '10px', flexWrap: 'nowrap' }}><span className="room-thumb"><img src={facilityImage(f.name, f.id, f.imageUrl)} alt="" loading="lazy" /></span><b>{f.name}</b></div> },
            { key: 'd', header: 'Mô tả', render: (f) => <span className="muted small">{f.description || '—'}</span> },
            { key: 's', header: 'Trạng thái', render: (f) => <Chip tone={f.isActive ? 'lime' : 'gray'}>{f.isActive ? 'Đang hiển thị' : 'Đang ẩn'}</Chip> },
            { key: 'x', header: 'Thao tác', className: 'actions', render: (f) => <div className="row">
              <Button size="sm" variant="secondary" loading={toggle.isPending && toggle.variables?.id === f.id} onClick={() => toggle.mutate(f)}>{f.isActive ? <><EyeOff />Ẩn</> : <><Eye />Hiện</>}</Button>
              <Button size="sm" variant="secondary" onClick={() => setEdit(f)}><Pencil />Sửa</Button>
              <Button size="sm" variant="danger-soft" className="is-outlined" onClick={() => setDel(f)}><Trash2 />Xóa</Button>
            </div> },
          ]} />}
        </QueryState>
      </Card>
      {edit && <LandingFacilityForm facility={edit === 'new' ? null : edit} defaultOrder={nextOrder} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} tone="danger" title={`Xóa “${del?.name}”?`} message="Mục này sẽ biến mất khỏi trang chủ. Nếu chỉ muốn tạm ẩn, hãy dùng nút Ẩn." confirmLabel="Xóa" loading={remove.isPending} onConfirm={() => del && remove.mutate(del.id)} />
    </>
  )
}

function LandingFacilityForm({ facility, defaultOrder, onClose }: { facility: LandingFacility | null; defaultOrder: number; onClose: () => void }) {
  const form = useForm({ name: facility?.name ?? '', description: facility?.description ?? '', imageUrl: facility?.imageUrl ?? '', sortOrder: String(facility?.sortOrder ?? defaultOrder), isActive: facility ? String(facility.isActive) : 'true' }, (v) => ({
    name: !v.name.trim() ? 'Nhập tên' : undefined,
    sortOrder: !/^\d{1,4}$/.test(v.sortOrder.trim()) ? 'Nhập số từ 0 đến 9999' : undefined,
  }))
  const save = useAction(() => {
    const v = form.values
    const body = { name: v.name.trim(), description: v.description.trim() || null, imageUrl: v.imageUrl || null, sortOrder: Number(v.sortOrder), isActive: v.isActive === 'true' }
    return facility ? api.put(`${FACILITIES_URL}/${facility.id}`, body) : api.post(FACILITIES_URL, body)
  }, { success: 'Đã lưu cơ sở vật chất', invalidate: FACILITY_INVALIDATE, silentError: true, onSuccess: onClose })
  return (
    <Modal open onClose={onClose} title={facility ? 'Sửa cơ sở vật chất' : 'Thêm cơ sở vật chất'} footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button loading={save.isPending} onClick={() => { if (form.check()) save.mutate(undefined, { onError: (e) => form.applyApiError(e) }) }}>Lưu</Button></>}>
      <div className="stack">
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <Input label="Tên" required maxLength={160} placeholder="VD: Hồ bơi trong nhà" {...form.bind('name')} />
        <Textarea label="Mô tả ngắn" rows={2} maxLength={300} placeholder="VD: Bể bơi nước ấm 25m, hệ thống lọc tuần hoàn." {...form.bind('description')} />
        <div className="form-grid">
          <Input label="Thứ tự" type="number" min={0} max={9999} hint="Số nhỏ đứng trước" {...form.bind('sortOrder')} />
          <Select label="Hiển thị" options={[{ value: 'true', label: 'Hiện trên trang chủ' }, { value: 'false', label: 'Ẩn' }]} {...form.bind('isActive')} />
        </div>
        <ImageUpload label="Ảnh (để trống sẽ dùng ảnh minh họa theo tên)" purpose="content" value={form.values.imageUrl} onChange={(u) => form.set('imageUrl', u ?? '')} />
      </div>
    </Modal>
  )
}
