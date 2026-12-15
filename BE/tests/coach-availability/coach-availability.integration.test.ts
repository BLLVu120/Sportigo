import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// Không gửi email thật; giữ nguyên các hàm khác của module
const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }))
vi.mock('../../src/modules/auth/email.service.js', async (importOriginal) => ({ ...(await importOriginal<object>()), sendEmail }))

import { prisma } from '../../src/lib/prisma.js'
import * as availability from '../../src/modules/coach-availability/coach-availability.service.js'
import { hasTestDatabase } from '../support/test-database.js'
import {
  createCoach, createEnrollment, createGroupClass, createManager, createMember, createPrivateCourse, createRoom, createSport, resetDatabase,
} from '../training/fixtures.js'

// "Hôm nay" là 10/12/2026 (giờ Việt Nam) → tháng mở đăng ký là 01/2027, hạn chót ngày 28
const TODAY = new Date('2026-12-10T03:00:00Z')
const MONTH = '2027-01'
const vn = (date: string, time: string) => new Date(new Date(`${date}T${time}:00Z`).getTime() - 7 * 3_600_000)
const day = (value: string) => new Date(`${value}T00:00:00Z`)
const time = (value: string) => new Date(`1970-01-01T${value}:00Z`)

// Thứ 2 → thứ 6, mỗi ngày S1–S4: đúng 20 ca, 5 ngày, 4 ca/ngày
const FULL_WEEK = [1, 2, 3, 4, 5].flatMap((dayOfWeek) => ['S1', 'S2', 'S3', 'S4'].map((shiftCode) => ({ dayOfWeek, shiftCode })))
const keys = (items: { dayOfWeek: number; shiftCode: string }[]) => items.map((v) => `${v.dayOfWeek}:${v.shiftCode}`).sort()

