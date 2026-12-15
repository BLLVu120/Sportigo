import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { configure, fireEvent, render, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { afterEach, vi } from 'vitest'
import App from '@/App'
import { ToastProvider } from '@/components/Toast'
import { tokenStore } from '@/lib/api'
import { AuthProvider, type Role } from '@/lib/auth'

// Trang được lazy-load nên lần mở đầu tiên có thể mất vài giây khi đo coverage
configure({ asyncUtilTimeout: 15_000 })
vi.setConfig({ testTimeout: 40_000 })
// refreshSession() chỉ nhả khóa ở vòng lặp kế tiếp: chờ để bài sau không dùng lại kết quả của bài trước
afterEach(() => new Promise<void>((done) => { setTimeout(done, 5) }))

/* ------------------------------ API trình duyệt mà jsdom không có ------------------------------ */
export const downloads: string[] = []
/** Bật để giả lập người dùng chọn "giảm chuyển động" */
export const media = { reducedMotion: false }
window.matchMedia = ((query: string) => ({ matches: media.reducedMotion, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
window.ResizeObserver = class {
  constructor(private callback: ResizeObserverCallback) {}
  observe() { this.callback([{ contentRect: { width: 800 } } as ResizeObserverEntry], this as unknown as ResizeObserver) }
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver
export const scrollIntoView = vi.fn()
Element.prototype.scrollIntoView = scrollIntoView
Element.prototype.scrollTo = (() => {}) as typeof Element.prototype.scrollTo
URL.createObjectURL = () => 'blob:test'
URL.revokeObjectURL = () => {}
// download() tạo thẻ <a download> rồi gọi click(): ghi lại tên tệp thay vì điều hướng
HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) { downloads.push(this.download) }

/* ------------------------------ Máy chủ giả ------------------------------ */
export class Failure {
  constructor(readonly status: number, readonly message: string, readonly code?: string, readonly details?: unknown) {}
}
/** Phản hồi lỗi theo định dạng của BE */
export const fail = (status: number, message: string, code?: string, details?: unknown) => new Failure(status, message, code, details)
/** Phản hồi là tệp tải về */
export const file = (name?: string) => () => new Response('tệp', { status: 200, headers: name ? { 'Content-Disposition': `attachment; filename="${name}"` } : {} })

type Call = { method: string; path: string; query: Record<string, string>; body: unknown }
/** Khóa: "/duong-dan" cho GET, "POST /duong-dan" cho các phương thức khác. Giá trị: dữ liệu, fail(...) hoặc hàm. */
export type Routes = Record<string, unknown>

export const calls: Call[] = []
let routes: Routes = {}

export const on = (next: Routes) => { routes = { ...routes, ...next } }

async function respond(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(input))
  const method = init.method ?? 'GET'
  const path = url.pathname.replace(/^\/api/, '')
  const call: Call = { method, path, query: Object.fromEntries(url.searchParams), body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body }
  calls.push(call)
  const key = method === 'GET' ? path : `${method} ${path}`
  let value = key in routes ? routes[key] : method === 'GET' ? fail(404, `Chưa khai báo ${key}`) : {}
  if (typeof value === 'function') value = await (value as (c: Call) => unknown)(call)
  if (value instanceof Response) return value
  if (value instanceof Failure) return Response.json({ message: value.message, code: value.code, details: value.details }, { status: value.status })
  return Response.json(value ?? null)
}

/* ------------------------------ Người dùng mẫu ------------------------------ */
const USERS: Record<Role, Record<string, unknown>> = {
  MEMBER: { id: 10, email: 'an@example.com', phone: '0901234567', displayName: 'Nguyễn Văn An', role: 'MEMBER', member: { memberCode: 'MB000010', dateOfBirth: '1999-05-20', gender: 'MALE', emergencyContact: 'Mẹ – 0909', trainingGoal: 'Giảm 5kg', joinedAt: '2026-01-01' } },
  COACH: { id: 20, email: 'binh@example.com', phone: '0902222222', displayName: 'Trần Bình', role: 'COACH', coach: { staffCode: 'HLV01', bio: 'HLV bơi 10 năm' } },
  RECEPTIONIST: { id: 30, email: 'chi@example.com', phone: null, displayName: 'Lê Chi', role: 'RECEPTIONIST', receptionist: { staffCode: 'LT01' } },
  CENTER_MANAGER: { id: 40, email: 'dung@example.com', phone: null, displayName: 'Phạm Dung', role: 'CENTER_MANAGER' },
}

/** Thời điểm cố định: thứ Tư 15/07/2026, 10:00 giờ trung tâm */
export const NOW = '2026-07-15T10:00:00+07:00'
/** ISO của một thời điểm theo giờ trung tâm, vd at('2026-07-16', '18:00') */
export const at = (day: string, hm: string) => new Date(`${day}T${hm}:00+07:00`).toISOString()

const newClient = () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false, refetchOnWindowFocus: false } } })

