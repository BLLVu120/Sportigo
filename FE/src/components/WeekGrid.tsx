import { useEffect, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './ui'
import { DAY_SHORT, addDays, addMonths, date, isoDay, monthLabel, time } from '@/lib/format'

/** Thứ Hai đầu tuần chứa ngày d (00:00 giờ máy) */
export const weekStart = (d: Date) => { const c = new Date(d); c.setHours(0, 0, 0, 0); c.setDate(c.getDate() - ((c.getDay() + 6) % 7)); return c }
export const weekDays = (start: Date) => Array.from({ length: 7 }, (_, i) => addDays(start, i))

export type WeekState = 'is-upcoming' | 'is-todo' | 'is-active' | 'is-done' | 'is-missed' | 'is-cancelled'
/** Trạng thái chấm công ca làm → màu trên lưới (dùng chung lễ tân + quản lý) */
export const SHIFT_WEEK_STATE: Record<string, WeekState> = { UPCOMING: 'is-upcoming', WORKING: 'is-active', COMPLETED: 'is-done', NOT_CLOCKED_IN: 'is-todo', MISSING_CLOCK_OUT: 'is-todo', ABSENT: 'is-missed', CANCELLED: 'is-cancelled' }

/** Thẻ điều hướng tuần: khoảng ngày bên trái, nút lùi / tuần này / tiến bên phải */
/** Số tuần ISO (tuần bắt đầu thứ Hai) */
function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7))
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
}

/** note: thêm vào dòng phụ dưới khoảng ngày, ví dụ số buổi/ca trong tuần */
export function WeekToolbar({ start, onChange, note }: { start: Date; onChange: (d: Date) => void; note?: ReactNode }) {
  const thisWeek = isoDay(start) === isoDay(weekStart(new Date()))
  return (
    <div className="card tg-toolbar">
      <div className="tg-range">
        <b>{date(start)} – {date(addDays(start, 6))}</b>
        <span className="muted small">Tuần {isoWeek(addDays(start, 3))}{note ? <> · {note}</> : null}</span>
      </div>
      <div className="tg-nav">
        <Button variant="secondary" icon onClick={() => onChange(addDays(start, -7))} aria-label="Tuần trước"><ChevronLeft /></Button>
        <Button variant="secondary" onClick={() => onChange(weekStart(new Date()))} disabled={thisWeek}>Tuần này</Button>
        <Button variant="secondary" icon onClick={() => onChange(addDays(start, 7))} aria-label="Tuần sau"><ChevronRight /></Button>
      </div>
    </div>
  )
}

/** Thẻ điều hướng tháng, cùng kiểu WeekToolbar. month: 'YYYY-MM'; home: tháng của nút giữa */
export function MonthToolbar({ month, onChange, home, homeLabel = 'Tháng này', note }: { month: string; onChange: (m: string) => void; home: string; homeLabel?: string; note?: ReactNode }) {
  return (
    <div className="card tg-toolbar">
      <div className="tg-range">
        <b>{monthLabel(month)}</b>
        {note ? <span className="muted small">{note}</span> : null}
      </div>
      <div className="tg-nav">
        <Button variant="secondary" icon onClick={() => onChange(addMonths(month, -1))} aria-label="Tháng trước"><ChevronLeft /></Button>
        <Button variant="secondary" onClick={() => onChange(home)} disabled={month === home}>{homeLabel}</Button>
        <Button variant="secondary" icon onClick={() => onChange(addMonths(month, 1))} aria-label="Tháng sau"><ChevronRight /></Button>
      </div>
    </div>
  )
}

/** Một mục trên lưới; lưới tự dựng thẻ theo cùng một kiểu cho mọi trang */
export type WeekItem = { id: number | string; startsAt: string; endsAt: string; state: WeekState; title: string; meta?: ReactNode; status: ReactNode; tag?: string; onClick?: () => void; actions?: ReactNode }

const HOUR_PX = 64
const evH = (st: number, en: number) => Math.max((en - st) * HOUR_PX - 4, 40)
const hourOf = (iso: string) => { const [h, m] = time(iso).split(':').map(Number); return h + m / 60 }

