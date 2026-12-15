import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import * as payroll from '../../src/modules/payroll/payroll.service.js'
import { time } from '../support/center-dates.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createCoach, createEnrollment, createGroupClass, createManager, createMember, createPrivateCourse, createReceptionist, createRegistration, createRoom, createSport, resetDatabase } from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createMember>>
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const vn = (date: string, clock: string) => new Date(`${date}T${clock}:00+07:00`)
const dateOnly = (value: string) => new Date(`${value}T00:00:00Z`)

describe.skipIf(!hasTestDatabase)('API bảng lương', () => {
  let manager: User
  let coach: User
  let receptionist: User
  const call = (user: User, method: 'get' | 'post' | 'put' | 'patch', path: string, body?: object) => request(app)[method](`/api/payroll${path}`).set('Authorization', user.auth).send(body)

  beforeEach(async () => {
    await resetDatabase()
    manager = await createManager()
    coach = await createCoach()
    receptionist = await createReceptionist()
  })
  afterAll(() => prisma.$disconnect())

  it('quản lý cấu hình lương, lập, duyệt, xuất Excel; nhân sự xem phiếu của mình', async () => {
    const base = { baseSalary: 9_000_000, effectiveFromMonth: '2026-01' }
    expect((await call(manager, 'put', `/compensations/${coach.id}`, { ...base, effectiveToMonth: '2025-12' })).status).toBe(400)
    expect((await call(manager, 'put', `/compensations/${coach.id}`, base)).status).toBe(200)
    expect((await call(manager, 'get', `/compensations/${coach.id}`)).body).toHaveLength(1)
    const item = { name: 'Phụ cấp xăng', kind: 'ALLOWANCE', amount: 200_000, effectiveFromMonth: '2026-01' }
    expect((await call(manager, 'post', `/recurring-items/${coach.id}`, { ...item, effectiveToMonth: '2025-01' })).status).toBe(400)
    expect((await call(manager, 'post', `/recurring-items/${coach.id}`, item)).status).toBe(201)
    expect((await call(manager, 'get', `/recurring-items/${coach.id}`)).body).toHaveLength(1)

    // Chỉ lập cho HLV để không vướng mục "chưa có ca lễ tân"
    await prisma.user.update({ where: { id: receptionist.id }, data: { deletedAt: new Date() } })
    const month = '2026-09'
    expect((await call(manager, 'post', `/periods/${month}/build`)).body).toMatchObject({ status: 'DRAFT', entries: [{ staffId: coach.id }] })
    expect((await call(manager, 'post', '/periods/2026-13/build')).status).toBe(400)
    expect((await call(manager, 'post', `/periods/${month}/approve`)).body.status).toBe('APPROVED')
    expect((await call(manager, 'get', '/periods')).body).toHaveLength(1)
    expect((await call(manager, 'get', `/periods/${month}`)).body.entries).toHaveLength(1)
    const file = await call(manager, 'get', `/periods/${month}/export`)
    expect(file.headers['content-type']).toContain(XLSX)
    expect(file.headers['content-disposition']).toContain(`Sportigo_Payroll_${month}.xlsx`)

    expect(Number((await call(coach, 'get', `/me/payslips/${month}`)).body.netAmount)).toBe(9_200_000)
  })

  it('sửa một khoản phụ cấp định kỳ', async () => {
    const item = await payroll.createRecurringItem(coach.id, { name: 'Phụ cấp xăng', kind: 'ALLOWANCE', amount: 200_000, effectiveFromMonth: '2026-01', isActive: true }, manager.id)
    const patch = (body: object, id: number | string = item.id) => call(manager, 'patch', `/recurring-items/${id}`, body)
    expect((await patch({ isActive: false })).body).toMatchObject({ isActive: false, name: 'Phụ cấp xăng' })
    const updated = await patch({ amount: 300_000 })
    expect(updated.status).toBe(200)
    expect(Number(updated.body.amount)).toBe(300_000)
    expect(updated.body.isActive).toBe(false) // sửa số tiền không tự bật lại khoản đã tắt
    expect((await patch({ effectiveToMonth: '2025-12' })).body.code).toBe('INVALID_EFFECTIVE_MONTH')
    expect((await patch({ amount: -1 })).status).toBe(400)
    expect((await patch({}, 'abc')).status).toBe(400)
  })

  it('ID nhân sự không hợp lệ bị từ chối bằng lỗi 400', async () => {
    expect((await call(manager, 'get', '/compensations/abc')).status).toBe(400)
  })

  it('hiệu suất: HLV và lễ tân chỉ thấy dòng của mình, quản lý xuất Excel', async () => {
    const range = '?from=2026-09-01&to=2026-09-30'
    expect((await call(coach, 'get', `/me/performance${range}`)).body).toMatchObject({ from: '2026-09-01', to: '2026-09-30', performance: { id: coach.id } })
    expect((await call(receptionist, 'get', `/me/performance${range}`)).body.performance.id).toBe(receptionist.id)
    const file = await call(manager, 'get', `/performance/export${range}`)
    expect(file.headers['content-type']).toContain(XLSX)
    expect(file.headers['content-disposition']).toContain('Sportigo_Performance_report.xlsx')
    expect((await call(manager, 'get', '/performance/export?from=2026-09-30&to=2026-09-01')).status).toBe(400)
  })

  describe('bù công cho buổi dạy bù', () => {
    let groupAbsenceId: number
    const build = async (month: string) => (await payroll.buildPeriod(month, manager.id, new Date('2026-12-15T03:00:00Z'))).entries.find((entry) => entry.staffId === coach.id)!

    /** Nghỉ 1 buổi nhóm và 1 buổi 1-1 trong `absent`, dạy bù cả hai trong `makeup` */
    async function scenario(absent: string, makeup: string) {
      const sportId = (await createSport()).id
      const roomId = (await createRoom()).id
      const member = await createMember()
      await payroll.setCompensation(coach.id, { baseSalary: 8_000_000, effectiveFromMonth: '2026-01' }, manager.id)
      await prisma.user.update({ where: { id: receptionist.id }, data: { deletedAt: new Date() } })
      const classId = (await createGroupClass({ sportId, coachId: coach.id })).id
      const registrationId = (await createRegistration({ memberId: member.id, classId })).id
      const session = async (date: string, status: 'CANCELLED' | 'COMPLETED') => {
        const row = await prisma.classSession.create({ data: { classId, roomId, startsAt: vn(date, '07:00'), endsAt: vn(date, '08:30'), status } })
        if (status === 'COMPLETED') await prisma.sessionAttendance.create({ data: { registrationId, classSessionId: row.id, status: 'PRESENT', markedById: coach.id } })
        return row.id
      }
      groupAbsenceId = (await prisma.coachAbsenceRequest.create({ data: { sessionId: await session(absent, 'CANCELLED'), coachId: coach.id, reason: 'Ốm', status: 'APPROVED', makeupSessionId: await session(makeup, 'COMPLETED') } })).id
      // Thêm 2 buổi dạy bình thường ở tháng nghỉ: 4 đơn vị công, vắng 2
      await session(`${absent.slice(0, 8)}20`, 'COMPLETED')
      await session(`${absent.slice(0, 8)}21`, 'COMPLETED')

      const enrollment = await createEnrollment({ memberId: member.id, coachId: coach.id, privateCourseId: (await createPrivateCourse({ sportId })).id })
      const absentDate = dateOnly(absent)
      const schedule = await prisma.privateCourseSchedule.create({ data: { enrollmentId: enrollment.id, roomId, dayOfWeek: absentDate.getUTCDay(), startTime: time('15:00'), endTime: time('16:00'), effectiveFrom: absentDate, effectiveTo: absentDate } })
      await prisma.privateCoachAbsenceRequest.create({ data: { scheduleId: schedule.id, sessionDate: absentDate, coachId: coach.id, reason: 'Ốm', status: 'APPROVED', originalStartsAt: vn(absent, '15:00'), originalEndsAt: vn(absent, '16:00'), makeupStartsAt: vn(makeup, '15:00'), makeupEndsAt: vn(makeup, '16:00') } })
      await prisma.privateCourseScheduleException.create({ data: { scheduleId: schedule.id, sessionDate: absentDate, action: 'RESCHEDULED', rescheduledStartsAt: vn(makeup, '15:00'), rescheduledEndsAt: vn(makeup, '16:00'), newCoachId: coach.id, newRoomId: roomId, reason: 'Bù' } })
      await prisma.privateCourseAttendance.create({ data: { scheduleId: schedule.id, sessionDate: absentDate, startsAt: vn(makeup, '15:00'), endsAt: vn(makeup, '16:00'), markedById: coach.id, status: 'CONFIRMED' } })
    }

    it('bù trong cùng tháng: cộng lại đúng đơn giá công của tháng đó', async () => {
      await scenario('2026-10-05', '2026-10-08')
      const entry = await build('2026-10')
      expect(entry.absentUnits).toBe(2)
      const unit = 8_000_000 / entry.scheduledUnits
      expect(Math.abs(Number(entry.makeupCredit) - 2 * unit)).toBeLessThanOrEqual(2)
      await payroll.approvePeriod('2026-10', manager.id)
      expect(await prisma.payrollMakeupCredit.count()).toBe(2)
    })

    it('bù sang tháng sau: phải duyệt lương tháng gốc trước, rồi hoàn đúng khoản đã trừ', async () => {
      await scenario('2026-10-29', '2026-11-03')
      const blocked = await build('2026-11')
      expect(blocked.reviewIssues).toContain(`Buổi bù #${groupAbsenceId} chưa có bảng lương kỳ gốc đã duyệt`)
      expect(Number(blocked.makeupCredit)).toBe(0)

      const october = await build('2026-10')
      expect(october.reviewIssues).toEqual([])
      await payroll.approvePeriod('2026-10', manager.id)
      const november = await build('2026-11')
      expect(november.reviewIssues).toEqual([])
      expect(Number(november.makeupCredit)).toBe(Number(october.absenceDeduction))
    })
  })
})