function reset(next: Routes, role?: Role, user?: Record<string, unknown>) {
  calls.length = 0
  downloads.length = 0
  scrollIntoView.mockClear()
  tokenStore.set(null)
  routes = {
    'POST /auth/refresh': role ? { accessToken: 'token' } : fail(401, 'Chưa đăng nhập'),
    '/users/me': role ? { ...USERS[role], ...user } : fail(401, 'Chưa đăng nhập'),
    '/notifications': { items: [], unreadCount: 0, total: 0 },
    '/public/landing': null,
    ...next,
  }
  vi.stubGlobal('fetch', vi.fn(respond))
  vi.setSystemTime(new Date(NOW))
}

/** Mở cả ứng dụng ở một đường dẫn, với API giả và (tùy chọn) người dùng đã đăng nhập */
export function openApp(path: string, role: Role | null, next: Routes = {}, user?: Record<string, unknown>) {
  reset(next, role ?? undefined, user)
  window.history.replaceState(null, '', path)
  return render(
    <QueryClientProvider client={newClient()}>
      <BrowserRouter><ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider></BrowserRouter>
    </QueryClientProvider>,
  )
}

/** Render một thành phần riêng lẻ kèm đủ provider */
export function renderUi(ui: ReactNode, next: Routes = {}) {
  reset(next)
  window.history.replaceState(null, '', '/')
  return render(<QueryClientProvider client={newClient()}><BrowserRouter><ToastProvider>{ui}</ToastProvider></BrowserRouter></QueryClientProvider>)
}

/* ------------------------------ Thao tác như người dùng ------------------------------ */
type Name = string | RegExp
const norm = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim()
const is = (text: string, name: Name) => (typeof name === 'string' ? text === name : name.test(text))

/** Vùng đang thao tác: hộp thoại trên cùng nếu có, không thì nội dung chính */
export const area = (): Element => {
  const modals = document.querySelectorAll('.modal')
  return modals[modals.length - 1] ?? document.querySelector('#app-main, main') ?? document.body
}
export const dialog = () => document.querySelector('.modal')
export const text = (el: Element | null = document.body) => norm(el?.textContent)

/** Chờ tới khi màn hình có đủ các đoạn chữ */
export const see = (...parts: Name[]) => waitFor(() => {
  for (const part of parts) if (!(typeof part === 'string' ? text().includes(part) : part.test(text()))) throw new Error(`Không thấy "${part}" trong: ${text().slice(0, 4000)}`)
})
export const gone = (part: string) => waitFor(() => { if (text().includes(part)) throw new Error(`Vẫn còn "${part}"`) })
export const closed = () => waitFor(() => { if (dialog()) throw new Error(`Hộp thoại chưa đóng: ${text(dialog())}`) })

const CLICKABLE = 'button, a, [role="switch"], [role="menuitem"]'
const named = (name: Name, scope: Element) => [...scope.querySelectorAll<HTMLButtonElement>(CLICKABLE)].filter((el) => is(norm(el.getAttribute('aria-label') ?? el.textContent), name))

