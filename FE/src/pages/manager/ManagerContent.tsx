import { useState } from 'react'
import { CheckCircle2, Eye, XCircle, Gavel } from 'lucide-react'
import { Button, Card, ConfirmDialog, DataTable, Empty, Kv, Modal, PageHeader, QueryState, StatusChip, Tabs } from '@/components/ui'
import { useAction, useApi } from '@/lib/hooks'
import { api, asList } from '@/lib/api'
import { dateTime } from '@/lib/format'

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
            { key: 'x', header: '', className: 'actions', render: (r) => view === 'RESOLVED' ? <Button size="sm" variant="secondary" onClick={() => setDetail(r)}><Eye />Xem chi tiết</Button> : <div className="row"><Button size="sm" variant="secondary" onClick={() => setTarget({ d: r, decision: 'CONFIRM' })}><CheckCircle2 />Giữ buổi</Button><Button size="sm" variant="secondary" onClick={() => setTarget({ d: r, decision: 'REJECT' })}><XCircle />Hủy ghi nhận</Button></div> },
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
