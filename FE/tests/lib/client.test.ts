import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, download, errorMessage, refreshSession, tokenStore } from '@/lib/api'
import { downloads } from '../support/app'

const json = (body: unknown, status = 200) => Response.json(body, { status })
const fetchMock = vi.fn<typeof fetch>()
const tick = () => new Promise((r) => setTimeout(r, 5))
const header = (i: number, name: string) => (fetchMock.mock.calls[i][1]!.headers as Record<string, string>)[name]

beforeEach(async () => {
  await tick() // refreshSession nhả khóa ở vòng lặp kế tiếp
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  tokenStore.set(null)
  tokenStore.onExpired(() => {})
  downloads.length = 0
})

describe('lib/api — gọi máy chủ', () => {
  it('ghép query, bỏ giá trị rỗng, gắn token và bóc vỏ dữ liệu', async () => {
    tokenStore.set('abc')
    expect(tokenStore.get()).toBe('abc')
    fetchMock.mockResolvedValue(json({ success: true, data: [1] }))
    expect(await api.get('rooms', { q: 'a b', page: 1, empty: '', none: null, skip: undefined, flag: false })).toEqual([1])
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/rooms\?q=a\+b&page=1&flag=false$/)
    expect(header(0, 'Authorization')).toBe('Bearer abc')
    expect(header(0, 'Content-Type')).toBeUndefined()
  })

  it('204 và body rỗng trả về undefined', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(new Response('', { status: 200 }))
    expect(await api.delete('/rooms/1')).toBeUndefined()
    expect(await api.put('/rooms/1')).toBeUndefined()
    expect(fetchMock.mock.calls[1][1]!.body).toBe('{}')
  })

  it('gặp 401 thì làm mới token một lần rồi gọi lại', async () => {
    tokenStore.set('cũ')
    fetchMock.mockResolvedValueOnce(json({}, 401)).mockResolvedValueOnce(json({ accessToken: 'mới' })).mockResolvedValueOnce(json({ ok: true }))
    expect(await api.get('/users/me')).toEqual({ ok: true })
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/auth\/refresh$/)
    expect(header(2, 'Authorization')).toBe('Bearer mới')
  })

  it('làm mới thất bại thì báo phiên hết hạn', async () => {
    const expired = vi.fn()
    tokenStore.onExpired(expired)
    fetchMock.mockResolvedValueOnce(json({ message: 'Hết hạn' }, 401)).mockResolvedValueOnce(json({}, 401))
    await expect(api.get('/users/me')).rejects.toMatchObject({ status: 401, message: 'Hết hạn' })
    expect(expired).toHaveBeenCalledOnce()
  })

  it('không tự làm mới khi chính API đăng nhập trả 401', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Sai mật khẩu' }, 401))
    await expect(api.post('/auth/login', {})).rejects.toThrow('Sai mật khẩu')
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('nhiều nơi làm mới cùng lúc chỉ gọi API một lần; mất mạng thì trả null', async () => {
    fetchMock.mockResolvedValue(json({ accessToken: 't1' }))
    expect(await Promise.all([refreshSession(), refreshSession()])).toEqual(['t1', 't1'])
    expect(fetchMock).toHaveBeenCalledOnce()
    await tick()
    fetchMock.mockRejectedValue(new TypeError('network'))
    expect(await refreshSession()).toBeNull()
    await tick()
    fetchMock.mockReset().mockResolvedValue(json({}))
    expect(await refreshSession()).toBeNull()
  })

  it('đổi lỗi mạng và lỗi không có nội dung thành thông báo dễ hiểu', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(api.get('/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('hủy'), { name: 'AbortError' }))
    await expect(api.get('/x')).rejects.toMatchObject({ name: 'AbortError' })
    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 502 }))
    await expect(api.get('/x')).rejects.toThrow('Máy chủ đang gặp sự cố')
    fetchMock.mockResolvedValueOnce(new Response('', { status: 400 }))
    await expect(api.patch('/x')).rejects.toThrow('Yêu cầu không thành công.')
  })

  it('errorMessage nhận mọi kiểu lỗi', () => {
    expect(errorMessage(new ApiError(400, 'A'))).toBe('A')
    expect(errorMessage(new Error('B'))).toBe('B')
    expect(errorMessage('chuỗi')).toBe('Đã xảy ra lỗi không xác định.')
  })
})

describe('download', () => {
  it('lấy tên tệp từ Content-Disposition, thiếu thì dùng tên dự phòng', async () => {
    fetchMock.mockResolvedValueOnce(new Response('x', { headers: { 'Content-Disposition': "attachment; filename*=UTF-8''b%C3%A1o%20c%C3%A1o.xlsx" } })).mockResolvedValueOnce(new Response('x')).mockResolvedValueOnce(new Response('x'))
    await download('/a')
    await download('/b', { from: '2026-07-01' }, 'du-phong.pdf')
    await download('/c')
    expect(downloads).toEqual(['báo cáo.xlsx', 'du-phong.pdf', 'sportigo-file'])
    expect(document.querySelector('a[download]')).toBeNull()
  })

  it('máy chủ từ chối thì ném lỗi, không tạo tệp', async () => {
    fetchMock.mockResolvedValue(json({ message: 'Không có quyền' }, 403))
    await expect(download('/a')).rejects.toThrow('Không có quyền')
    expect(downloads).toEqual([])
  })
})
