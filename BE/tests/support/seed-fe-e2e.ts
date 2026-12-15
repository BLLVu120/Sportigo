// Dữ liệu cho E2E FE (Playwright). Chạy bằng: DATABASE_URL=<db test> tsx tests/support/seed-fe-e2e.ts
// Xóa sạch database test rồi tạo tài khoản 4 vai trò, một lớp nhóm đang mở bán và dữ liệu vận hành
// (lớp đang dạy, khóa 1–1, ca lễ tân, gói hội viên, phụ cấp) cho các luồng của HLV, lễ tân, quản lý.
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { assertSafeTestDatabase } from './test-database.js'

export const FE_E2E_PASSWORD = 'E2ePass@123'
const DAY = 24 * 60 * 60 * 1000
const MINUTE = 60 * 1000
/** Ngày theo giờ Việt Nam, lệch n ngày so với hôm nay (cột Date) */
const vnDay = (n: number) => new Date(`${new Date(Date.now() + 7 * 60 * MINUTE + n * DAY).toISOString().slice(0, 10)}T00:00:00.000Z`)
/** Thời điểm HH:mm giờ Việt Nam của ngày lệch n */
const vnAt = (n: number, hm: string) => new Date(`${vnDay(n).toISOString().slice(0, 10)}T${hm}:00+07:00`)
/** Cột Time lưu nguyên giờ Việt Nam */
const clock = (hm: string) => new Date(`1970-01-01T${hm}:00.000Z`)

