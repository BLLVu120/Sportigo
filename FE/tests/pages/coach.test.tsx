import { fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { asked, at, atPath, button, calls, click, closed, dialog, fail, field, fill, gone, on, openApp, options, row, see, sent, text } from '../support/app'

afterEach(() => { vi.useRealTimers() })

const sport = { id: 1, name: 'Bơi lội' }
const session = (id: number, day: string, hm: string, over: object = {}) => ({
  id, startsAt: at(day, hm), endsAt: new Date(new Date(at(day, hm)).getTime() + 90 * 60_000).toISOString(), status: 'SCHEDULED', room: { code: 'A', name: 'Hồ A' }, isSubstitute: false,
  class: { id: 7, name: `Lớp ${id}`, sport }, confirmedCount: 5, markedCount: 0, isLocked: true, ...over,
})
const member = (id: number, over: object = {}) => ({ id, displayName: `Học viên ${id}`, memberCode: `MB${id}`, trainingGoal: 'Khỏe', classes: [{ id: 7, name: 'Bơi sáng', sport: 'Bơi' }], privateCourses: [{ enrollmentId: 3, privateCourseId: 1, name: 'Khóa bơi', status: 'ACTIVE', remainingSessions: 5 }], goals: { latestAssessment: { assessmentDate: '2026-07-01', score: 80, recommendation: null } }, ...over })
const enrollment = (id: number, over: object = {}) => ({
  id, status: 'ACTIVE', purchasedSessions: 12, remainingSessions: 9, purchasedPrice: '1', startDate: '2026-06-01', expiryDate: '2026-09-30', member: { userId: 10, memberCode: 'MB10', user: { displayName: 'Nguyễn An' } },
  coach: { userId: 20, user: { id: 20, displayName: 'Trần Bình' } }, privateCourse: { id: 1, name: 'Khóa bơi', sport }, schedules: [], ...over,
})
const roster = (over: object = {}) => ({ session: {}, isLocked: false, students: [
  { registrationId: 1, member: { id: 10, displayName: 'Nguyễn An', memberCode: 'MB10' }, attendance: null }, { registrationId: 2, member: { id: 11, displayName: 'Lý Bảo', memberCode: 'MB11' }, attendance: { status: 'ABSENT' } },
], ...over })

describe('Tổng quan HLV', () => {
  it('hiện buổi kế tiếp, số liệu và nhắc điểm danh', async () => {
    openApp('/coach', 'COACH', {
      '/coaches/me/sessions': [session(1, '2026-07-15', '07:00', { isLocked: false }), session(2, '2026-07-15', '18:00', { isSubstitute: true }), session(3, '2026-07-17', '18:00', { status: 'CANCELLED' }), session(4, '2026-07-18', '18:00', { markedCount: 3 })],
      '/coaches/me/members': { total: 17 }, '/private-courses/enrollments': [enrollment(3), enrollment(4, { member: { memberCode: 'MB99' } }), enrollment(5, { status: 'COMPLETED' })],
    })
    await see('Chào mừng quay lại, Bình!', 'Buổi dạy tiếp theo: Lớp 2', '1 buổi đã diễn ra chưa điểm danh', 'Dạy thay', 'Đã điểm danh', '17', 'MB99', '2 khóa', 'còn 9/12 buổi')
    await asked('/coaches/me/sessions', { from: at('2026-07-15', '00:00'), to: at('2026-07-22', '00:00') })
  })

  it('chưa có lịch dạy', async () => {
    openApp('/coach', 'COACH', { '/coaches/me/sessions': [], '/coaches/me/members': { total: 0 }, '/private-courses/enrollments': [] })
    await see('Chưa có buổi dạy nào trong 7 ngày tới', 'Không có buổi dạy trong 7 ngày tới', 'Chưa có khóa 1–1 nào')
  })
})

describe('Lịch dạy & điểm danh', () => {
  it('trạng thái từng buổi, điểm danh và đổi tuần', async () => {
    openApp('/coach/schedule', 'COACH', {
      '/coaches/me/sessions': [session(1, '2026-07-15', '09:00', { isLocked: false }), session(2, '2026-07-13', '07:00'), session(3, '2026-07-14', '07:00', { markedCount: 2 }), session(4, '2026-07-16', '07:00', { status: 'CANCELLED' }), session(5, '2026-07-17', '07:00')],
      '/class-sessions/1/attendance': roster(), 'PUT /class-sessions/1/attendance': fail(409, 'Đã khóa điểm danh'),
    })
    await see('4 buổi dạy', 'Điểm danh ngay', 'Quá hạn điểm danh', 'Đã điểm danh', 'Đã hủy', 'Sắp diễn ra')
    await click(/Lớp 1/)
    await see('Đã điểm danh 1/2 học viên', 'Chưa điểm danh 1')
    await click('Tất cả có mặt')
    await see('Đã điểm danh đủ 2 học viên')
    await click('Đặt lại')
    await see('Đã điểm danh 1/2')
    const marks = () => [...dialog()!.querySelectorAll<HTMLElement>('.roster li')]
    fireEvent.click(marks()[0].querySelector('.att-toggle .is-absent')!)
    fireEvent.click(marks()[1].querySelector('.att-toggle .is-present')!)
    await click('Lưu điểm danh')
    await see('Đã khóa điểm danh')
    on({ 'PUT /class-sessions/1/attendance': {} })
    await click('Lưu điểm danh')
    await closed()
    expect(await sent('PUT /class-sessions/1/attendance')).toEqual({ records: [{ classRegistrationId: 1, status: 'ABSENT' }, { classRegistrationId: 2, status: 'PRESENT' }] })
    await click('Tuần sau')
    await asked('/coaches/me/sessions', { from: at('2026-07-20', '00:00') })
  })

  it('buổi đang khóa chỉ xem; lớp chưa có học viên', async () => {
    openApp('/coach/schedule', 'COACH', { '/coaches/me/sessions': [session(5, '2026-07-17', '07:00'), session(6, '2026-07-18', '07:00')], '/class-sessions/5/attendance': roster({ isLocked: true }), '/class-sessions/6/attendance': roster({ students: [] }) })
    await click(/^07:00.*Lớp 5|Lớp 5/)
    await see('Điểm danh đang khóa')
    expect(dialog()!.querySelector<HTMLButtonElement>('.att-toggle button')!.disabled).toBe(true)
    fireEvent.click([...dialog()!.querySelectorAll('button')].at(-1)!)
    await closed()
    await click(/Lớp 6/)
    await see('Lớp chưa có học viên xác nhận')
    expect((await button('Lưu điểm danh')).disabled).toBe(true)
  })

  it('xin nghỉ một buổi và xem lịch sử điểm danh học viên', async () => {
    openApp('/coach/schedule', 'COACH', { '/coaches/me/sessions': [session(5, '2026-07-17', '07:00')], '/attendance/classes': [], '/attendance': { items: [{ id: 1, status: 'PRESENT', member: { memberCode: 'MB10', displayName: 'Nguyễn An' }, class: { name: 'Bơi sáng' }, session: { id: 1, startsAt: at('2026-07-13', '07:00') } }], total: 1 }, '/attendance/summary': { total: 0, present: 0, absent: 0, attendanceRate: null } })
    await click('Xin nghỉ buổi Lớp 5')
    await see('07:00 · 17/07/2026')
    await fill('Lý do', 'Bị ốm')
    await click('Gửi yêu cầu')
    expect(await sent('POST /coach-absences/me')).toEqual({ sessionId: 5, reason: 'Bị ốm' })
    await see('Đã gửi yêu cầu nghỉ dạy')
    await closed()
    await click('Lịch sử điểm danh')
    await atPath('/coach/schedule?tab=history')
    await see('MB10 · Bơi sáng')
    await click('Lịch dạy')
    await atPath('/coach/schedule')
  })

  it('chi tiết lớp: tiến độ, điểm danh buổi đã qua, chuyên cần học viên', async () => {
    const s = (id: number, day: string, over: object = {}) => { const { class: _c, confirmedCount: _n, ...rest } = session(id, day, '07:00', over); return rest }
    const student = (id: number, present: number, total: number) => ({ registrationId: id, member: { id, memberCode: `MB${id}`, displayName: `Học viên ${id}` }, attendance: { present, absent: total - present, total } })
    const detail = {
      id: 7, name: 'Bơi sáng', description: 'Dành cho người mới', status: 'IN_PROGRESS', capacity: 10, startDate: '2026-07-01', endDate: '2026-08-01', isMainCoach: true, confirmedCount: 4, sport,
      sessions: [s(1, '2026-07-06', { markedCount: 4 }), s(2, '2026-07-08', { status: 'CANCELLED' }), s(3, '2026-07-13', { isLocked: false }), s(4, '2026-07-14'), s(5, '2026-07-20', { isSubstitute: true }), s(6, '2026-07-22', { status: 'CANCELLED' })],
      students: [student(1, 9, 10), student(2, 6, 10), student(3, 1, 10), student(4, 0, 0)],
    }
    const view = openApp('/coach/classes/7', 'COACH', { '/coaches/me/classes/7': detail, '/class-sessions/3/attendance': roster(), '/class-sessions/1/attendance': roster(), '/class-sessions/4/attendance': roster({ isLocked: true }) })
    await see('Đã dạy 3/4 buổi · còn 1', '4 buổi đã qua', '2 buổi', '90%', '60%', '10%', 'Chưa có buổi', 'Dành cho người mới', 'T2·07:00–08:30·Hồ A')
    for (const name of ['Điểm danh', 'Đã điểm danh', 'Xem danh sách']) {
      await click(name)
      await see('Điểm danh · Bơi sáng', 'Lý Bảo')
      fireEvent.keyDown(document, { key: 'Escape' })
      await closed()
    }
    view.unmount()
    const empty = openApp('/coach/classes/7', 'COACH', { '/coaches/me/classes/7': { ...detail, description: null, isMainCoach: false, sessions: [], students: [] } })
    await see('Lớp chưa có buổi nào diễn ra', 'Không còn buổi sắp tới', 'Lớp chưa có học viên xác nhận', 'Lớp chưa có mô tả', 'Dạy thay')
    empty.unmount()
    openApp('/coach/classes/8', 'COACH', { '/coaches/me/classes/8': fail(403, 'Bạn không phụ trách lớp này') })
    await see('Bạn không phụ trách lớp này')
  })
})

describe('Học viên của HLV', () => {
  it('lọc, phân trang và mở hồ sơ (ẩn liên hệ và mục tiêu)', async () => {
    openApp('/coach/members', 'COACH', { '/coaches/me/members': { items: [member(10), member(11, { trainingGoal: null, goals: { latestAssessment: null }, privateCourses: [] }), member(12, { goals: { latestAssessment: { assessmentDate: '2026-07-01', score: null, recommendation: null } } })], total: 41 }, '/members/10': {
      id: 10, displayName: 'Học viên 10', email: 'bimat@example.com', phone: '0900', status: 'ACTIVE', memberCode: 'MB10', dateOfBirth: null, gender: null, emergencyContact: 'Mẹ', trainingGoal: 'Giảm cân', joinedAt: '2026-01-01',
      classRegistrations: [{ id: 1, status: 'CONFIRMED', class: { name: 'Lớp X' } }, { id: 2, status: 'CONFIRMED', groupClass: { name: 'Lớp Y' } }], privateEnrollments: [{ id: 1, status: 'ACTIVE', course: { name: 'Khóa X' } }, { id: 2, status: 'ACTIVE', privateCourse: { name: 'Khóa Y' } }],
      assessments: [{ id: 1, assessmentDate: '2026-07-01', score: 75 }, { id: 2, assessmentDate: '2026-06-01', score: null }], payments: null,
    } })
    await see('80 điểm · 01/07/2026', '1–1 · Khóa bơi')
    await click('Trang 3')
    await asked('/coaches/me/members', { page: '3' })
    await click('Lọc')
    await fill('Loại', 'PRIVATE')
    await fill('Lớp nhóm', 7)
    await fill('Khóa 1–1', 1)
    await asked('/coaches/me/members', { type: 'PRIVATE', classId: '7', privateCourseId: '1', page: '1' })
    await click('Đặt lại')
    await fill('Tên hoặc mã hội viên…', 'an')
    await asked('/coaches/me/members', { q: 'an', type: undefined })
    fireEvent.click(await row('Học viên 10'))
    await see('Lớp Y', 'Khóa Y', 'Đánh giá gần đây')
    expect(text(dialog())).not.toMatch(/bimat|Giảm cân/)
    await click('Đóng')
    await closed()
  })

  it('chưa có học viên', async () => {
    openApp('/coach/members', 'COACH', { '/coaches/me/members': { items: [], total: 0 } })
    await see('Chưa có học viên')
  })
})

describe('Khóa 1–1 của HLV', () => {
  const schedule = (id: number, dayOfWeek: number, over: object = {}) => ({ id, dayOfWeek, startTime: '07:00', endTime: '08:30', effectiveFrom: '2026-06-01', effectiveTo: '2026-07-31', status: 'ACTIVE', room: { name: 'Phòng A' }, attendances: [], ...over })
  const detail = enrollment(3, { schedules: [
    schedule(31, 3, { attendances: [{ id: 1, sessionDate: '2026-07-08', status: 'CONFIRMED', startsAt: at('2026-07-08', '07:00') }, { id: 2, sessionDate: '2026-06-24', status: 'CONFIRMED', startsAt: at('2026-06-24', '07:00') }], exceptions: [{ id: 1, sessionDate: '2026-07-22', action: 'CANCELLED', reason: 'Nghỉ lễ' }] }),
    schedule(32, 3, { startTime: '18:00', endTime: '19:30', effectiveFrom: '2026-07-15' }), schedule(33, 1, { status: 'CANCELLED' }),
  ] })
  const plan = { id: 5, name: 'Giáo án A', status: 'ACTIVE', sportId: 1 }

  it('danh sách theo trạng thái', async () => {
    openApp('/coach/private', 'COACH', { '/private-courses/enrollments': [enrollment(3), enrollment(4, { status: 'COMPLETED', member: { memberCode: 'MB77' } }), enrollment(5, { status: 'CANCELLED', member: undefined })] })
    await see('Nguyễn An · MB10')
    expect(text(document.querySelector('#app-main'))).not.toContain('Học phí') // HLV không thấy học phí
    await click(/^Hoàn thành/)
    await see('MB77')
    await click(/^Tất cả/)
    expect(document.querySelectorAll('a.enroll-card')).toHaveLength(3)
    await click(/^Đang dạy/)
    await gone('MB77')
  })

  it('không có khóa nào', async () => {
    openApp('/coach/private', 'COACH', { '/private-courses/enrollments': [] })
    await see('Không có khóa nào')
  })

  it('ghi nhận buổi đã dạy; buổi tối hôm nay chưa tới giờ thì chưa ghi được', async () => {
    openApp('/coach/private/3', 'COACH', { '/private-courses/enrollments/3': detail, '/private-enrollments/3/plans': [], '/workout-plans': { items: [] } })
    await see('Cần ghi nhận2', 'Thứ Tư, 15 tháng 7', 'Thứ Tư, 1 tháng 7')
    await click('Ghi nhận')
    await see('07:00–08:30 · Phòng A', 'Đã học 3/12 buổi')
    await click('Hủy')
    await closed()
    await click('Ghi nhận')
    await click('Ghi nhận buổi học')
    expect(await sent('POST /private-courses/enrollments/3/schedules/31/attendance')).toEqual({ sessionDate: '2026-07-15' })
    await see('chờ hội viên xác nhận')
    await closed()
    await click(/^Buổi sắp tới/)
    fireEvent.click((await row('Đã hủy')).querySelector('button')!)
    await see('Nghỉ lễ')
    await click('Đóng')
    await closed()
    await click(/^Lịch sử ghi nhận/)
    await see('Thứ Tư, 24 tháng 6')
  })

  it('giao giáo án cùng môn, xem trước nội dung', async () => {
    openApp('/coach/private/3', 'COACH', {
      '/private-courses/enrollments/3': detail, '/private-enrollments/3/plans': [{ id: 1, workoutPlan: { id: 6, name: 'Đã giao', items: [] }, completedItemIds: [] }, { id: 2, workoutPlan: { id: 8, name: 'Giao cũ' } }],
      '/workout-plans': { items: [plan, { ...plan, id: 6, name: 'Đã giao' }, { ...plan, id: 7, name: 'Yoga', sportId: 2 }] },
      '/workout-plans/5': { ...plan, level: 'INTERMEDIATE', durationWeeks: 4, description: 'Tập bền', sport, createdBy: { displayName: 'Trần Bình' } },
      '/workout-plans/5/items': [{ id: 2, weekNumber: 1, sessionNumber: 2, itemOrder: 1, title: 'Bơi bướm', content: 'x', durationMinutes: 30, intensity: 'high' }, { id: 1, weekNumber: 1, sessionNumber: 1, itemOrder: 2, title: 'Bơi ếch', content: 'x', durationMinutes: 15, intensity: 'Zone 2' }, { id: 3, weekNumber: 1, sessionNumber: 1, itemOrder: 1, title: 'Khởi động', content: 'x' }],
    })
    await click('Giao giáo án')
    await vi.waitFor(async () => expect(await options('Giáo án')).toEqual(['Chọn giáo án', 'Giáo án A']))
    await fill('Giáo án', 5)
    await see('45 phút', 'Soạn bởi Trần Bình', 'Cường độ cao', 'Zone 2', '3 buổi tập')
    expect(text(dialog()).indexOf('Khởi động')).toBeLessThan(text(dialog()).indexOf('Bơi ếch'))
    await click('Giao')
    expect(await sent('POST /private-enrollments/3/plans')).toEqual({ workoutPlanId: 5 })
    await closed()
    await see('Đã giao giáo án', 'Giao cũ', 'Xem giáo án') // tự chuyển sang tab Giáo án
  })

  it('khóa chưa có lịch, chưa có giáo án phù hợp', async () => {
    const view = openApp('/coach/private/4', 'COACH', { '/private-courses/enrollments/4': enrollment(4, { member: undefined }), '/private-enrollments/4/plans': [], '/workout-plans': { items: [] } })
    await see('Không còn buổi sắp tới')
    for (const [tab, message] of [[/^Cần ghi nhận/, 'Không có buổi nào cần ghi nhận'], [/^Lịch sử/, 'Chưa có buổi nào được ghi nhận'], [/^Giáo án\d/, 'Chưa giao giáo án']] as const) { await click(tab); await see(message) }
    await click('Giao giáo án')
    await see('Không có giáo án phù hợp', 'Chưa có giáo án đang hoạt động cùng môn')
    await click('Hủy')
    await closed()
    view.unmount()
    openApp('/coach/private/5', 'COACH', { '/private-courses/enrollments/5': fail(404, 'Không có khóa') })
    await see('Không có khóa')
  })
})

describe('Giáo án', () => {
  const plan = (id: number, over: object = {}) => ({ id, name: `Giáo án ${id}`, level: 'BEGINNER', status: 'ACTIVE', durationWeeks: 2, sportId: 1, sport, itemCount: 3, createdBy: { displayName: 'Trần Bình' }, ...over })
  const item = (id: number, week: number, no: number, order: number, over: object = {}) => ({ id, weekNumber: week, sessionNumber: no, itemOrder: order, title: `Bài ${id}`, content: 'Nội dung', ...over })

  it('tìm, lọc và tạo giáo án mới', async () => {
    openApp('/coach/plans', 'COACH', { '/workout-plans': { items: [plan(1, { description: 'Bền' }), plan(2, { status: 'INACTIVE', itemCount: undefined, _count: { items: 8 }, level: 'LA' })], total: 2 }, '/coaches/20/sports': [{ sport }, { sportId: 2, name: 'Yoga' }, { id: 3 }], 'POST /workout-plans': fail(400, 'Trùng tên'), '/workout-plans/9': plan(9), '/workout-plans/9/items': [] })
    await see('Trình độ cơ bản', '8 nội dung', 'Ngưng', 'Chưa có mô tả')
    await click('Giáo án mới')
    await fill('Số tuần', 0)
    await click('Lưu')
    await see('Tên cần ít nhất 2 ký tự', 'Chọn môn', 'Từ 1 đến 104 tuần')
    await fill('Tên giáo án', 'Giáo án mới')
    await fill('Môn', 2)
    await fill('Số tuần', 6)
    await fill('Trình độ', 'ADVANCED')
    await click('Lưu')
    await see('Trùng tên')
    on({ 'POST /workout-plans': { id: 9 } })
    await click('Lưu')
    await atPath('/coach/plans/9')
    expect(await sent('POST /workout-plans')).toEqual({ sportId: 2, name: 'Giáo án mới', level: 'ADVANCED', description: null, durationWeeks: 6 })
  })

  it('không có kết quả', async () => {
    openApp('/coach/plans', 'COACH', { '/workout-plans': { items: [], total: 0 }, '/coaches/20/sports': [] })
    await click('Tạo giáo án')
    await click('Hủy')
    await closed()
    await fill('Lọc trạng thái', 'DRAFT')
    await fill('Tìm theo tên giáo án…', 'zz')
    await asked('/workout-plans', { search: 'zz', status: 'DRAFT' })
    await see('Không tìm thấy giáo án')
  })

  it('soạn nội dung: thêm, sửa, dịch chỗ, xóa', async () => {
    openApp('/coach/plans/1', 'COACH', { '/workout-plans/1': plan(1), '/workout-plans/1/items': [item(12, 1, 2, 1), item(11, 1, 1, 1, { sets: 3, repetitions: 8, durationMinutes: 15, intensity: 'Zone 2', note: 'x' }), item(13, 3, 1, 1)], 'POST /workout-plans/1/items': fail(409, 'Trùng thứ tự') })
    await see('Tuần 12', 'Tuần 20', 'Tuần 31') // nhãn tuần + số nội dung, kể cả tuần vượt quá số tuần
    const inRow = async (part: string, name: string) => fireEvent.click((await row(part)).querySelector(`button[aria-label="${name}"]`)!)
    await inRow('Bài 11', 'Dịch xuống')
    await see('Đã dịch buổi')
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => [c.path, c.body])).toEqual([
      ['/workout-plans/1/items/11', { itemOrder: 1000 }], ['/workout-plans/1/items/12', { sessionNumber: 1, itemOrder: 1 }], ['/workout-plans/1/items/11', { sessionNumber: 2, itemOrder: 1 }],
    ])
    await vi.waitFor(async () => expect((await row('Bài 12')).querySelector<HTMLButtonElement>('button[aria-label="Dịch lên"]')!.disabled).toBe(false))
    await inRow('Bài 12', 'Dịch lên')
    await vi.waitFor(() => expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(6))
    await inRow('Bài 12', 'Xóa')
    await sent('DELETE /workout-plans/1/items/12')

    await inRow('Bài 11', 'Sửa')
    expect(await options('Cường độ')).toEqual(['Không chọn', 'Nhẹ', 'Vừa', 'Cao', 'Zone 2'])
    await fill('Số hiệp', '')
    await click('Lưu')
    await closed()
    expect(await sent('PATCH /workout-plans/1/items/11')).toEqual({ weekNumber: 1, sessionNumber: 1, title: 'Bài 11', content: 'Nội dung', sets: null, repetitions: 8, durationMinutes: 15, intensity: 'Zone 2', note: 'x' })

    await click(/^Tuần 2/)
    await see('Tuần 2 chưa có nội dung')
    await click('Thêm nội dung')
    expect((await field('Tuần')).value).toBe('2')
    await fill('Tuần', 5)
    await click('Lưu')
    await see('Nhập tiêu đề', 'Nhập nội dung', 'Từ 1 đến 2')
    await fill('Tuần', 2)
    await fill('Tiêu đề', 'Giãn cơ')
    await fill('Nội dung', 'Nhẹ nhàng')
    await fill('Cường độ', 'LOW')
    await click('Lưu')
    await see('Trùng thứ tự')
    await click('Hủy')
    await closed()
  })

  it('đổi trạng thái, sửa thông tin và xóa giáo án', async () => {
    openApp('/coach/plans/1', 'COACH', { '/workout-plans/1': plan(1), '/workout-plans/1/items': [], '/coaches/20/sports': [{ sport }], '/workout-plans': { items: [], total: 0 }, 'DELETE /workout-plans/1': fail(409, 'Giáo án đã giao') })
    await click('Ngưng')
    expect(await sent('PATCH /workout-plans/1/status')).toEqual({ status: 'INACTIVE' })
    on({ '/workout-plans/1': plan(1, { status: 'DRAFT', description: 'Mới' }) })
    await see('Đã đổi trạng thái')
    await click('Sửa')
    await vi.waitFor(async () => expect((await options('Môn')).length).toBe(2))
    await fill('Mô tả', 'Cập nhật')
    await click('Lưu')
    await see('Đã cập nhật giáo án')
    expect(await sent('PATCH /workout-plans/1')).toMatchObject({ name: 'Giáo án 1', sportId: 1, description: 'Cập nhật' })
    await click('Kích hoạt')
    await vi.waitFor(async () => expect(await sent('PATCH /workout-plans/1/status')).toEqual({ status: 'ACTIVE' }))
    await click('Xóa')
    await click('Xóa')
    await see('Giáo án đã giao')
    on({ 'DELETE /workout-plans/1': {} })
    await click('Xóa')
    await atPath('/coach/plans')
  })

  it('giáo án không tồn tại', async () => {
    openApp('/coach/plans/9', 'COACH', { '/workout-plans/9': fail(404, 'Không có giáo án'), '/workout-plans/9/items': [] })
    await see('Không có giáo án')
  })
})

