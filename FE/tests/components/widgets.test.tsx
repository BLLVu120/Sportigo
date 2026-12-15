import { act, fireEvent, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BarChart, HBars } from '@/components/BarChart'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { FilterCard, FilterField } from '@/components/FilterCard'
import { ImageUpload } from '@/components/ImageUpload'
import { Logo } from '@/components/Logo'
import { OtpInput } from '@/components/OtpInput'
import { useToast } from '@/components/Toast'
import { Avatar, ConfirmDialog, DataTable, Kv, Modal, Pagination, Progress, QueryState, SearchInput, Tabs } from '@/components/ui'
import { MonthToolbar, WeekGrid, WeekToolbar, weekDays, weekStart } from '@/components/WeekGrid'
import { useAuth } from '@/lib/auth'
import { ApiError } from '@/lib/api'
import { useAction } from '@/lib/hooks'
import { useForm } from '@/lib/form'
import { coachImage, facilityImage, sportImage } from '@/lib/images'
import { NOW, at, button, calls, click, closed, fail, field, fill, gone, on, renderUi, see, text } from '../support/app'

afterEach(() => { vi.useRealTimers() })

describe('BarChart', () => {
  const data = [{ label: '05/2026', value: 10 }, { label: '06/2026', value: 0 }, { label: '07/2026', value: 35 }]

  it('rê chuột hiện chú giải, chuyển sang dạng bảng', async () => {
    renderUi(<BarChart title="Doanh thu" data={data} format={(v) => `${v} đ`} labelHeader="Tháng" />)
    expect(document.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Doanh thu: 05/2026 10 đ, 06/2026 0 đ, 07/2026 35 đ')
    expect(document.querySelectorAll('.chart-bar')).toHaveLength(2)
    const first = document.querySelector('g[tabindex]')!
    fireEvent.mouseEnter(first)
    expect(text(document.querySelector('.chart-tip'))).toBe('05/202610 đ')
    fireEvent.mouseLeave(first)
    expect(document.querySelector('.chart-tip')).toBeNull()
    fireEvent.focus(first)
    expect(document.querySelector('.chart-tip')).toBeTruthy()
    fireEvent.blur(first)
    await click('Bảng')
    expect(text(document.querySelector('table'))).toBe('ThángGiá trị05/202610 đ06/20260 đ07/202635 đ')
    await click('Biểu đồ')
    expect(document.querySelector('table')).toBeNull()
  })

  it('không có dữ liệu vẫn vẽ được trục; nhãn có thể đặt ở cột cao nhất', () => {
    const view = renderUi(<BarChart title="Trống" data={[]} format={String} tableToggle={false} />)
    expect(document.querySelectorAll('.chart-grid')).toHaveLength(5)
    view.unmount()
    renderUi(<BarChart title="Đỉnh" data={[{ label: 'a', value: 9 }, { label: 'b', value: 2 }]} format={String} highlightLast={false} />)
    expect(text(document.querySelector('.chart-value'))).toBe('9')
  })

  it('HBars chia tỉ lệ theo giá trị lớn nhất', () => {
    renderUi(<HBars data={[{ label: 'Mở', value: 4 }, { label: 'Đóng', value: 1 }]} />)
    expect([...document.querySelectorAll<HTMLElement>('.hbar-fill')].map((b) => b.style.width)).toEqual(['100%', '25%'])
  })
})

describe('WeekGrid', () => {
  it('xếp mục trùng giờ cạnh nhau, bỏ mục ngoài tuần, cập nhật vạch giờ hiện tại', async () => {
    renderUi(<span />).unmount()
    const onClick = vi.fn()
    const item = (id: number, day: string, from: string, to: string, over: object = {}) => ({ id, startsAt: at(day, from), endsAt: at(day, to), state: 'is-upcoming' as const, title: `Mục ${id}`, status: 'Sắp tới', ...over })
    vi.useFakeTimers({ now: new Date(NOW) })
    const view = renderUi(<WeekGrid days={weekDays(weekStart(new Date(NOW)))} items={[
      item(1, '2026-07-15', '09:00', '11:00', { onClick, meta: 'Phòng A', tag: 'Dạy thay', actions: <button type="button">Sửa</button> }),
      item(2, '2026-07-15', '10:00', '10:30'), item(3, '2026-07-15', '11:00', '12:00'), item(4, '2026-07-25', '09:00', '10:00'), item(5, '2026-07-19', '22:30', '00:00'),
    ]} />)
    const events = [...document.querySelectorAll<HTMLElement>('.tg-event')]
    expect(events.map((e) => text(e.querySelector('.tg-ev-title')))).toEqual(['Mục 1', 'Mục 2', 'Mục 3', 'Mục 5'])
    expect(events.map((e) => e.style.width)).toEqual(['calc(50% - 8px)', 'calc(50% - 8px)', 'calc(50% - 8px)', 'calc(100% - 8px)'])
    fireEvent.click(events[0].querySelector('button')!)
    expect(onClick).toHaveBeenCalledOnce()
    expect(events[1].querySelector('button')!.disabled).toBe(true)
    const top = () => document.querySelector<HTMLElement>('.tg-now')!.style.top
    const before = top()
    act(() => { vi.advanceTimersByTime(60_000) })
    expect(top()).not.toBe(before)
    view.unmount()
  })

  it('thanh tuần và tháng chuyển tới/lui và quay về hiện tại', async () => {
    const weeks: Date[] = [], months: string[] = []
    renderUi(<span />).unmount()
    renderUi(<><WeekToolbar start={weekStart(new Date(2026, 6, 8))} onChange={(d) => weeks.push(d)} note="3 buổi" /><MonthToolbar month="2026-12" home="2026-07" onChange={(m) => months.push(m)} note="Ghi chú" /></>)
    await see('06/07/2026 – 12/07/2026', 'Tuần 28 · 3 buổi', 'Tháng 12/2026')
    for (const name of ['Tuần trước', 'Tuần này', 'Tuần sau']) await click(name)
    expect(weeks.map((d) => `${d.getDate()}/${d.getMonth() + 1}`)).toEqual(['29/6', '13/7', '13/7'])
    for (const name of ['Tháng trước', 'Tháng này', 'Tháng sau']) await click(name)
    expect(months).toEqual(['2026-11', '2026-07', '2027-01'])
  })
})

describe('OtpInput', () => {
  function Otp({ onValue }: { onValue: (v: string) => void }) {
    const [v, set] = useState('')
    return <OtpInput value={v} onChange={(x) => { set(x); onValue(x) }} />
  }
  it('tự nhảy ô, lùi bằng Backspace, di chuyển bằng mũi tên, dán cả mã', () => {
    const seen = vi.fn()
    renderUi(<Otp onValue={seen} />)
    const box = [...document.querySelectorAll('input')]
    box[0].focus()
    fireEvent.change(box[0], { target: { value: '1' } })
    expect(document.activeElement).toBe(box[1])
    fireEvent.keyDown(box[1], { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(box[0])
    fireEvent.keyDown(box[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(box[1])
    fireEvent.keyDown(box[1], { key: 'Backspace' })
    expect(document.activeElement).toBe(box[0])
    expect(seen).toHaveBeenLastCalledWith('')
    fireEvent.change(box[0], { target: { value: 'x' } })
    expect(box[0].value).toBe('')
    seen.mockClear()
    fireEvent.paste(box[0], { clipboardData: { getData: () => 'không có số' } })
    expect(seen).not.toHaveBeenCalled()
    fireEvent.paste(box[0], { clipboardData: { getData: () => '12-34-56-78' } })
    expect(seen).toHaveBeenLastCalledWith('123456')
    expect(document.activeElement).toBe(box[5])
  })
})

describe('ErrorBoundary', () => {
  it('giữ ứng dụng sống khi một trang lỗi; thử lại hoặc đổi trang thì hết lỗi', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    let broken = true
    const Page = () => { if (broken) throw new Error('Dữ liệu hỏng'); return <p>Nội dung trang</p> }
    const { rerender } = renderUi(<span />)
    rerender(<ErrorBoundary resetKey="/a"><Page /></ErrorBoundary>)
    await see('Trang này gặp sự cố hiển thị', 'Dữ liệu hỏng')
    await click('Thử lại', document.body)
    await see('Dữ liệu hỏng')
    broken = false
    await click('Thử lại', document.body)
    await see('Nội dung trang')
    broken = true
    rerender(<ErrorBoundary resetKey="/a"><Page key="2" /></ErrorBoundary>)
    await see('Dữ liệu hỏng')
    broken = false
    rerender(<ErrorBoundary resetKey="/b"><Page key="2" /></ErrorBoundary>)
    await see('Nội dung trang')
    log.mockRestore()
  })
})

describe('ImageUpload', () => {
  function Upload({ initial = null as string | null }) {
    const [url, setUrl] = useState<string | null>(initial)
    return <><ImageUpload value={url} onChange={setUrl} purpose="room" label="Ảnh phòng" /><output>{url ?? 'trống'}</output></>
  }
  const choose = (file: File) => fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } })
  const image = () => new File(['x'], 'a.png', { type: 'image/png' })

  it('từ chối tệp không phải ảnh hoặc quá 5 MB mà không gọi API', async () => {
    renderUi(<Upload />)
    choose(new File(['x'], 'a.txt', { type: 'text/plain' }))
    await see('Chỉ hỗ trợ tệp ảnh')
    const big = image()
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 })
    choose(big)
    await see('Ảnh phải nhỏ hơn 5 MB')
    expect(calls).toHaveLength(0)
  })

  it('tải lên qua API, báo lỗi API, kéo thả, dán URL và gỡ ảnh', async () => {
    renderUi(<Upload />, { 'POST /uploads/images': fail(413, 'Tệp quá lớn') })
    choose(image())
    await see('Tệp quá lớn')
    on({ 'POST /uploads/images': { secureUrl: 'https://img/1.png' } })
    const drop = document.querySelector('.image-drop')!
    fireEvent.dragOver(drop)
    expect(drop.className).toContain('is-drag')
    fireEvent.dragLeave(drop)
    expect(drop.className).not.toContain('is-drag')
    fireEvent.drop(drop, { dataTransfer: { files: [image()] } })
    await see('https://img/1.png')
    const body = calls.at(-1)!.body as FormData
    expect([body.get('purpose'), (body.get('image') as File).name]).toEqual(['room', 'a.png'])
    await click('Đổi ảnh')
    await click('Gỡ')
    await see('trống')
    await click('Hoặc dán URL ảnh')
    await fill('URL Ảnh phòng', 'https://img/2.png')
    await see('https://img/2.png')
    await fill('URL Ảnh phòng', '')
    await see('trống')
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [] } })
  })
})

