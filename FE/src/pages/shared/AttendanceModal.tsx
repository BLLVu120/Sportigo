import { useState } from 'react'
import { Check, CheckCircle2, Users, X } from 'lucide-react'
import { Avatar, Button, Empty, Modal, Note, QueryState } from '@/components/ui'
import { useAction, useApi } from '@/lib/hooks'
import { api } from '@/lib/api'
import { dateLong, time } from '@/lib/format'

type Roster = { session: { id: number; startsAt: string; class: { name: string } }; isLocked: boolean; students: { registrationId: number; member: { id: number; displayName: string; memberCode: string }; attendance: { status: string; note?: string | null } | null }[] }

/** Hộp thoại điểm danh buổi lớp nhóm; readOnly cho quản lý (BE chỉ cho HLV lưu điểm danh) */
export function AttendanceModal({ session, onClose, readOnly = false }: { session: { id: number; startsAt: string; endsAt: string; room?: { name: string } | null; class: { name: string } }; onClose: () => void; readOnly?: boolean }) {
  const query = useApi<Roster>(`/class-sessions/${session.id}/attendance`)
  const [marks, setMarks] = useState<Record<number, 'PRESENT' | 'ABSENT'>>({})
  const save = useAction(() => api.put(`/class-sessions/${session.id}/attendance`, {
    records: (query.data?.students ?? []).map((s) => ({ classRegistrationId: s.registrationId, status: marks[s.registrationId] ?? (s.attendance?.status === 'ABSENT' ? 'ABSENT' : 'PRESENT') })),
  }), { success: 'Đã lưu điểm danh', invalidate: ['/coaches/me/sessions', `/class-sessions/${session.id}`], onSuccess: onClose })
  const students = query.data?.students ?? []
  const value = (s: Roster['students'][number]) => marks[s.registrationId] ?? (s.attendance?.status === 'ABSENT' ? 'ABSENT' : s.attendance ? 'PRESENT' : undefined)
  const present = students.filter((s) => value(s) === 'PRESENT').length
  const absent = students.filter((s) => value(s) === 'ABSENT').length
  const pending = students.length - present - absent
  const locked = readOnly || !!query.data?.isLocked
  const setAll = (v: 'PRESENT' | 'ABSENT') => setMarks(Object.fromEntries(students.map((s) => [s.registrationId, v])))
  const pct = (n: number) => `${students.length ? (n / students.length) * 100 : 0}%`
  return (
    <Modal open onClose={onClose} size="lg" title={`Điểm danh · ${session.class.name}`} description={`${dateLong(session.startsAt)} · ${time(session.startsAt)}–${time(session.endsAt)}${session.room ? ` · ${session.room.name}` : ''}`}
      footer={<>
        {!locked && students.length > 0 && <div className="att-bulk">
          <Button variant="secondary" className="att-all" onClick={() => setAll('PRESENT')}><CheckCircle2 />Tất cả có mặt</Button>
          {Object.keys(marks).length > 0 && <Button variant="secondary" onClick={() => setMarks({})}>Đặt lại</Button>}
        </div>}
        <Button variant="secondary" onClick={onClose}>{locked ? 'Đóng' : 'Hủy'}</Button>
        {!locked && <Button loading={save.isPending} disabled={!students.length} onClick={() => save.mutate()}><Check />Lưu điểm danh</Button>}
      </>}>
      <QueryState query={query} isEmpty={(d) => !d.students.length} empty={<Empty icon={<Users />} title="Lớp chưa có học viên xác nhận" />}>
        {(d) => (
          <div className="stack" style={{ ['--gap' as string]: '14px' }}>
            {d.isLocked && !readOnly && <Note>Điểm danh đang khóa (chưa tới giờ học hoặc đã quá thời hạn chỉnh sửa).</Note>}
            <div className="att-summary">
              <div className="att-summary-top">
                <div className="att-summary-copy">
                  <b>{pending ? `Đã điểm danh ${present + absent}/${students.length} học viên` : `Đã điểm danh đủ ${students.length} học viên`}</b>
                </div>
                <div className="att-counts">
                  <span className="att-count is-present"><i />Có mặt <b>{present}</b></span>
                  <span className="att-count is-absent"><i />Vắng <b>{absent}</b></span>
                  {pending > 0 && <span className="att-count"><i />Chưa điểm danh <b>{pending}</b></span>}
                </div>
              </div>
              <div className="att-progress" role="img" aria-label={`Có mặt ${present}, vắng ${absent}, chưa điểm danh ${pending} trên ${students.length}`}>
                <span className="is-present" style={{ width: pct(present) }} /><span className="is-absent" style={{ width: pct(absent) }} />
              </div>
            </div>
            <ul className="roster">
              {d.students.map((s, i) => {
                const v = value(s)
                return (
                  <li key={s.registrationId} className={v === 'ABSENT' ? 'is-absent' : v === 'PRESENT' ? 'is-present' : ''}>
                    <span className="roster-no">{i + 1}</span>
                    <Avatar name={s.member.displayName} size="sm" />
                    <div className="roster-name"><b>{s.member.displayName}</b><span>{s.member.memberCode}</span></div>
                    <div className="att-toggle" role="radiogroup" aria-label={`Điểm danh ${s.member.displayName}`}>
                      <button type="button" role="radio" aria-checked={v === 'PRESENT'} className="is-present" disabled={locked} onClick={() => setMarks((m) => ({ ...m, [s.registrationId]: 'PRESENT' }))}><Check />Có mặt</button>
                      <button type="button" role="radio" aria-checked={v === 'ABSENT'} className="is-absent" disabled={locked} onClick={() => setMarks((m) => ({ ...m, [s.registrationId]: 'ABSENT' }))}><X />Vắng</button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </QueryState>
    </Modal>
  )
}