describe('Đánh giá tiến bộ', () => {
  const assessment = { id: 1, assessmentDate: '2026-07-10', score: 80, coachComment: 'Tốt', metricValues: [], member: { displayName: 'Học viên 10', memberCode: 'MB10' }, context: { name: 'Khóa bơi' } }
  const routes = {
    '/progress-assessments': { items: [assessment], total: 25 }, '/coaches/me/members': { items: [member(10), member(11, { privateCourses: [] })] },
    '/coaches/me/assessable-sessions': [
      { type: 'GROUP_CLASS', id: 1, startsAt: at('2026-07-13', '07:00'), name: 'Bơi sáng', sport, metricDefinitions: [{ id: 1, name: 'Cân nặng', unit: 'kg', minValue: 0, maxValue: 200 }, { id: 2, name: 'Điểm' }], completedPlanItems: [] },
      { type: 'PRIVATE_COURSE', id: 2, startsAt: at('2026-07-14', '07:00'), name: 'Khóa bơi', sport, metricDefinitions: [{ id: 1, name: 'Cân nặng', unit: 'kg' }], completedPlanItems: [{ id: 5, title: 'Khởi động' }, { id: 6, title: 'Bơi ếch' }] },
      { type: 'GROUP_CLASS', id: 3, startsAt: at('2026-07-14', '09:00'), name: 'Yoga', sport: { name: 'Yoga' }, metricDefinitions: [], completedPlanItems: [] },
    ],
  }

  it('lọc theo học viên và tạo đánh giá cho buổi lớp nhóm', async () => {
    openApp('/coach/assessments', 'COACH', routes)
    await see('Học viên 10 · MB10 · Khóa bơi')
    await click('Trang sau')
    await asked('/progress-assessments', { page: '2' })
    await fill('Lọc theo học viên', 11)
    await asked('/progress-assessments', { memberId: '11', page: '1' })
    await click('Tạo đánh giá')
    await fill('Học viên', 10)
    await fill('Buổi học', 'GROUP_CLASS:3')
    await see('Môn Yoga chưa có bộ chỉ số đánh giá')
    await fill('Buổi học', 'GROUP_CLASS:1')
    await fill('Cân nặng (kg)', '60.5')
    await fill('Nhận xét', ' Tiến bộ ')
    await click('Lưu đánh giá')
    expect(await sent('POST /progress-assessments')).toEqual({ memberId: 10, classSessionId: 1, coachComment: 'Tiến bộ', metricValues: [{ definitionId: 1, value: 60.5 }] })
    await closed()
  })

  it('đánh giá buổi 1–1 kèm nội dung giáo án đã hoàn thành', async () => {
    openApp('/coach/assessments', 'COACH', { ...routes, '/progress-assessments': { items: [], total: 0 } })
    await see('Chưa có đánh giá')
    await click('Tạo đánh giá')
    await fill('Học viên', 10)
    await fill('Buổi học', 'PRIVATE_COURSE:2')
    await click('Khởi động')
    await click('Bơi ếch')
    await click('Khởi động')
    await fill('Cân nặng (kg)', 61)
    await fill('Điểm tổng (0–100)', 85)
    await fill('Đánh giá tiếp theo', '2026-08-15')
    await fill('Nhận xét', 'Ổn')
    await fill('Khuyến nghị', 'Ngủ đủ')
    await click('Lưu đánh giá')
    expect(await sent('POST /progress-assessments')).toEqual({ memberId: 10, privateCourseAttendanceId: 2, privateEnrollmentId: 3, completedWorkoutPlanItemIds: [6], coachComment: 'Ổn', metricValues: [{ definitionId: 1, value: 61 }], score: 85, recommendation: 'Ngủ đủ', nextAssessmentDate: '2026-08-15' })
    await closed()
  })
})

