import { createContext, forwardRef, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, ChevronLeft, ChevronRight, Eye, EyeOff, Inbox, Info, RefreshCw, Search, X } from 'lucide-react'
import { initials } from '@/lib/format'
import { statusLabel, statusTone, type Tone } from '@/lib/labels'
import { errorMessage } from '@/lib/api'

/* ---------------- Button ---------------- */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-soft' | 'energy' | 'lime' | 'light' | 'outline-light' | 'violet-soft' | 'primary-soft'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  block?: boolean
  icon?: boolean
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'primary', size = 'md', loading, block, icon, className = '', children, disabled, type = 'button', ...rest }, ref) {
  const cls = ['btn', `btn-${variant}`, size !== 'md' && `btn-${size}`, block && 'btn-block', icon && 'btn-icon', className].filter(Boolean).join(' ')
  return (
    <button ref={ref} type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  )
})

/* ---------------- Field ---------------- */
type FieldProps = { label?: ReactNode; hint?: ReactNode; error?: string; required?: boolean; children: (id: string, describedBy?: string) => ReactNode; className?: string; aside?: ReactNode }
function Field({ label, hint, error, required, children, className = '', aside }: FieldProps) {
  const id = useId()
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined
  return (
    <div className={`field ${className}`}>
      {label && <label className="field-label" htmlFor={id}><span>{label}{required && <span className="req" aria-hidden="true">*</span>}</span>{aside}</label>}
      {children(id, describedBy)}
      {error ? <span className="field-error" id={`${id}-err`} role="alert">{error}</span> : hint ? <span className="field-hint" id={`${id}-hint`}>{hint}</span> : null}
    </div>
  )
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode; error?: string; icon?: ReactNode; wrapClass?: string; aside?: ReactNode }
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, hint, error, icon, required, wrapClass, className = '', aside, ...rest }, ref) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapClass} aside={aside}>
      {(id, describedBy) => {
        const input = <input ref={ref} id={id} className={`input ${className}`} aria-invalid={error ? true : undefined} aria-describedby={describedBy} required={required} {...rest} />
        return icon ? <div className="input-wrap">{icon}{input}</div> : input
      }}
    </Field>
  )
})

export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, 'type'>>(function PasswordInput({ label, hint, error, icon, required, wrapClass, aside, ...rest }, ref) {
  const [show, setShow] = useState(false)
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapClass} aside={aside}>
      {(id, describedBy) => (
        <div className="input-wrap">
          {icon}
          <input ref={ref} id={id} type={show ? 'text' : 'password'} className="input" style={{ paddingRight: 44, paddingLeft: icon ? 40 : undefined }} aria-invalid={error ? true : undefined} aria-describedby={describedBy} required={required} {...rest} />
          <button type="button" className="input-action" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>{show ? <Eye /> : <EyeOff />}</button>
        </div>
      )}
    </Field>
  )
})

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label?: ReactNode; hint?: ReactNode; error?: string; options: { value: string | number; label: string; disabled?: boolean }[]; placeholder?: string; wrapClass?: string }
export function Select({ label, hint, error, options, placeholder, required, wrapClass, className = '', ...rest }: SelectProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapClass}>
      {(id, describedBy) => (
        <select id={id} className={`select ${className}`} aria-invalid={error ? true : undefined} aria-describedby={describedBy} required={required} {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
        </select>
      )}
    </Field>
  )
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: ReactNode; hint?: ReactNode; error?: string; wrapClass?: string }
export function Textarea({ label, hint, error, required, wrapClass, ...rest }: TextareaProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapClass}>
      {(id, describedBy) => <textarea id={id} className="textarea" aria-invalid={error ? true : undefined} aria-describedby={describedBy} required={required} {...rest} />}
    </Field>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Tìm kiếm…', label = 'Tìm kiếm' }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string }) {
  return (
    <div className="input-wrap search-input">
      <Search />
      <input className="input" type="search" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.preventDefault(); onChange('') } }} placeholder={placeholder} aria-label={label} />
      {/* note: nút xóa tự vẽ thay cho dấu × mặc định của trình duyệt (bị ẩn trong CSS) */}
      {value && <button type="button" className="search-clear" onClick={(e) => { onChange(''); (e.currentTarget.previousElementSibling as HTMLInputElement | null)?.focus() }} aria-label="Xóa nội dung tìm kiếm" title="Xóa (Esc)"><X /></button>}
    </div>
  )
}

/* ---------------- Chips ---------------- */
export function Chip({ tone = 'gray', children, size, className = '' }: { tone?: Tone; children: ReactNode; dot?: boolean; size?: 'lg'; className?: string }) {
  return <span className={`chip chip-${tone} ${size ? 'chip-lg' : ''} ${className}`}>{children}</span>
}
export const StatusChip = ({ status, label }: { status?: string | null; label?: string }) => <Chip tone={statusTone(status)} dot>{label ?? statusLabel(status)}</Chip>

