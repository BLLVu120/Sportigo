// Dữ liệu cho E2E FE (Playwright). Chạy bằng: DATABASE_URL=<db test> tsx tests/support/seed-fe-e2e.ts
// Xóa sạch database test rồi tạo tài khoản 4 vai trò + một lớp nhóm đang mở bán.
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { assertSafeTestDatabase } from './test-database.js'

export const FE_E2E_PASSWORD = 'E2ePass@123'
const DAY = 24 * 60 * 60 * 1000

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

    await account('CENTER_MANAGER', 'manager.e2e@test.local', 'Quản lý E2E', '0900000001')
    await account('RECEPTIONIST', 'reception.e2e@test.local', 'Lễ tân E2E', '0900000002', { receptionist: { create: { staffCode: 'REC-E2E' } } })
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
    console.log('[seed-fe-e2e] xong')
  } finally {
    await prisma.$disconnect()
  }
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