describe('Lịch rảnh', () => {
  const rules = { minimumShifts: 3, minimumDays: 2, minimumPerSelectedDay: 1, maximumPerDay: 2, submitDeadlineDay: 25 }
  const calendar = (status: string, over: object = {}) => ({ month: '2026-08', shifts: [], rules, submission: { id: 1, status, revision: 1, selections: [{ dayOfWeek: 1, shiftCode: 'S1', isAssigned: true }, { dayOfWeek: 2, shiftCode: 'S1' }], ...over } })

  it('chọn ca, kiểm tra quy tắc, lưu nháp và gửi duyệt', async () => {
    openApp('/coach/availability', 'COACH', { '/coaches/me/availability-calendar': calendar('REJECTED', { rejectionReason: 'Ít ca quá' }), '/coaches/me/availability-change-requests': [] })
    await see('Hạn gửi 25/07/2026 · 2 ca/tuần', 'Ít ca quá', 'Đạt 3/4')
    await asked('/coaches/me/availability-calendar', { month: '2026-08' })
    expect((await button('Gửi duyệt')).disabled).toBe(true)
    await click('Thứ 2 07:00') // ca đã xếp lớp: không bỏ được
    await see('2/3')
    await click('Thứ 2 09:00')
    await click('Thứ 2 11:00')
    await see('3 ca', 'Đạt 3/4') // quá 2 ca/ngày
    await click('Thứ 2 11:00')
    await see('Đạt 4/4')
    await click('Lưu nháp')
    const body = { selections: [{ dayOfWeek: 1, shiftCode: 'S1' }, { dayOfWeek: 2, shiftCode: 'S1' }, { dayOfWeek: 1, shiftCode: 'S2' }] }
    expect(await sent('PUT /coaches/me/availability-submissions/2026-08/draft')).toEqual(body)
    await see('Đã lưu nháp')
    await click('Thứ 3 09:00')
    await click('Gửi duyệt')
    await sent('POST /coaches/me/availability-submissions/2026-08/submit')
    await see('Đã gửi lịch rảnh để quản lý duyệt')
    await click('Tháng sau')
    await asked('/coaches/me/availability-calendar', { month: '2026-09' })
  })

  it('lịch chờ duyệt thì khóa; lịch đã duyệt thì xin đổi ca', async () => {
    const view = openApp('/coach/availability', 'COACH', { '/coaches/me/availability-calendar': calendar('SUBMITTED'), '/coaches/me/availability-change-requests': [] })
    await see('Lịch đang chờ quản lý duyệt.')
    expect((await button('Thứ 3 07:00')).disabled).toBe(true)
    view.unmount()
    const change = (id: number, status: string, over: object = {}) => ({ id, month: '2026-08-01', oldDayOfWeek: 1, oldShiftCode: 'S1', newDayOfWeek: 0, newShiftCode: 'S7', status, reason: `Lý do ${id}`, ...over })
    openApp('/coach/availability', 'COACH', { '/coaches/me/availability-calendar': calendar('APPROVED'), '/coaches/me/availability-change-requests': [change(1, 'PENDING'), change(2, 'REJECTED', { rejectionReason: 'Thiếu người', reviewer: { displayName: 'Phạm Dung' }, reviewedAt: at('2026-07-14', '09:00') }), change(3, 'APPROVED')] })
    await click('Yêu cầu đổi ca')
    await fill('Ca hiện tại', '2:S1')
    await fill('Ngày mới', 0)
    await fill('Ca mới', 'S7')
    await fill('Lý do', 'ngắn')
    expect((await button('Gửi')).disabled).toBe(true)
    await fill('Lý do', 'Tôi trùng lịch học buổi sáng')
    await click('Gửi')
    expect(await sent('POST /coaches/me/availability-change-requests')).toEqual({ month: '2026-08', oldDayOfWeek: 2, oldShiftCode: 'S1', newDayOfWeek: 0, newShiftCode: 'S7', reason: 'Tôi trùng lịch học buổi sáng' })
    await closed()
    await click(/^Yêu cầu đổi ca3/)
    await see('T2 · S1', 'CN · S7', 'Tháng 8/2026')
    await click('Xem phản hồi')
    await see('Thiếu người', 'Phạm Dung', '09:00 · 14/07/2026')
    await click('Đóng')
    await closed()
  })
})