describe.skipIf(!hasTestDatabase)('Lịch rảnh HLV: đăng ký, duyệt và đổi ca', () => {
  let manager: Awaited<ReturnType<typeof createManager>>
  let coach: Awaited<ReturnType<typeof createCoach>>
  let returningCoach: Awaited<ReturnType<typeof createCoach>>
  let sessionId: number
  let privateScheduleId: number
  let submissionId: number

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(TODAY)
    await resetDatabase()
    manager = await createManager()
    coach = await createCoach()
    returningCoach = await createCoach()
    const member = await createMember()
    const sport = await createSport()
    const room = await createRoom()

    // Ca đã được phân công cho coach trong tháng 01/2027: lớp nhóm thứ Hai S1 và khóa 1-1 thứ Ba S2
    const groupClass = await createGroupClass({ sportId: sport.id, coachId: coach.id })
    sessionId = (await prisma.classSession.create({ data: { classId: groupClass.id, roomId: room.id, startsAt: vn('2027-01-04', '07:00'), endsAt: vn('2027-01-04', '08:30') } })).id
    const course = await createPrivateCourse({ sportId: sport.id })
    const enrollment = await createEnrollment({ memberId: member.id, coachId: coach.id, privateCourseId: course.id })
    privateScheduleId = (await prisma.privateCourseSchedule.create({ data: { enrollmentId: enrollment.id, roomId: room.id, dayOfWeek: 2, startTime: time('09:00'), endTime: time('10:30'), effectiveFrom: day('2027-01-01'), effectiveTo: day('2027-03-31') } })).id

    // Coach cũ đã có lịch tháng 12 được duyệt → lịch tháng 1 chép lại từ đó
    await prisma.coachAvailabilitySubmission.create({ data: { coachId: returningCoach.id, month: day('2026-12-01'), status: 'APPROVED', selections: { create: FULL_WEEK } } })
  })

  afterEach(() => {
    vi.setSystemTime(TODAY)
  })

  afterAll(async () => {
    vi.useRealTimers()
    await prisma.$disconnect()
  })

  describe('lịch nháp', () => {
    it('tự tạo nháp và khóa sẵn các ca đã được phân công', async () => {
      const calendar = await availability.getMyCalendar(coach.id, MONTH)
      expect(calendar.submission.status).toBe('DRAFT')
      expect(calendar.shifts).toHaveLength(7)
      expect(calendar.rules.minimumShifts).toBe(20)
      expect(calendar.submission.selections.map((v) => [`${v.dayOfWeek}:${v.shiftCode}`, v.isAssigned])).toEqual([['1:S1', true], ['2:S2', true]])
    })

    it('chép lịch đã duyệt của tháng trước', async () => {
      const calendar = await availability.getMyCalendar(returningCoach.id, MONTH)
      expect(calendar.submission.copiedFromId).not.toBeNull()
      expect(keys(calendar.submission.selections)).toEqual(keys(FULL_WEEK))
    })

    it('từ chối tháng sai định dạng, tháng chưa mở và quá hạn', async () => {
      await expect(availability.getMyCalendar(coach.id, '2027-13')).rejects.toMatchObject({ status: 400, code: 'INVALID_MONTH' })
      await expect(availability.saveDraft(coach.id, '2027-02', FULL_WEEK)).rejects.toMatchObject({ status: 409, code: 'MONTH_NOT_OPEN' })
      vi.setSystemTime(new Date('2026-12-29T03:00:00Z'))
      await expect(availability.saveDraft(coach.id, MONTH, FULL_WEEK)).rejects.toMatchObject({ status: 409, code: 'SUBMISSION_DEADLINE_PASSED' })
    })

    it('không cho bỏ ca đã phân công hoặc chọn ca không tồn tại', async () => {
      const withoutAssigned = FULL_WEEK.filter((v) => !(v.dayOfWeek === 1 && v.shiftCode === 'S1'))
      await expect(availability.saveDraft(coach.id, MONTH, withoutAssigned)).rejects.toMatchObject({ status: 409, code: 'ASSIGNED_SHIFT_LOCKED' })
      await expect(availability.saveDraft(coach.id, MONTH, [...FULL_WEEK, { dayOfWeek: 6, shiftCode: 'S9' }])).rejects.toMatchObject({ status: 422, code: 'INVALID_SHIFT' })
    })

    it('lưu nháp, bỏ ca trùng và đánh dấu ca đã phân công', async () => {
      const saved = await availability.saveDraft(coach.id, MONTH, [...FULL_WEEK, FULL_WEEK[0]!])
      expect(saved.selections).toHaveLength(20)
      expect(saved.selections.filter((v) => v.isAssigned).map((v) => `${v.dayOfWeek}:${v.shiftCode}`).sort()).toEqual(['1:S1', '2:S2'])
    })
  })

  describe('gửi và duyệt lịch', () => {
    it('không gửi khi chưa đủ số ca tối thiểu', async () => {
      await availability.saveDraft(returningCoach.id, MONTH, FULL_WEEK.slice(0, 12))
      await expect(availability.submit(returningCoach.id, MONTH)).rejects.toMatchObject({ status: 422, code: 'MINIMUM_SHIFTS_REQUIRED' })
    })

    it('gửi duyệt: báo cho quản lý, ghi audit, lỗi email không làm hỏng thao tác', async () => {
      sendEmail.mockRejectedValueOnce(new Error('SMTP down'))
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      const submitted = await availability.submit(coach.id, MONTH)
      submissionId = submitted.id
      expect(submitted).toMatchObject({ status: 'SUBMITTED', revision: 1 })
      expect(await prisma.notification.count({ where: { userId: manager.id, title: 'Coach gửi lịch availability' } })).toBe(1)
      expect(await prisma.auditLog.count({ where: { action: 'AVAILABILITY_SUBMITTED' } })).toBe(1)
      const { email: managerEmail } = await prisma.user.findUniqueOrThrow({ where: { id: manager.id } })
      expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: managerEmail, subject: 'Lịch availability mới cần duyệt' }))
      expect(consoleError).toHaveBeenCalledWith('Availability email failed', expect.any(Error))
      consoleError.mockRestore()
    })

    it('đã gửi thì không sửa và không gửi lại', async () => {
      await expect(availability.saveDraft(coach.id, MONTH, FULL_WEEK)).rejects.toMatchObject({ code: 'SUBMISSION_NOT_EDITABLE' })
      await expect(availability.submit(coach.id, MONTH)).rejects.toMatchObject({ code: 'SUBMISSION_NOT_SUBMITTABLE' })
    })

    it('quản lý lọc danh sách và xem chi tiết', async () => {
      expect((await availability.listSubmissions({ month: MONTH, status: 'SUBMITTED' })).map((v) => v.coachId)).toEqual([coach.id])
      expect(await availability.listSubmissions({ coachId: returningCoach.id, status: 'SUBMITTED' })).toEqual([])
      await expect(availability.getSubmission(submissionId)).resolves.toMatchObject({ coachId: coach.id })
      await expect(availability.getSubmission(999_999)).rejects.toMatchObject({ status: 404, code: 'SUBMISSION_NOT_FOUND' })
    })

    it('từ chối kèm lý do, coach gửi lại thì tăng số lần sửa', async () => {
      const rejected = await availability.reviewSubmission(submissionId, manager.id, { decision: 'REJECT', reason: 'Thiếu ca tối' })
      expect(rejected).toMatchObject({ status: 'REJECTED', rejectionReason: 'Thiếu ca tối', reviewedById: manager.id })
      expect(await prisma.notification.count({ where: { userId: coach.id, title: 'Lịch availability cần chỉnh sửa' } })).toBe(1)
      await expect(availability.reviewSubmission(submissionId, manager.id, { decision: 'APPROVE' })).rejects.toMatchObject({ code: 'SUBMISSION_NOT_PENDING' })

      await availability.saveDraft(coach.id, MONTH, FULL_WEEK)
      const resubmitted = await availability.submit(coach.id, MONTH)
      expect(resubmitted).toMatchObject({ status: 'SUBMITTED', revision: 2, rejectionReason: null })
    })

    it('duyệt: tạo lịch rảnh có hiệu lực cả tháng cho từng ca', async () => {
      const approved = await availability.reviewSubmission(submissionId, manager.id, { decision: 'APPROVE' })
      expect(approved.status).toBe('APPROVED')
      const slots = await prisma.coachAvailability.findMany({ where: { coachId: coach.id } })
      expect(slots).toHaveLength(20)
      expect(slots.every((v) => v.effectiveFrom.toISOString() === '2027-01-01T00:00:00.000Z' && v.effectiveTo?.toISOString() === '2027-01-31T00:00:00.000Z')).toBe(true)
      expect(approved.selections.every((v) => v.approvedAvailabilityId !== null)).toBe(true)
    })
  })

  describe('yêu cầu đổi ca đã phân công', () => {
    let firstRequestId: number

    it('chỉ áp dụng cho lịch đã duyệt và ca đã được phân công', async () => {
      const base = { month: MONTH, reason: 'Bận việc gia đình cố định' }
      await expect(availability.createChangeRequest(returningCoach.id, { ...base, oldDayOfWeek: 1, oldShiftCode: 'S1', newDayOfWeek: 1, newShiftCode: 'S5' })).rejects.toMatchObject({ code: 'SUBMISSION_NOT_APPROVED' })
      await expect(availability.createChangeRequest(coach.id, { ...base, oldDayOfWeek: 3, oldShiftCode: 'S1', newDayOfWeek: 3, newShiftCode: 'S5' })).rejects.toMatchObject({ code: 'SHIFT_NOT_ASSIGNED' })
      await expect(availability.createChangeRequest(coach.id, { ...base, oldDayOfWeek: 1, oldShiftCode: 'S1', newDayOfWeek: 1, newShiftCode: 'S2' })).rejects.toMatchObject({ code: 'REPLACEMENT_ALREADY_SELECTED' })
    })

    it('tạo yêu cầu, chặn yêu cầu trùng đang chờ, từ chối được', async () => {
      const input = { month: MONTH, reason: 'Bận việc gia đình cố định', oldDayOfWeek: 1, oldShiftCode: 'S1', newDayOfWeek: 1, newShiftCode: 'S5' }
      firstRequestId = (await availability.createChangeRequest(coach.id, input)).id
      expect(await prisma.notification.count({ where: { userId: manager.id, title: 'Yêu cầu đổi ca availability' } })).toBe(1)
      await expect(availability.createChangeRequest(coach.id, input)).rejects.toMatchObject({ code: 'CHANGE_REQUEST_PENDING' })
      expect((await availability.listMyChangeRequests(coach.id)).map((v) => v.id)).toEqual([firstRequestId])
      expect((await availability.listChangeRequests({ status: 'SUBMITTED' })).map((v) => v.id)).toEqual([firstRequestId])

      const rejected = await availability.reviewChangeRequest(firstRequestId, manager.id, { decision: 'REJECT', reason: 'Không có HLV thay' })
      expect(rejected).toMatchObject({ status: 'REJECTED', rejectionReason: 'Không có HLV thay' })
      await expect(availability.reviewChangeRequest(firstRequestId, manager.id, { decision: 'APPROVE' })).rejects.toMatchObject({ code: 'CHANGE_REQUEST_PROCESSED' })
      await expect(availability.reviewChangeRequest(999_999, manager.id, { decision: 'APPROVE' })).rejects.toMatchObject({ status: 404 })
    })

    it('duyệt đổi ca lớp nhóm: dời buổi học, ghi lịch sử thay đổi, cập nhật lịch rảnh', async () => {
      const request = await availability.createChangeRequest(coach.id, { month: MONTH, reason: 'Chuyển sang dạy buổi chiều', oldDayOfWeek: 1, oldShiftCode: 'S1', newDayOfWeek: 1, newShiftCode: 'S5' })
      const approved = await availability.reviewChangeRequest(request.id, manager.id, { decision: 'APPROVE' })
      expect(approved.affectedSummary).toEqual({ movedGroupSessions: 1, movedPrivateOccurrences: 0, unchangedWithinSevenDays: 0 })

      const session = await prisma.classSession.findUniqueOrThrow({ where: { id: sessionId } })
      expect(session.startsAt).toEqual(vn('2027-01-04', '15:30'))
      expect(session.endsAt).toEqual(vn('2027-01-04', '17:00'))
      expect(await prisma.scheduleChange.count({ where: { classSessionId: sessionId, changedById: manager.id } })).toBe(1)

      const submission = await availability.getSubmission(submissionId)
      expect(keys(submission.selections)).toContain('1:S5')
      expect(keys(submission.selections)).not.toContain('1:S1')
      expect(await prisma.coachAvailability.count({ where: { coachId: coach.id } })).toBe(20)
    })

    it('duyệt đổi ca 1-1: dời mọi buổi trong tháng bằng ngoại lệ lịch', async () => {
      const request = await availability.createChangeRequest(coach.id, { month: MONTH, reason: 'Học viên muốn tập tối', oldDayOfWeek: 2, oldShiftCode: 'S2', newDayOfWeek: 2, newShiftCode: 'S6' })
      const approved = await availability.reviewChangeRequest(request.id, manager.id, { decision: 'APPROVE' })
      // Các thứ Ba của tháng 01/2027: 05, 12, 19, 26
      expect(approved.affectedSummary).toEqual({ movedGroupSessions: 0, movedPrivateOccurrences: 4, unchangedWithinSevenDays: 0 })
      const exceptions = await prisma.privateCourseScheduleException.findMany({ where: { scheduleId: privateScheduleId }, orderBy: { sessionDate: 'asc' } })
      expect(exceptions.map((v) => [v.sessionDate.toISOString().slice(0, 10), v.action, v.rescheduledStartsAt?.toISOString()])).toEqual(
        ['05', '12', '19', '26'].map((d) => [`2027-01-${d}`, 'RESCHEDULED', vn(`2027-01-${d}`, '17:30').toISOString()]),
      )
    })
  })
})