/** Lưới tuần: cột trái là giờ, mỗi cột là một ngày; mục đặt đúng vị trí theo giờ bắt đầu/kết thúc */
export function WeekGrid({ days, items }: { days: Date[]; items: WeekItem[] }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t) }, [])
  const week = new Set(days.map((d) => isoDay(d)))
  const shown = items.filter((s) => week.has(isoDay(new Date(s.startsAt))))
  // note: chỉ hiện khung giờ quanh các mục trong tuần (±1 giờ, tối thiểu 8 giờ); tuần trống hiện 7:00–21:00
  const starts = shown.map((s) => Math.floor(hourOf(s.startsAt))), ends = shown.map((s) => Math.ceil(hourOf(s.endsAt) || 24))
  let from = shown.length ? Math.max(0, Math.min(...starts) - 1) : 7
  let to = shown.length ? Math.min(24, Math.max(...ends) + 1) : 21
  if (to - from < 8) { const pad = 8 - (to - from); from = Math.max(0, from - Math.ceil(pad / 2)); to = Math.min(24, from + 8) }
  const hours = Array.from({ length: to - from }, (_, i) => from + i)
  const today = isoDay(now)
  const nowH = hourOf(now.toISOString())
  return (
    <div className="card tg-card">
      <div className="tg" style={{ ['--tg-rows' as string]: hours.length, ['--tg-hour' as string]: `${HOUR_PX}px` }}>
        <div className="tg-corner" />
        {days.map((d) => (
          <div key={d.toISOString()} className={`tg-day-head ${isoDay(d) === today ? 'is-today' : ''}`}>
            <span>{DAY_SHORT[d.getDay()]}</span><b>{d.getDate()}</b>
          </div>
        ))}
        <div className="tg-hours">{hours.map((h) => <span key={h} style={{ top: (h - from) * HOUR_PX }}>{String(h).padStart(2, '0')}:00</span>)}</div>
        {days.map((d) => {
          const day = isoDay(d)
          const list = shown.filter((s) => isoDay(new Date(s.startsAt)) === day).sort((x, y) => x.startsAt.localeCompare(y.startsAt))
          // note: các mục trùng giờ chia đều bề ngang cột
          const lanes: number[] = []
          const lane = list.map((s) => { const st = hourOf(s.startsAt); let i = lanes.findIndex((end) => end <= st); if (i < 0) { i = lanes.length; lanes.push(0) } lanes[i] = hourOf(s.endsAt) || 24; return i })
          const w = 100 / Math.max(lanes.length, 1)
          return (
            <div key={day} className={`tg-col ${day === today ? 'is-today' : ''}`}>
              {day === today && nowH >= from && nowH <= to && <div className="tg-now" style={{ top: (nowH - from) * HOUR_PX }} aria-hidden="true" />}
              {list.map((s, i) => {
                const st = hourOf(s.startsAt), en = hourOf(s.endsAt) || 24
                return (
                  <div key={s.id} className={`tg-event ${s.state}${evH(st, en) < 56 ? ' is-tiny' : evH(st, en) < 88 ? ' is-compact' : ''}`} style={{ top: (st - from) * HOUR_PX + 2, height: evH(st, en), left: `calc(${lane[i] * w}% + 4px)`, width: `calc(${w}% - 8px)` }}>
                    <button type="button" className="tg-event-main" onClick={s.onClick} disabled={!s.onClick} title={`${s.title} · ${time(s.startsAt)}–${time(s.endsAt)}`}>
                      <span className="tg-ev-status"><i aria-hidden="true" />{s.status}</span>
                      <span className="tg-ev-time">{time(s.startsAt)} – {time(s.endsAt)}</span>
                      <b className="tg-ev-title">{s.title}</b>
                      {s.meta && <span className="tg-ev-meta">{s.meta}</span>}
                      {s.tag && <em className="tg-ev-tag">{s.tag}</em>}
                    </button>
                    {s.actions && <span className="tg-ev-actions">{s.actions}</span>}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