describe('Xin nghỉ dạy', () => {
  it('gửi yêu cầu cho buổi lớp nhóm và buổi 1–1, xem phản hồi', async () => {
    openApp('/coach/absences', 'COACH', {
      '/coach-absences/me': [{ id: 1, status: 'APPROVED', reason: 'Ốm', reviewReason: 'Đã có người thay', session: { id: 1, startsAt: at('2026-07-16', '07:00'), groupClass: { name: 'Bơi sáng' } } }],
      '/coach-absences/private/me': [{ id: 2, status: 'REJECTED', reason: 'Bận', reviewReason: 'Quá gấp', sessionDate: '2026-07-18', schedule: { enrollment: { privateCourse: { name: 'Khóa bơi' } } } }, { id: 3, status: 'PENDING', reason: 'Việc nhà', sessionDate: '2026-07-19' }],
      '/coaches/me/sessions': [session(1, '2026-07-16', '07:00'), session(2, '2026-07-17', '07:00'), session(3, '2026-07-17', '09:00', { status: 'CANCELLED' })],
      '/coach-absences/private/me/sessions': [{ scheduleId: 31, sessionDate: '2026-07-22T00:00:00.000Z', startsAt: at('2026-07-22', '18:00'), courseName: 'Khóa bơi' }],
    })
    await click('Xem phản hồi')
    await see('Ghi chú', 'Đã có người thay')
    await click('Đóng')
    await closed()

    await click('Gửi yêu cầu')
    await vi.waitFor(async () => expect(await options('Buổi')).toEqual(['Chọn buổi', '17/07/2026 · 07:00 — Lớp 2'])) // bỏ buổi đã xin nghỉ và buổi hủy
    await fill('Buổi', 'g2')
    await fill('Lý do', 'Đi khám')
    await click('Gửi yêu cầu')
    expect(await sent('POST /coach-absences/me')).toEqual({ sessionId: 2, reason: 'Đi khám' })
    await closed()

    await click(/^Khóa 1–1/)
    await click('Xem phản hồi')
    await see('Lý do từ chối', 'Quá gấp', '18/07/2026')
    await click('Đóng')
    await closed()
    await click('Gửi yêu cầu')
    await fill('Buổi', '31|2026-07-22')
    await fill('Lý do', 'Việc riêng')
    await click('Gửi yêu cầu')
    expect(await sent('POST /coach-absences/private/me')).toEqual({ scheduleId: 31, sessionDate: '2026-07-22', reason: 'Việc riêng' })
    await closed()
    await click('Gửi yêu cầu')
    await fill('Loại buổi', 'group')
    await see('trong 4 tuần tới')
    await click('Hủy')
    await closed()
  })
})