/* ---------------- Card ---------------- */
export function Card({ title, action, children, className = '', pad = true, subtitle }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean; subtitle?: ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="card-header">
          <div>{title && <h2 className="card-title">{title}</h2>}{subtitle && <p className="muted small" style={{ marginTop: 2 }}>{subtitle}</p>}</div>
          {action}
        </div>
      )}
      {pad ? <div className="card-body">{children}</div> : children}
    </section>
  )
}

export function Stat({ icon, label, value, meta, tone }: { icon?: ReactNode; label: ReactNode; value: ReactNode; meta?: ReactNode; tone?: 'lime' | 'orange' | 'sky' }) {
  return (
    <div className="stat" data-tone={tone}>
      {icon && <span className="stat-icon" aria-hidden="true">{icon}</span>}
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {meta && <span className="stat-meta">{meta}</span>}
    </div>
  )
}

/** AppShell cung cấp icon của trang hiện tại — PageHeader in chìm làm nền thẻ. */
export const ShellPageContext = createContext<{ icon?: ReactNode } | undefined>(undefined)

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  const shell = useContext(ShellPageContext)
  return (
    <header className={`page-head ${shell ? 'page-head-card' : ''}`}>
      {shell?.icon && <span className="page-head-mark" aria-hidden="true">{shell.icon}</span>}
      <div>
        {eyebrow && <span className="eyebrow" style={{ marginBottom: 8 }}>{eyebrow}</span>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  )
}

/* ---------------- States ---------------- */
export function Empty({ icon = <Inbox />, title = 'Chưa có dữ liệu', children, action }: { icon?: ReactNode; title?: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon" aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
      {children && <p className="small">{children}</p>}
      {action}
    </div>
  )
}
/** Ghi chú nhỏ bọc thẻ (dùng trong hộp thoại, khung đặt chỗ…) */
export function Note({ icon = <Info />, children }: { icon?: ReactNode; children: ReactNode }) {
  return <p className="booking-note"><span className="booking-note-icon" aria-hidden="true">{icon}</span><span>{children}</span></p>
}
export const Loading = ({ label = 'Đang tải…' }: { label?: string }) => (
  <div className="center-load" role="status"><span className="spinner spinner-lg" aria-hidden="true" /><span className="sr-only">{label}</span></div>
)
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="empty" role="alert">
      <span className="empty-icon" style={{ background: 'var(--danger-50)', color: 'var(--danger)' }}><AlertCircle /></span>
      <h3>Không tải được dữ liệu</h3>
      <p className="small">{errorMessage(error)}</p>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}><RefreshCw />Thử lại</Button>}
    </div>
  )
}

/** Hiển thị loading / lỗi / rỗng thống nhất cho mọi truy vấn */
export function QueryState<T>({ query, children, empty, isEmpty }: { query: { data?: T; isLoading: boolean; error: unknown; refetch: () => unknown }; children: (data: T) => ReactNode; empty?: ReactNode; isEmpty?: (data: T) => boolean }) {
  if (query.isLoading) return <Loading />
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  if (query.data === undefined) return null
  if (isEmpty?.(query.data)) return <>{empty ?? <Empty />}</>
  return <>{children(query.data)}</>
}

