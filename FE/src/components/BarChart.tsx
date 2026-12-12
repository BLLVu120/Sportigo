import { useEffect, useRef, useState } from 'react'
import { Table2, BarChart3 } from 'lucide-react'

type Datum = { label: string; value: number }

const niceMax = (max: number) => {
  if (max <= 0) return 1
  const raw = max / 4
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * pow >= raw) ?? 10
  return step * pow * 4
}

/**
 * Biểu đồ cột một chuỗi (theo skill dataviz): cột ≤24px, đầu bo 4px vuông ở baseline,
 * lưới hairline, tooltip khi hover/focus, nhãn giá trị ở cột nổi bật nhất, có chế độ xem bảng.
 */
export function BarChart({ data, format, title, height = 220, highlightLast = true, tableToggle = true, labelHeader = 'Kỳ' }: { data: Datum[]; format: (v: number) => string; title: string; height?: number; highlightLast?: boolean; tableToggle?: boolean; labelHeader?: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  // Vẽ theo đúng bề ngang thật để chữ trục không bị phóng to/thu nhỏ theo khung
  const plotRef = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(640)
  useEffect(() => {
    const el = plotRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [table])
  const max = niceMax(Math.max(...data.map((d) => d.value), 0))
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max)
  const padL = 64, padB = 28, padT = 20
  const plotW = W - padL - 8
  const plotH = height - padB - padT
  const band = plotW / Math.max(data.length, 1)
  const barW = Math.min(36, band * 0.5)
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0)
  const labelIndex = highlightLast ? data.length - 1 : peak

  return (
    <figure className="chart">
      <figcaption className="sr-only">{title}</figcaption>
      {tableToggle && <div className="chart-head">
        <div className="segmented chart-tabs" role="group" aria-label="Kiểu hiển thị">
          <button type="button" aria-pressed={!table} onClick={() => setTable(false)}><BarChart3 size={14} />Biểu đồ</button>
          <button type="button" aria-pressed={table} onClick={() => setTable(true)}><Table2 size={14} />Bảng</button>
        </div>
      </div>}
      {table ? (
        <div className="chart-table"><table className="table"><thead><tr><th scope="col">{labelHeader}</th><th scope="col">Giá trị</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.label}><td><b>{d.label}</b></td><td className="tabular">{format(d.value)}</td></tr>)}</tbody></table></div>
      ) : (
        <div className="chart-plot" ref={plotRef}>
          <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${title}: ${data.map((d) => `${d.label} ${format(d.value)}`).join(', ')}`}>
            {ticks.map((t) => {
              const y = padT + plotH - (t / max) * plotH
              return <g key={t}><line x1={padL} x2={W - 8} y1={y} y2={y} className="chart-grid" /><text x={padL - 10} y={y + 4} className="chart-tick" textAnchor="end">{format(t)}</text></g>
            })}
            {data.map((d, i) => {
              const h = (d.value / max) * plotH
              const x = padL + band * i + (band - barW) / 2
              const y = padT + plotH - h
              const r = Math.min(4, h)
              const path = h > 0 ? `M${x},${padT + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${padT + plotH} Z` : ''
              return (
                <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${d.label}: ${format(d.value)}`}>
                  <rect x={padL + band * i} y={padT} width={band} height={plotH} fill="transparent" />
                  {path && <path d={path} className={`chart-bar ${hover !== null && hover !== i ? 'is-dim' : ''}`} />}
                  {i === labelIndex && hover === null && d.value > 0 && <text x={x + barW / 2} y={y - 6} textAnchor="middle" className="chart-value">{format(d.value)}</text>}
                  <text x={x + barW / 2} y={height - 8} textAnchor="middle" className="chart-tick">{d.label}</text>
                </g>
              )
            })}
          </svg>
          {hover !== null && (
            <div className="chart-tip" style={{ left: `${((padL + band * hover + band / 2) / W) * 100}%`, top: `${((padT + plotH - (data[hover].value / max) * plotH) / height) * 100}%` }} role="status">
              <span className="xs muted">{data[hover].label}</span><b>{format(data[hover].value)}</b>
            </div>
          )}
        </div>
      )}
    </figure>
  )
}

/** Thanh ngang có nhãn (cho phân bố trạng thái): mỗi hàng một tên + giá trị, không phụ thuộc màu */
export function HBars({ data, format = String }: { data: Datum[]; format?: (v: number) => string }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <ul className="hbars">
      {data.map((d) => (
        <li key={d.label}>
          <span className="small">{d.label}</span>
          <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(d.value / max) * 100}%` }} /></span>
          <b className="small tabular">{format(d.value)}</b>
        </li>
      ))}
    </ul>
  )
}