describe('FilterCard', () => {
  it('menu Lọc: đếm bộ lọc, đóng bằng Esc hoặc bấm ra ngoài, đặt lại', async () => {
    const onReset = vi.fn()
    renderUi(<FilterCard title="Lọc" description="Mô tả" menu={{ active: 2, onReset }}><FilterField label="Môn"><input /></FilterField></FilterCard>)
    await click('Lọc2')
    await click('Đặt lại')
    expect(onReset).toHaveBeenCalledOnce()
    fireEvent.mouseDown(document.querySelector('.filter-field')!)
    expect(document.querySelector('.filter-menu-panel')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('.filter-menu-panel')).toBeNull()
    await click('Lọc2')
    fireEvent.mouseDown(document.body)
    expect(document.querySelector('.filter-menu-panel')).toBeNull()
  })
})

describe('components/ui tương tác', () => {
  it('Modal: khóa cuộn, đóng bằng Esc / nền, trả focus về nút mở', async () => {
    function Demo() {
      const [open, setOpen] = useState(false)
      return <><button type="button" onClick={() => setOpen(true)}>Mở</button><Modal open={open} onClose={() => setOpen(false)} title="Tiêu đề"><input aria-label="Ô đầu" /></Modal></>
    }
    renderUi(<Demo />)
    const opener = await button('Mở')
    opener.focus()
    fireEvent.click(opener)
    expect(document.activeElement).toBe(await field('Ô đầu'))
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.mouseDown(document.querySelector('.modal')!)
    expect(document.querySelector('.modal')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    await closed()
    expect(document.activeElement).toBe(opener)
    expect(document.body.style.overflow).toBe('')
    fireEvent.click(opener)
    fireEvent.mouseDown(document.querySelector('.modal-backdrop')!)
    await closed()
  })

  it('ConfirmDialog chỉ xác nhận khi lý do đủ dài', async () => {
    const onConfirm = vi.fn()
    renderUi(<ConfirmDialog open onClose={() => {}} onConfirm={onConfirm} title="Xóa?" message="Lưu ý" reason={{ label: 'Lý do', min: 5 }} />)
    await fill('Lý do', 'abc')
    await click('Xác nhận')
    await see('Cần ít nhất 5 ký tự', 'Lưu ý')
    expect(onConfirm).not.toHaveBeenCalled()
    await fill('Lý do', '  đủ dài rồi ')
    await click('Xác nhận')
    expect(onConfirm).toHaveBeenCalledWith('đủ dài rồi')
  })

  it('Pagination rút gọn số trang và chuyển trang', async () => {
    const onChange = vi.fn()
    renderUi(<Pagination page={5} pageSize={10} total={95} onChange={onChange} />)
    await see('Hiển thị 41–50 / 95')
    expect([...document.querySelectorAll('.page-btn, .page-gap')].map((e) => e.textContent)).toEqual(['1', '…', '4', '5', '6', '…', '10'])
    await click('Trang trước'); await click('Trang sau'); await click('Trang 10')
    expect(onChange.mock.calls.flat()).toEqual([4, 6, 10])
  })

  it('DataTable mở dòng bằng chuột hoặc Enter; trống thì hiện thông báo', async () => {
    const open = vi.fn()
    const view = renderUi(<DataTable rows={[{ id: 1 }]} rowKey={(r) => r.id} caption="Bảng" onRowClick={open} columns={[{ key: 'i', header: 'Mã', render: (r) => r.id }]} />)
    const tr = document.querySelector('tbody tr')!
    fireEvent.click(tr); fireEvent.keyDown(tr, { key: 'Enter' }); fireEvent.keyDown(tr, { key: 'a' })
    expect(open).toHaveBeenCalledTimes(2)
    view.unmount()
    renderUi(<DataTable rows={[] as { id: number }[]} rowKey={(r) => r.id} columns={[]} />)
    await see('Chưa có dữ liệu')
  })

  it('SearchInput xóa bằng Esc hoặc nút ×', async () => {
    function Demo() { const [v, set] = useState('bơi'); return <><SearchInput value={v} onChange={set} /><output>[{v}]</output></> }
    renderUi(<Demo />)
    fireEvent.keyDown(await field('Tìm kiếm'), { key: 'Escape' })
    await see('[]')
    await fill('Tìm kiếm', 'yoga')
    await click('Xóa nội dung tìm kiếm')
    await see('[]')
    expect(document.activeElement).toBe(await field('Tìm kiếm'))
  })

  it('Avatar đổi sang chữ cái khi ảnh lỗi; Kv, Progress, Tabs, QueryState xử lý giá trị thiếu', async () => {
    const onTab = vi.fn()
    renderUi(<><Avatar name="Trần Bình" src="https://img/x.png" /><Kv items={[['Mã', null]]} /><Progress value={5} max={0} label="Tiến độ" /><Tabs value="a" onChange={onTab} items={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B', count: 3 }]} /><QueryState query={{ isLoading: false, error: null, refetch: () => {} }}>{() => 'không hiện'}</QueryState><Logo compact tone="light" /></>)
    fireEvent.error(document.querySelector('.avatar img')!)
    expect(text(document.querySelector('.avatar'))).toBe('TB')
    expect(text(document.querySelector('.kv'))).toBe('Mã—')
    expect(document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('0')
    await click('B3')
    expect(onTab).toHaveBeenCalledWith('b')
    expect(text()).not.toContain('không hiện')
  })
})

describe('Toast và useAction', () => {
  it('hiện toast thông tin, đóng bằng tay, tự ẩn; giữ tối đa 4 toast', async () => {
    function Demo() { const toast = useToast(); return <button type="button" onClick={() => [1, 2, 3, 4, 5].forEach((i) => toast.info(`Tin ${i}`))}>Bắn</button> }
    renderUi(<Demo />)
    vi.useFakeTimers()
    fireEvent.click(document.querySelector('button')!)
    expect([...document.querySelectorAll('.toast span')].map((t) => t.textContent)).toEqual(['Tin 2', 'Tin 3', 'Tin 4', 'Tin 5'])
    fireEvent.click(document.querySelector('.toast button')!)
    expect(document.querySelectorAll('.toast')).toHaveLength(3)
    act(() => { vi.advanceTimersByTime(5000) })
    expect(document.querySelectorAll('.toast')).toHaveLength(0)
  })

  it('useAction làm mới theo queryKey đầy đủ và báo lỗi bằng toast', async () => {
    function Demo() {
      const ok = useAction(() => Promise.resolve({ n: 2 }), { success: (r) => `Xong ${r.n}`, invalidate: [['/x', {}]] })
      const bad = useAction(() => Promise.reject(new Error('Hỏng rồi')))
      return <><button type="button" onClick={() => ok.mutate()}>Được</button><button type="button" onClick={() => bad.mutate()}>Lỗi</button></>
    }
    renderUi(<Demo />)
    await click('Được'); await see('Xong 2')
    await click('Lỗi'); await see('Hỏng rồi')
  })

  it('dùng hook ngoài provider thì báo lỗi rõ ràng', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { render } = await import('@testing-library/react')
    const NoToast = () => { useToast(); return null }
    const NoAuth = () => { useAuth(); return null }
    expect(() => render(<NoToast />)).toThrow('useToast must be used inside ToastProvider')
    expect(() => render(<NoAuth />)).toThrow('useAuth must be used inside AuthProvider')
    log.mockRestore()
  })
})

describe('useForm', () => {
  function Demo() {
    const form = useForm({ name: '', agree: false as boolean }, (v) => ({ name: v.name ? undefined : 'Nhập tên' }))
    const name = form.bind('name')
    return (
      <>
        <input aria-label="Tên" name={name.name} value={name.value} onChange={name.onChange} /><input type="checkbox" aria-label="Đồng ý" checked={form.values.agree} onChange={form.bind('agree').onChange} />
        <output>{JSON.stringify({ ...form.values, errors: form.errors })}</output>
        <button type="button" onClick={() => form.check()}>Kiểm tra</button>
        <button type="button" onClick={() => form.applyApiError(new ApiError(400, 'Sai dữ liệu', 'X', { fieldErrors: { fullName: ['Tên đã có'], other: ['bỏ qua'], empty: [] } }), { fullName: 'name' })}>Lỗi theo ô</button>
        <button type="button" onClick={() => form.applyApiError(new ApiError(409, 'Trùng lịch'))}>Lỗi chung</button>
        <button type="button" onClick={() => form.applyApiError(new Error('Mất mạng'))}>Lỗi thường</button>
        <button type="button" onClick={() => form.applyApiError(undefined)}>Lỗi lạ</button>
        <button type="button" onClick={() => form.reset({ name: 'Gốc', agree: true })}>Nạp</button>
        <button type="button" onClick={() => form.reset()}>Đặt lại</button>
      </>
    )
  }
  const state = () => JSON.parse(document.querySelector('output')!.textContent!)

  it('kiểm tra, gắn lỗi API vào ô và đặt lại về mốc mới nhất', async () => {
    renderUi(<Demo />)
    await click('Kiểm tra')
    expect(state().errors).toEqual({ name: 'Nhập tên' })
    await fill('Tên', 'An')
    expect(state()).toEqual({ name: 'An', agree: false, errors: {} })
    await click('Lỗi theo ô'); expect(state().errors).toEqual({ name: 'Tên đã có' })
    await click('Lỗi chung'); expect(state().errors).toEqual({ form: 'Trùng lịch' })
    await click('Lỗi thường'); expect(state().errors).toEqual({ form: 'Mất mạng' })
    await click('Lỗi lạ'); expect(state().errors).toEqual({ form: 'Đã xảy ra lỗi' })
    fireEvent.click(await field('Đồng ý'))
    expect(state()).toEqual({ name: 'An', agree: true, errors: {} })
    await click('Nạp')
    await fill('Tên', 'Khác')
    await click('Đặt lại')
    await waitFor(() => expect(state()).toEqual({ name: 'Gốc', agree: true, errors: {} }))
    await gone('Khác')
  })
})

describe('lib/images', () => {
  it('ưu tiên ảnh từ BE, sau đó theo tên môn, cuối cùng xoay vòng theo id', () => {
    expect(sportImage('Bơi', 1, 'https://img/a')).toBe('https://img/a')
    expect(sportImage('Bơi lội')).toContain('sport-swimming')
    expect(sportImage('Cờ vua', 2)).toBe(sportImage(null, 11))
    expect(coachImage(7)).toBe(coachImage(1))
    expect(facilityImage('Phòng gym')).toContain('facility-gym')
    expect(facilityImage('Khu lạ', 2, 'https://img/b')).toBe('https://img/b')
  })
})