export function Alert({ tone = 'info', children, icon = <AlertCircle />, className = '' }: { tone?: 'info' | 'error' | 'success' | 'warn'; children: ReactNode; icon?: ReactNode; className?: string }) {
  return <div className={`alert alert-${tone} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>{icon}<div>{children}</div></div>
}

/* ---------------- Avatar ---------------- */
export function Avatar({ name, src, size }: { name?: string | null; src?: string | null; size?: 'sm' | 'lg' }) {
  const [failed, setFailed] = useState(false)
  return <span className={`avatar ${size ? `avatar-${size}` : ''}`} aria-hidden="true">{src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> : initials(name)}</span>
}

/* ---------------- Tabs ---------------- */
export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button key={item.value} type="button" role="tab" className="tab" aria-selected={value === item.value} onClick={() => onChange(item.value)}>
          {item.label}{item.count !== undefined && <span className="count">{item.count}</span>}
        </button>
      ))}
    </div>
  )
}
export function Segmented<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[]; label?: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {items.map((item) => <button key={item.value} type="button" aria-pressed={value === item.value} onClick={() => onChange(item.value)}>{item.label}</button>)}
    </div>
  )
}

/* ---------------- Modal ---------------- */
export function Modal({ open, onClose, title, children, footer, size, description }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'lg' | 'xl'; description?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  // Giữ onClose mới nhất trong ref: effect chỉ chạy khi mở/đóng, không chạy lại mỗi lần render
  // (nếu không, mỗi lần gõ phím trong form, focus sẽ bị kéo về ô đầu tiên).
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not([data-close])')
    ;(first ?? ref.current)?.focus()
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; previous?.focus?.() }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} className={`modal ${size ? `modal-${size}` : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="modal-head">
          <div>
            <h2 className="modal-title" id={titleId}>{title}</h2>
            {description && <p className="muted small" style={{ marginTop: 4 }}>{description}</p>}
          </div>
          <Button variant="ghost" icon size="sm" onClick={onClose} aria-label="Đóng" data-close><X /></Button>
        </div>
        {children ? <div className="modal-body">{children}</div> : null}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** Hộp xác nhận, tùy chọn bắt nhập lý do */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, message, confirmLabel = 'Xác nhận', tone = 'primary', loading, reason }: {
  open: boolean; onClose: () => void; onConfirm: (reason: string) => void; title: string; description?: ReactNode; message?: ReactNode; confirmLabel?: string; tone?: 'primary' | 'danger'; loading?: boolean
  reason?: { label: string; min?: number; placeholder?: string; optional?: boolean }
}) {
  const [text, setText] = useState('')
  const [touched, setTouched] = useState(false)
  useEffect(() => { if (open) { setText(''); setTouched(false) } }, [open])
  const min = reason?.min ?? 3
  const invalid = !!reason && !reason.optional && text.trim().length < min
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} footer={<>
      <Button variant="secondary" onClick={onClose}>Hủy</Button>
      <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} onClick={() => { setTouched(true); if (!invalid) onConfirm(text.trim()) }}>{confirmLabel}</Button>
    </>}>
      {(message || reason) && <div className="stack">
        {message && !reason && <p className="muted">{message}</p>}
        {reason && <Textarea label={reason.label} required={!reason.optional} value={text} placeholder={reason.placeholder} onChange={(e) => setText(e.target.value)} error={touched && invalid ? `Cần ít nhất ${min} ký tự` : undefined} />}
        {/* note: có ô lý do thì dòng lưu ý đặt dưới ô nhập */}
        {message && reason && <Note>{message}</Note>}
      </div>}
    </Modal>
  )
}

/* ---------------- Pagination ---------------- */
/** Số trang hiển thị: đầu, cuối, quanh trang hiện tại; 0 = dấu … */
function pageList(page: number, pages: number) {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))
  const out: number[] = []
  for (const n of [...keep].sort((a, b) => a - b)) { if (out.length && n - out[out.length - 1] > 1) out.push(0); out.push(n) }
  return out
}

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total?: number; onChange: (p: number) => void }) {
  if (!total || total <= pageSize) return null
  const pages = Math.ceil(total / pageSize)
  return (
    <nav className="pagination" aria-label="Phân trang">
      <span>Hiển thị {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} / {total}</span>
      <div className="row" style={{ ['--gap' as string]: '6px' }}>
        <Button variant="secondary" size="sm" icon disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước"><ChevronLeft /></Button>
        {pageList(page, pages).map((n, i) => n === 0 ? <span key={`gap${i}`} className="page-gap" aria-hidden="true">…</span> : <button key={n} type="button" className={`page-btn${n === page ? ' is-current' : ''}`} aria-current={n === page ? 'page' : undefined} aria-label={`Trang ${n}`} onClick={() => onChange(n)}>{n}</button>)}
        <Button variant="secondary" size="sm" icon disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Trang sau"><ChevronRight /></Button>
      </div>
    </nav>
  )
}

/* ---------------- DataTable ---------------- */
type Column<T> = { key: string; header: ReactNode; render: (row: T) => ReactNode; className?: string; width?: number | string }
export function DataTable<T>({ rows, columns, rowKey, onRowClick, empty, caption }: { rows: T[]; columns: Column<T>[]; rowKey: (row: T, index: number) => string | number; onRowClick?: (row: T) => void; empty?: ReactNode; caption?: string }) {
  if (!rows.length) return <>{empty ?? <Empty />}</>
  return (
    <div className="table-wrap">
      <table className="table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead><tr>{columns.map((c) => <th key={c.key} className={c.className} style={{ width: c.width }} scope="col">{c.header}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey(row, i)} className={onRowClick ? 'clickable' : undefined} onClick={onRowClick ? () => onRowClick(row) : undefined}
              tabIndex={onRowClick ? 0 : undefined} onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(row) } : undefined}>
              {columns.map((c) => <td key={c.key} className={c.className}>{c.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Kv({ items }: { items: [ReactNode, ReactNode][] }) {
  return <dl className="kv">{items.map(([k, v], i) => <div key={i} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v ?? '—'}</dd></div>)}</dl>
}

export function Progress({ value, max = 100, tone, label }: { value: number; max?: number; tone?: 'lime' | 'orange'; label?: string }) {
  const pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0))
  return <div className="progress" data-tone={tone} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}><span style={{ width: `${pct}%` }} /></div>
}
