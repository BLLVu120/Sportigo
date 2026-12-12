import { useState, type ReactNode } from 'react'
import { CalendarDays, Dumbbell, UserRound } from 'lucide-react'
import { Button, Chip, Empty, Progress, StatusChip, Tabs } from '@/components/ui'
import { sportImage } from '@/lib/images'
import { LEVEL } from '@/lib/labels'

type StepFields = { title: string; content: string; sets?: number | null; repetitions?: number | null; durationMinutes?: number | null; intensity?: string | null }
// Cường độ là chữ tự do; mã thường gặp được dịch sang tiếng Việt
const INTENSITY: Record<string, string> = { LOW: 'Cường độ nhẹ', MEDIUM: 'Cường độ vừa', HIGH: 'Cường độ cao' }
/** Một nội dung giáo án: tiêu đề kèm nhãn hiệp/lần/phút/cường độ, mô tả bên dưới (dùng chung Hội viên và HLV) */
export function PlanStepInfo({ it, extra }: { it: StepFields; extra?: ReactNode }) {
  const tags = [it.sets && `${it.sets} hiệp`, it.repetitions && `${it.repetitions} lần`, it.durationMinutes && `${it.durationMinutes} phút`, it.intensity && (INTENSITY[it.intensity.toUpperCase()] ?? it.intensity)].filter(Boolean) as string[]
  return (
    <span className="occ-info">
      <span className="step-title"><b>{it.title}</b>{tags.map((t) => <Chip key={t} tone="gray">{t}</Chip>)}{extra}</span>
      <span className="muted xs">{it.content}</span>
    </span>
  )
}

/** Giáo án đã giao cho một khóa 1–1 (dữ liệu từ /private-enrollments/:id/plans) */
export type PlanAssignment = {
  id: number; status?: string
  workoutPlan?: { id?: number; name: string; level?: string; durationWeeks?: number; sport?: { name: string } | null; items?: PlanStep[] }
  completedItemIds?: number[]
  assignedBy?: { displayName?: string } | null
  progress?: { totalItems: number; completedItems: number; percentage: number }
}

/** Thẻ giáo án có ảnh môn — cùng kiểu thẻ ở trang Tiến độ tập luyện (dùng chung hội viên + HLV) */
type PlanStep = StepFields & { id: number; weekNumber: number; sessionNumber: number }

/** Danh sách nội dung giáo án theo tuần/buổi (dùng chung thẻ hội viên và dialog giao giáo án).
 *  doneIds: có thì hiện Đã xong / Chưa tập cho từng mục. */
export function PlanStepList({ items, doneIds }: { items: PlanStep[]; doneIds?: number[] }) {
  const done = new Set(doneIds ?? [])
  return (
    <ol className="occ-list plan-steps">
      {items.map((it) => (
        <li key={it.id} className={done.has(it.id) ? 'is-done' : ''}>
          <span className="occ-date"><small>Tuần {it.weekNumber}</small><b>B{it.sessionNumber}</b></span>
          {/* note: nhãn Đã xong/Chưa tập nằm cạnh các nhãn phút/cường độ */}
          <PlanStepInfo it={it} extra={doneIds && (done.has(it.id) ? <Chip tone="lime" dot>Đã xong</Chip> : <Chip tone="gray">Chưa tập</Chip>)} />
        </li>
      ))}
    </ol>
  )
}

/** Nội dung giáo án chia tab theo tuần (cùng cách HLV xem ở trang chi tiết giáo án) */
function PlanWeeks({ items, doneIds, durationWeeks, week, onWeek }: { items: PlanStep[]; doneIds?: number[]; durationWeeks?: number; week: string | null; onWeek: (w: string) => void }) {
  const weeks = Array.from(new Set([...Array.from({ length: Math.max(1, durationWeeks ?? 0) }, (_, i) => i + 1), ...items.map((it) => it.weekNumber)])).sort((a, b) => a - b)
  const done = new Set(doneIds ?? [])
  // note: mặc định mở tuần đầu còn mục chưa tập, hết thì tuần đầu có nội dung
  const active = week ?? String(items.find((it) => !done.has(it.id))?.weekNumber ?? items[0]?.weekNumber ?? weeks[0])
  const list = [...items].filter((it) => String(it.weekNumber) === active).sort((a, b) => a.sessionNumber - b.sessionNumber)
  return (
    <div className="plan-weeks">
      <div className="plan-weeks-tabs">
        <Tabs value={active} onChange={onWeek} items={weeks.map((w) => ({ value: String(w), label: `Tuần ${w}`, count: items.filter((it) => it.weekNumber === w).length }))} />
      </div>
      {list.length ? <PlanStepList items={list} doneIds={doneIds} /> : <Empty icon={<Dumbbell />} title={`Tuần ${active} chưa có nội dung`}>HLV chưa soạn bài tập cho tuần này.</Empty>}
    </div>
  )
}

/** steps: có thì nút "Xem nội dung" mở danh sách nội dung ngay trong thẻ (như trang Tiến độ tập luyện) */
export function PlanAssignCard({ a, course, action, steps }: { a: PlanAssignment; course?: string; action?: ReactNode; steps?: { items: PlanStep[]; doneIds: number[] } }) {
  const [open, setOpen] = useState(false)
  const [week, setWeek] = useState<string | null>(null)
  const p = a.workoutPlan
  const sport = p?.sport?.name
  const pr = a.progress
  return (
    <article className="reg-card card enroll-card plan-assign fit-card">
      <div className="reg-media">
        <img src={sportImage(sport, p?.id ?? a.id)} alt="" loading="lazy" />
        {sport && <Chip tone="ink">{sport}</Chip>}
      </div>
      <div className="reg-body">
        <header className="reg-head">
          <h3>{p?.name ?? 'Giáo án'}</h3>
          <span className="row" style={{ ['--gap' as string]: '6px', flexWrap: 'nowrap' }}>
            {p?.level && <Chip tone="gray">{LEVEL[p.level] ?? p.level}</Chip>}
            {a.status && <StatusChip status={a.status} />}
          </span>
        </header>
        <ul className="reg-meta">
          {a.assignedBy?.displayName && <li><UserRound />HLV {a.assignedBy.displayName}</li>}
          {p?.durationWeeks ? <li><CalendarDays />{p.durationWeeks} tuần</li> : null}
          {course && <li><Dumbbell />{course}</li>}
        </ul>
        <footer className="reg-foot">
          <div className="enroll-progress">
            <span className="xs muted">{pr ? <>Hoàn thành <b>{pr.completedItems}/{pr.totalItems}</b> nội dung · {pr.percentage}%</> : <span className="text-none">Chưa có tiến độ</span>}</span>
            <Progress value={pr?.percentage ?? 0} tone="lime" label="Tiến độ giáo án" />
          </div>
          {steps ? <Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Thu gọn' : 'Xem nội dung'}</Button> : action}
        </footer>
      </div>
      {steps && open && (
        <PlanWeeks items={steps.items} doneIds={steps.doneIds} durationWeeks={p?.durationWeeks} week={week} onWeek={setWeek} />
      )}
    </article>
  )
}