async function main() {
  const url = process.env.DATABASE_URL
  assertSafeTestDatabase(url, { productionUrl: process.env.PRODUCTION_DATABASE_URL, nodeEnv: 'test' })
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  try {
    const tables = await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`)

    const passwordHash = await bcrypt.hash(FE_E2E_PASSWORD, 4)
    const roles = ['CENTER_MANAGER', 'COACH', 'MEMBER', 'RECEPTIONIST'] as const
    await prisma.role.createMany({ data: roles.map((name) => ({ name })) })
    const roleId = async (name: (typeof roles)[number]) => (await prisma.role.findUniqueOrThrow({ where: { name } })).id
    const account = async (name: (typeof roles)[number], email: string, displayName: string, phone: string, extra = {}) =>
      prisma.user.create({ data: { email, displayName, phone, passwordHash, emailVerifiedAt: new Date(), roleId: await roleId(name), ...extra } })

    const manager = await account('CENTER_MANAGER', 'manager.e2e@test.local', 'Quản lý E2E', '0900000001')
    const receptionist = await account('RECEPTIONIST', 'reception.e2e@test.local', 'Lễ tân E2E', '0900000002', { receptionist: { create: { staffCode: 'REC-E2E' } } })
    const coach = await account('COACH', 'coach.e2e@test.local', 'HLV E2E', '0900000003', { coach: { create: { coachCode: 'COA-E2E' } } })
    await account('MEMBER', 'member.e2e@test.local', 'Hội viên E2E', '0900000004', { member: { create: { memberCode: 'MEM-E2E' } } })

    const sport = await prisma.sport.create({ data: { name: 'Bơi lội E2E' } })
    const room = await prisma.room.create({ data: { code: 'E2E-POOL', name: 'Bể bơi E2E', capacity: 20 } })
    const now = Date.now()
    const groupClass = await prisma.groupClass.create({
      data: {
        sportId: sport.id, coachId: coach.id, status: 'OPEN', name: 'Lớp bơi E2E', capacity: 10, tuitionFee: 500_000,
        registrationOpenAt: new Date(now - DAY), registrationCloseAt: new Date(now + 5 * DAY),
        startDate: new Date(now + 6 * DAY), endDate: new Date(now + 40 * DAY),
      },
    })
    await prisma.classSession.create({
      data: { classId: groupClass.id, roomId: room.id, startsAt: new Date(now + 7 * DAY), endsAt: new Date(now + 7 * DAY + 90 * 60 * 1000) },
    })

    /* ---------- Dữ liệu vận hành ---------- */
    const trainee = await account('MEMBER', 'trainee.e2e@test.local', 'Học viên E2E', '0900000005', { member: { create: { memberCode: 'TRN-E2E' } } })
    const otherCoach = await account('COACH', 'coach2.e2e@test.local', 'HLV khác E2E', '0900000006', { coach: { create: { coachCode: 'COA2-E2E' } } })
    const otherMember = await account('MEMBER', 'other.e2e@test.local', 'Hội viên khác E2E', '0900000007', { member: { create: { memberCode: 'OTH-E2E' } } })
    await prisma.coachSport.createMany({ data: [coach, otherCoach].map((c) => ({ coachId: c.id, sportId: sport.id })) })
    await prisma.coachAvailability.createMany({
      data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ coachId: coach.id, dayOfWeek, startTime: clock('06:00'), endTime: clock('22:00'), effectiveFrom: vnDay(-30) })),
    })
    const privateRoom = await prisma.room.create({ data: { code: 'E2E-PRIV', name: 'Phòng kèm E2E', capacity: 20 } })

    // Lớp đang dạy: một buổi đang diễn ra (để điểm danh) và một buổi sau 3 ngày (để xin nghỉ, xếp bù)
    const teaching = await prisma.groupClass.create({
      data: {
        sportId: sport.id, coachId: coach.id, status: 'IN_PROGRESS', name: 'Lớp đang dạy E2E', capacity: 10, tuitionFee: 500_000,
        registrationOpenAt: new Date(now - 30 * DAY), registrationCloseAt: new Date(now - 10 * DAY),
        startDate: new Date(now - 5 * DAY), endDate: new Date(now + 40 * DAY),
        registrations: { create: { memberId: trainee.id, status: 'CONFIRMED', price: 500_000 } },
      },
    })
    const runningStart = new Date(Math.max(now - 30 * MINUTE, vnAt(0, '00:00').getTime()))
    const runningEnd = new Date(Math.min(now + 60 * MINUTE, vnAt(0, '23:59').getTime()))
    await prisma.classSession.createMany({
      data: [
        { classId: teaching.id, roomId: room.id, startsAt: runningStart, endsAt: runningEnd },
        { classId: teaching.id, roomId: room.id, startsAt: vnAt(3, '09:00'), endsAt: vnAt(3, '10:30') },
      ],
    })

    const course = (name: string, assigned: number) => prisma.privateCourse.create({
      data: { sportId: sport.id, name, totalSessions: 4, sessionDurationMinutes: 60, validityDays: 60, price: 2_000_000, status: 'ACTIVE', coaches: { create: { coachId: assigned } } },
    })
    await course('Khóa 1–1 E2E', coach.id)
    const enroll = (memberId: number, coachId: number, privateCourseId: number, day: number, start: string, end: string) => prisma.privateCourseEnrollment.create({
      data: {
        memberId, coachId, privateCourseId, status: 'ACTIVE', purchasedSessions: 4, remainingSessions: 4, purchasedPrice: 2_000_000, startDate: vnDay(-5), expiryDate: vnDay(55),
        schedules: { create: { roomId: privateRoom.id, dayOfWeek: vnDay(day).getUTCDay(), startTime: clock(start), endTime: clock(end), effectiveFrom: vnDay(-5), effectiveTo: vnDay(30) } },
      },
    })
    // Buổi hôm qua chưa ghi nhận
    await enroll(trainee.id, coach.id, (await course('Khóa kèm đang dạy E2E', coach.id)).id, -1, '07:00', '08:00')
    // Giữ "Phòng kèm E2E" lúc 13:00 đúng ngày gợi ý xếp bù (buổi gốc + 7 ngày)
    await enroll(otherMember.id, otherCoach.id, (await course('Khóa của HLV khác E2E', otherCoach.id)).id, 10, '13:00', '14:30')

    await prisma.membershipPlan.create({ data: { name: 'Gói 1 tháng E2E', durationMonths: 1, price: 400_000, status: 'ACTIVE' } })
    await prisma.staffShift.create({
      data: { staffId: receptionist.id, createdById: manager.id, startsAt: runningStart, endsAt: new Date(Math.min(now + 240 * MINUTE, vnAt(0, '23:59').getTime())) },
    })
    await prisma.payrollRecurringItem.create({ data: { staffId: coach.id, name: 'Phụ cấp xăng xe E2E', kind: 'ALLOWANCE', amount: 300_000, effectiveFromMonth: '2026-01' } })
    console.log('[seed-fe-e2e] xong')
  } finally {
    await prisma.$disconnect()
  }
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
