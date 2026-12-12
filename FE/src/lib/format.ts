const TZ = 'Asia/Ho_Chi_Minh'

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 })
const num = new Intl.NumberFormat('vi-VN')

export const toNumber = (value: unknown): number => {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value) || 0
  if (value && typeof value === 'object' && 'toString' in value) return Number(String(value)) || 0
  return 0
}

export const money = (value: unknown) => vnd.format(toNumber(value))
export const compactMoney = (value: unknown) => `${compact.format(toNumber(value))} ₫`
export const number = (value: unknown) => num.format(toNumber(value))

const asDate = (value: unknown) => (value ? new Date(value as string) : null)
const valid = (d: Date | null): d is Date => !!d && !Number.isNaN(d.getTime())

export const date = (value: unknown) => {
  const d = asDate(value)
  return valid(d) ? d.toLocaleDateString('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'
}
export const dateLong = (value: unknown) => {
  const d = asDate(value)
  return valid(d) ? d.toLocaleDateString('vi-VN', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }) : '—'
}
export const time = (value: unknown) => {
  const d = asDate(value)
  return valid(d) ? d.toLocaleTimeString('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '—'
}
export const dateTime = (value: unknown) => {
  const d = asDate(value)
  return valid(d) ? `${time(d)} · ${date(d)}` : '—'
}
export const dayMonth = (value: unknown) => {
  const d = asDate(value)
  if (!valid(d)) return { day: '—', month: '' }
  return {
    day: d.toLocaleDateString('vi-VN', { timeZone: TZ, day: '2-digit' }),
    month: d.toLocaleDateString('vi-VN', { timeZone: TZ, month: 'short' }),
  }
}

export const relative = (value: unknown) => {
  const d = asDate(value)
  if (!valid(d)) return '—'
  const diff = (d.getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 60) return rtf.format(Math.round(diff), 'second')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 30) {
    // chỉ giữ 'hôm qua' / 'ngày mai'; từ 2 ngày trở lên ghi 'n ngày trước/sau' (không dùng 'hôm kia', 'ngày kia')
    const days = Math.round(diff / 86400)
    return Math.abs(days) <= 1 ? rtf.format(days, 'day') : new Intl.RelativeTimeFormat('vi', { numeric: 'always' }).format(days, 'day')
  }
  return date(d)
}

export const initials = (name?: string | null) =>
  (name ?? '?').trim().split(/\s+/).slice(-2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?'

export const DAY_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
export const DAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

/** YYYY-MM-DD theo giờ trung tâm */
export const isoDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: TZ })
export const isoMonth = (d = new Date()) => isoDay(d).slice(0, 7)
export const addDays = (d: Date, n: number) => { const c = new Date(d); c.setDate(c.getDate() + n); return c }
export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
export const monthLabel = (month: string) => {
  const [y, m] = month.split('-')
  return `Tháng ${Number(m)}/${y}`
}

/** datetime-local value → ISO có offset +07:00 */
export const isoToLocal = (value: unknown) => {
  const d = asDate(value)
  if (!valid(d)) return ''
  const offset = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - offset).toISOString().slice(0, 16)
}
