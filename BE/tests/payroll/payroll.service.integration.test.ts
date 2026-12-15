import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '../../src/lib/prisma.js'
import * as payroll from '../../src/modules/payroll/payroll.service.js'
import { hasTestDatabase } from '../support/test-database.js'
import {
  createCoach, createEnrollment, createGroupClass, createManager, createMember, createPrivateCourse, createReceptionist,
  createRegistration, createRoom, createSport, resetDatabase,
} from '../training/fixtures.js'

// Kỳ lương tháng 10/2026 (giờ Việt Nam). "now" truyền vào buildPeriod để test không phụ thuộc ngày chạy.
const MONTH = '2026-10'
const NOW = new Date('2026-12-15T03:00:00Z')
// Giờ Việt Nam → UTC: trừ 7 tiếng
const vn = (date: string, time: string) => new Date(new Date(`${date}T${time}:00Z`).getTime() - 7 * 3_600_000)
const time = (value: string) => new Date(`1970-01-01T${value}:00Z`)
const day = (value: string) => new Date(`${value}T00:00:00Z`)

describe.skipIf(!hasTestDatabase)('Bảng lương: cấu hình, lập, duyệt và phiếu lương', () => {
  let manager: Awaited<ReturnType<typeof createManager>>
  let coach: Awaited<ReturnType<typeof createCoach>>
  let idleCoach: Awaited<ReturnType<typeof createCoach>>
  let receptionist: Awaited<ReturnType<typeof createReceptionist>>
  let member: Awaited<ReturnType<typeof createMember>>
  let pendingSessionId: number
  let registrationId: number
  let unmarkedScheduleId: number

  beforeAll(async () => {
    await resetDatabase()
    manager = await createManager()
    coach = await createCoach()
    idleCoach = await createCoach()
    receptionist = await createReceptionist()
    member = await createMember()

    // Lễ tân nhận việc sau kỳ lương → không có trong bảng lương tháng 10
    const lateHire = await createReceptionist()
    await prisma.receptionist.create({ data: { userId: lateHire.id, staffCode: `LT-${lateHire.id}`, hiredAt: day('2026-11-05') } })

    const sport = await createSport()
    const room = await createRoom()
    const groupClass = await createGroupClass({ sportId: sport.id, coachId: coach.id })
    registrationId = (await createRegistration({ memberId: member.id, classId: groupClass.id })).id
    const session = (date: string, status: 'COMPLETED' | 'SCHEDULED' | 'CANCELLED') => prisma.classSession.create({ data: { classId: groupClass.id, roomId: room.id, startsAt: vn(date, '07:00'), endsAt: vn(date, '08:30'), status } })
    const done = await session('2026-10-05', 'COMPLETED')
    await prisma.sessionAttendance.create({ data: { registrationId, classSessionId: done.id, status: 'PRESENT', markedById: coach.id } })
    pendingSessionId = (await session('2026-10-12', 'SCHEDULED')).id // đã qua nhưng chưa điểm danh
    await session('2026-10-19', 'CANCELLED') // buổi hủy không tính công
    await session('2026-11-02', 'COMPLETED') // ngoài kỳ

    // Hai buổi 1-1 thứ Tư (07/10 lúc 9h và 14/10 lúc 10h30): một buổi đã xác nhận, một buổi chưa điểm danh
    const course = await createPrivateCourse({ sportId: sport.id })
    const enrollment = await createEnrollment({ memberId: member.id, coachId: coach.id, privateCourseId: course.id })
    const schedule = (date: string, start: string, end: string) => prisma.privateCourseSchedule.create({ data: { enrollmentId: enrollment.id, roomId: room.id, dayOfWeek: 3, startTime: time(start), endTime: time(end), effectiveFrom: day(date), effectiveTo: day(date) } })
    const confirmed = await schedule('2026-10-07', '09:00', '10:00')
    await prisma.privateCourseAttendance.create({ data: { scheduleId: confirmed.id, sessionDate: day('2026-10-07'), startsAt: vn('2026-10-07', '09:00'), endsAt: vn('2026-10-07', '10:00'), markedById: coach.id, status: 'CONFIRMED' } })
    unmarkedScheduleId = (await schedule('2026-10-14', '10:30', '11:30')).id

    // 4 ca lễ tân trong tháng: 3 ca chấm công đủ, 1 ca không vào làm
    for (const [date, clocked] of [['2026-10-01', true], ['2026-10-02', true], ['2026-10-03', true], ['2026-10-04', false]] as const) {
      await prisma.staffShift.create({ data: { staffId: receptionist.id, createdById: manager.id, startsAt: vn(date, '08:00'), endsAt: vn(date, '12:00'), ...(clocked ? { clockInAt: vn(date, '08:00'), clockOutAt: vn(date, '12:00') } : {}) } })
    }
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  describe('lương cơ bản', () => {
    it('chỉ cấu hình được cho HLV hoặc lễ tân', async () => {
      await expect(payroll.setCompensation(member.id, { baseSalary: 1, effectiveFromMonth: '2026-01' }, manager.id)).rejects.toMatchObject({ status: 404, code: 'STAFF_NOT_FOUND' })
      await expect(payroll.listCompensation(999_999)).rejects.toMatchObject({ status: 404 })
    })

    it('cấu hình mới tự đóng cấu hình cũ ở tháng liền trước và ghi audit', async () => {
      await payroll.setCompensation(receptionist.id, { baseSalary: 8_000_000, effectiveFromMonth: '2026-01' }, manager.id)
      await payroll.setCompensation(receptionist.id, { baseSalary: 9_000_000, effectiveFromMonth: '2026-11' }, manager.id)
      const list = await payroll.listCompensation(receptionist.id)
      expect(list.map((v) => [v.effectiveFromMonth, v.effectiveToMonth, Number(v.baseSalary)])).toEqual([
        ['2026-11', null, 9_000_000],
        ['2026-01', '2026-10', 8_000_000],
      ])
      expect(await prisma.auditLog.count({ where: { action: 'PAYROLL_COMPENSATION_SET' } })).toBe(2)
    })

    it('từ chối khoảng hiệu lực chồng lên cấu hình tháng sau', async () => {
      await expect(payroll.setCompensation(receptionist.id, { baseSalary: 1, effectiveFromMonth: '2026-06' }, manager.id))
        .rejects.toMatchObject({ status: 409, code: 'PAYROLL_COMPENSATION_OVERLAP' })
    })

    it('lưu lại cùng tháng bắt đầu thì cập nhật, không tạo bản ghi mới', async () => {
      await payroll.setCompensation(coach.id, { baseSalary: 10_000_000, effectiveFromMonth: '2026-01' }, manager.id)
      await payroll.setCompensation(coach.id, { baseSalary: 12_000_000, effectiveFromMonth: '2026-01' }, manager.id)
      const list = await payroll.listCompensation(coach.id)
      expect(list).toHaveLength(1)
      expect(Number(list[0]!.baseSalary)).toBe(12_000_000)
    })
  })

  describe('khoản phụ cấp/khấu trừ định kỳ', () => {
    it('tạo, liệt kê và chặn sửa sai khoảng tháng', async () => {
      const allowance = await payroll.createRecurringItem(receptionist.id, { name: 'Phụ cấp ăn trưa', kind: 'ALLOWANCE', amount: 300_000, effectiveFromMonth: '2026-01', isActive: true }, manager.id)
      // Khoản khấu trừ chỉ có hiệu lực từ tháng 11 → không tính vào tháng 10
      await payroll.createRecurringItem(receptionist.id, { name: 'Đồng phục', kind: 'DEDUCTION', amount: 100_000, effectiveFromMonth: '2026-11', isActive: true }, manager.id)
      expect(await payroll.listRecurringItems(receptionist.id)).toHaveLength(2)
      await expect(payroll.updateRecurringItem(allowance.id, { effectiveToMonth: '2025-12' }, manager.id)).rejects.toMatchObject({ status: 400, code: 'INVALID_EFFECTIVE_MONTH' })
      await expect(payroll.updateRecurringItem(999_999, { amount: 1 }, manager.id)).rejects.toMatchObject({ status: 404 })
      const updated = await payroll.updateRecurringItem(allowance.id, { amount: 400_000 }, manager.id)
      expect(Number(updated.amount)).toBe(400_000)
    })
  })

  describe('lập và duyệt kỳ lương', () => {
    it('không lập lương cho tháng chưa kết thúc và báo 404 khi chưa có kỳ', async () => {
      await expect(payroll.buildPeriod('2026-12', manager.id, NOW)).rejects.toMatchObject({ status: 409, code: 'PAYROLL_MONTH_NOT_FINISHED' })
      await expect(payroll.getPeriod(MONTH)).rejects.toMatchObject({ status: 404, code: 'PAYROLL_PERIOD_NOT_FOUND' })
    })

    it('tính công và đánh dấu mục cần kiểm tra', async () => {
      const period = await payroll.buildPeriod(MONTH, manager.id, NOW)
      expect(period.status).toBe('DRAFT')
      const byStaff = new Map(period.entries.map((entry) => [entry.staffId, entry]))
      expect([...byStaff.keys()].sort()).toEqual([coach.id, idleCoach.id, receptionist.id].sort())

      // Lễ tân: 4 ca, vắng 1 → trừ 1/4 lương; phụ cấp 400k; khoản khấu trừ tháng 11 chưa áp dụng
      expect(byStaff.get(receptionist.id)).toMatchObject({ role: 'RECEPTIONIST', scheduledUnits: 4, absentUnits: 1, reviewIssues: [] })
      expect(Number(byStaff.get(receptionist.id)!.absenceDeduction)).toBe(2_000_000)
      expect(Number(byStaff.get(receptionist.id)!.allowanceTotal)).toBe(400_000)
      expect(Number(byStaff.get(receptionist.id)!.deductionTotal)).toBe(0)
      expect(Number(byStaff.get(receptionist.id)!.netAmount)).toBe(6_400_000)

      // HLV: 2 buổi nhóm (bỏ buổi hủy và buổi tháng 11) + 2 buổi 1-1
      const coachEntry = byStaff.get(coach.id)!
      expect(coachEntry.scheduledUnits).toBe(4)
      expect(coachEntry.reviewIssues).toEqual([
        `Buổi nhóm #${pendingSessionId} chưa hoàn tất điểm danh`,
        expect.stringMatching(new RegExp(`^Buổi 1-1 lịch #${unmarkedScheduleId} .*chưa điểm danh$`)),
      ])
      expect(byStaff.get(idleCoach.id)!.reviewIssues).toEqual(['Chưa cấu hình lương cơ bản'])
      expect(await prisma.auditLog.count({ where: { action: 'PAYROLL_PERIOD_BUILT' } })).toBe(1)
    })

    it('không duyệt khi còn mục cần kiểm tra', async () => {
      await expect(payroll.approvePeriod(MONTH, manager.id)).rejects.toMatchObject({ status: 409, code: 'PAYROLL_REVIEW_REQUIRED' })
    })

    it('tính lại sau khi bổ sung dữ liệu: hết mục cần kiểm tra, không nhân đôi dòng lương', async () => {
      await prisma.classSession.update({ where: { id: pendingSessionId }, data: { status: 'COMPLETED' } })
      await prisma.sessionAttendance.create({ data: { registrationId, classSessionId: pendingSessionId, status: 'PRESENT', markedById: coach.id } })
      await prisma.privateCourseAttendance.create({ data: { scheduleId: unmarkedScheduleId, sessionDate: day('2026-10-14'), startsAt: vn('2026-10-14', '10:30'), endsAt: vn('2026-10-14', '11:30'), markedById: coach.id, status: 'CONFIRMED' } })
      await payroll.setCompensation(idleCoach.id, { baseSalary: 5_000_000, effectiveFromMonth: '2026-10' }, manager.id)

      const period = await payroll.buildPeriod(MONTH, manager.id, NOW)
      expect(period.entries).toHaveLength(3)
      expect(period.entries.every((entry) => (entry.reviewIssues as string[]).length === 0)).toBe(true)
      const coachEntry = period.entries.find((entry) => entry.staffId === coach.id)!
      expect(Number(coachEntry.netAmount)).toBe(12_000_000)
      expect(Number(period.entries.find((entry) => entry.staffId === idleCoach.id)!.netAmount)).toBe(5_000_000)
    })

    it('duyệt rồi thì khóa: không tính lại, không duyệt lần hai', async () => {
      const approved = await payroll.approvePeriod(MONTH, manager.id)
      expect(approved).toMatchObject({ status: 'APPROVED', approvedById: manager.id })
      await expect(payroll.buildPeriod(MONTH, manager.id, NOW)).rejects.toMatchObject({ status: 409, code: 'PAYROLL_APPROVED' })
      await expect(payroll.approvePeriod(MONTH, manager.id)).rejects.toMatchObject({ status: 409, code: 'PAYROLL_NOT_DRAFT' })
      await expect(payroll.approvePeriod('2026-09', manager.id)).rejects.toMatchObject({ code: 'PAYROLL_NOT_DRAFT' })
    })

    it('liệt kê kỳ lương và xem chi tiết', async () => {
      const periods = await payroll.listPeriods()
      expect(periods.map((p) => [p.month, p._count.entries])).toEqual([[MONTH, 3]])
      const detail = await payroll.getPeriod(MONTH)
      expect(detail.entries.map((entry) => entry.staffName)).toEqual([...detail.entries.map((entry) => entry.staffName)].sort())
    })
  })

  describe('phiếu lương của nhân sự', () => {
    it('chỉ thấy phiếu của kỳ đã duyệt', async () => {
      const slips = await payroll.ownPayslips(receptionist.id)
      expect(slips.map((slip) => [slip.period.month, Number(slip.netAmount)])).toEqual([[MONTH, 6_400_000]])
      await expect(payroll.ownPayslip(receptionist.id, MONTH)).resolves.toMatchObject({ staffId: receptionist.id })
      await expect(payroll.ownPayslip(receptionist.id, '2026-09')).rejects.toMatchObject({ status: 404, code: 'PAYSLIP_NOT_FOUND' })
      expect(await payroll.ownPayslips(member.id)).toEqual([])
    })
  })
})
