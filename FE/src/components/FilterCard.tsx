import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, ListFilter, RotateCcw } from 'lucide-react'

/** Thẻ lọc dùng chung cho các trang danh sách: tiêu đề + mô tả bên trái, các ô lọc (select.filter-card-select) bên phải.
 *  menu: gộp các ô lọc vào nút "Lọc", bấm vào xổ xuống (dùng khi có từ 2 ô lọc trở lên). */
export function FilterCard({ title, description, children, style, menu }: {
  title: string; description?: ReactNode; children: ReactNode; style?: CSSProperties
  menu?: { active: number; onReset?: () => void }
}) {
  const id = useId()
  return (
    <section className="card filter-card" aria-labelledby={id} style={style}>
      <div className="filter-card-copy">
        <h2 id={id} className="card-title">{title}</h2>
        {description && <p className="muted small">{description}</p>}
      </div>
      {menu ? <FilterMenu active={menu.active} onReset={menu.onReset}>{children}</FilterMenu> : <div className="filter-card-actions">{children}</div>}
    </section>
  )
}

/** Một ô lọc có nhãn trong menu Lọc */
export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="filter-field"><span>{label}</span>{children}</label>
}

export function FilterMenu({ active, onReset, children }: { active: number; onReset?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const panelId = useId()
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div className="filter-menu" ref={ref}>
      <button type="button" className={`btn btn-secondary filter-menu-btn${active ? ' is-active' : ''}`} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        <ListFilter />Lọc{active > 0 && <b className="filter-menu-count">{active}</b>}<ChevronDown className="filter-menu-caret" />
      </button>
      {open && (
        <div id={panelId} className="filter-menu-panel" role="group" aria-label="Bộ lọc">
          {children}
          {onReset && <div className="filter-menu-foot"><button type="button" className="btn btn-secondary btn-sm" disabled={!active} onClick={onReset}><RotateCcw />Đặt lại</button><button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>Xong</button></div>}
        </div>
      )}
    </div>
  )
}