/** Chờ nút/liên kết xuất hiện (có thể đang bị khóa) */
export const button = (name: Name, scope?: Element) => waitFor(() => {
  const hit = named(name, scope ?? area())[0]
  if (!hit) throw new Error(`Không có nút "${name}" trong: ${text(scope ?? area()).slice(0, 3000)}`)
  return hit
})
export const click = async (name: Name, scope?: Element) => {
  const el = await waitFor(() => {
    const hit = named(name, scope ?? area()).find((b) => !b.disabled)
    if (!hit) throw new Error(`Không có nút bấm được "${name}" trong: ${text(scope ?? area()).slice(0, 3000)}`)
    return hit
  })
  fireEvent.click(el)
  return el
}

/** Dòng / thẻ nhỏ nhất chứa đoạn chữ */
export const row = (part: string) => waitFor(() => {
  const hits = [...area().querySelectorAll('tbody tr, li, article')].filter((el) => norm(el.textContent).includes(part)).sort((a, b) => a.textContent!.length - b.textContent!.length)
  if (!hits[0]) throw new Error(`Không có dòng chứa "${part}" trong: ${text(area()).slice(0, 3000)}`)
  return hits[0]
})

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
const label = (s?: string | null) => norm(s).replace(/\*$/, '')
/** Ô nhập theo nhãn, aria-label hoặc placeholder */
export const field = (name: Name, scope?: Element) => waitFor(() => {
  const root = scope ?? area()
  for (const el of root.querySelectorAll('label')) {
    const caption = el.querySelector('span') ?? el
    if (!is(label(caption.textContent), name) && !is(label(el.textContent), name)) continue
    const target = el.htmlFor ? document.getElementById(el.htmlFor) : el.querySelector('input, select, textarea')
    if (target) return target as Control
  }
  for (const el of root.querySelectorAll<HTMLInputElement>('input, select, textarea')) if (is(norm(el.getAttribute('aria-label')), name) || is(norm(el.placeholder), name)) return el as Control
  throw new Error(`Không có ô "${name}" trong: ${text(root).slice(0, 3000)}`)
})
export const fill = async (name: Name, value: string | number, scope?: Element) => {
  const el = await waitFor(async () => {
    const target = await field(name, scope)
    if (target.disabled) throw new Error(`Ô "${name}" đang khóa`)
    if (target instanceof HTMLSelectElement && ![...target.options].some((o) => o.value === String(value) && !o.disabled)) throw new Error(`"${name}" không có lựa chọn ${value}`)
    return target
  })
  fireEvent.change(el, { target: { value: String(value) } })
  return el
}
/** Các lựa chọn đang có của một select */
export const options = async (name: Name) => [...((await field(name)) as HTMLSelectElement).options].map((o) => norm(o.textContent))

/* ------------------------------ Kiểm tra lời gọi API ------------------------------ */
const callsTo = (key: string) => {
  const [method, path] = key.includes(' ') ? key.split(' ') : ['GET', key]
  return calls.filter((c) => c.method === method && c.path === path)
}
/** Chờ lời gọi mới nhất tới key và trả về nội dung đã gửi */
export const sent = async (key: string) => {
  const hit = await waitFor(() => { const c = callsTo(key).at(-1); if (!c) throw new Error(`Chưa gọi ${key}. Đã gọi: ${calls.map((x) => `${x.method} ${x.path}`).join(', ')}`); return c })
  return hit.body
}
export const times = (key: string) => callsTo(key).length
/** Chờ một GET có query khớp (các khóa ngoài danh sách được bỏ qua; undefined = không gửi) */
export const asked = (key: string, query: Record<string, string | undefined>) => waitFor(() => {
  const last = callsTo(key).at(-1)
  if (!last || Object.entries(query).some(([k, v]) => last.query[k] !== v)) throw new Error(`${key}: cần ${JSON.stringify(query)}, đang là ${JSON.stringify(last?.query)}`)
  return last.query
})
export const pathname = () => window.location.pathname
export const atPath = (path: string) => waitFor(() => { const now = window.location.pathname + window.location.search; if (now !== path) throw new Error(`Đang ở ${now}, cần ${path}`) })
