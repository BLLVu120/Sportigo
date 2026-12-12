// HTTP client cho Sportigo API.
// - Access token giữ trong bộ nhớ; refresh token là cookie httpOnly (path /api/auth) do BE đặt.
// - Tự gọi /auth/refresh một lần khi gặp 401 rồi thử lại request.
// - Bóc lớp vỏ { success, data } của các module cũ để mọi nơi nhận dữ liệu thống nhất.

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:3000/api'

type FieldErrors = Record<string, string>

export class ApiError extends Error {
  status: number
  code: string
  details?: unknown
  fieldErrors: FieldErrors
  constructor(status: number, message: string, code = 'HTTP_ERROR', details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
    this.fieldErrors = extractFieldErrors(details)
  }
}

function extractFieldErrors(details: unknown): FieldErrors {
  const result: FieldErrors = {}
  if (!details || typeof details !== 'object') return result
  const fieldErrors = (details as { fieldErrors?: Record<string, string[] | undefined> }).fieldErrors
  if (fieldErrors) for (const [key, messages] of Object.entries(fieldErrors)) if (messages?.length) result[key] = messages[0]
  const field = (details as { field?: string }).field
  if (typeof field === 'string') result[field] = ''
  return result
}

let accessToken: string | null = null
let onSessionExpired: (() => void) | null = null
let refreshing: Promise<string | null> | null = null

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => { accessToken = token },
  onExpired: (handler: () => void) => { onSessionExpired = handler },
}

type Query = Record<string, string | number | boolean | null | undefined>

function buildUrl(path: string, query?: Query) {
  const url = new URL(API_URL + (path.startsWith('/') ? path : `/${path}`))
  if (query) for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  return url.toString()
}

export function unwrap<T>(body: unknown): T {
  if (body && typeof body === 'object' && 'success' in body && 'data' in body) return (body as { data: T }).data
  return body as T
}

/** Chuẩn hóa nhiều dạng danh sách của BE: mảng, { items }, { data }, { data: { data } } */
export function asList<T = Record<string, unknown>>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[]
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>
    if (Array.isArray(v.items)) return v.items as T[]
    if (Array.isArray(v.data)) return v.data as T[]
    if (Array.isArray(v.transactions)) return v.transactions as T[]
  }
  return []
}

export function totalOf(value: unknown): number | undefined {
  if (!value || typeof value !== 'object') return undefined
  const v = value as { total?: number; pagination?: { total?: number } }
  return v.total ?? v.pagination?.total
}

export async function refreshSession(): Promise<string | null> {
  if (!refreshing) {
    refreshing = fetch(buildUrl('/auth/refresh'), { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then(async (response) => {
        if (!response.ok) return null
        const data = (await response.json()) as { accessToken?: string }
        accessToken = data.accessToken ?? null
        return accessToken
      })
      .catch(() => null)
      .finally(() => { setTimeout(() => { refreshing = null }, 0) })
  }
  return refreshing
}

type RequestOptions = { method?: string; body?: unknown; query?: Query; signal?: AbortSignal; auth?: boolean; form?: FormData }

async function send(path: string, options: RequestOptions, retry: boolean): Promise<Response> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (accessToken && options.auth !== false) headers.Authorization = `Bearer ${accessToken}`
  let response: Response
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      credentials: 'include',
      signal: options.signal,
    })
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError(0, 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.', 'NETWORK_ERROR')
  }
  if (response.status === 401 && retry && options.auth !== false && !path.startsWith('/auth/')) {
    const token = await refreshSession()
    if (token) return send(path, options, false)
    onSessionExpired?.()
  }
  return response
}

async function parseError(response: Response): Promise<ApiError> {
  let body: { message?: string; code?: string; details?: unknown } = {}
  try { body = await response.json() } catch { /* body rỗng */ }
  const fallback = response.status >= 500 ? 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.' : 'Yêu cầu không thành công.'
  return new ApiError(response.status, body.message || fallback, body.code, body.details)
}

export async function request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options, true)
  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T
  const text = await response.text()
  return unwrap<T>(text ? JSON.parse(text) : undefined)
}

export const api = {
  get: <T = unknown>(path: string, query?: Query, signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T = unknown>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body ?? {} }),
  put: <T = unknown>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body: body ?? {} }),
  patch: <T = unknown>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body: body ?? {} }),
  delete: <T = unknown>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T = unknown>(path: string, form: FormData) => request<T>(path, { method: 'POST', form }),
}

/** Tải file nhị phân có xác thực (PDF hóa đơn, Excel báo cáo...) */
export async function download(path: string, query?: Query, fallbackName = 'sportigo-file') {
  const response = await send(path, { query }, true)
  if (!response.ok) throw await parseError(response)
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)
  const name = match ? decodeURIComponent(match[1]) : fallbackName
  const url = URL.createObjectURL(await response.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Đã xảy ra lỗi không xác định.'
}
