import bcrypt from 'bcryptjs'
import request from 'supertest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'

// E2E: tài khoản thật (mật khẩu băm bcrypt) và lấy token qua API đăng nhập,
// không ký token trực tiếp như integration test.
export const E2E_PASSWORD = 'E2ePass@123'
type RoleName = 'CENTER_MANAGER' | 'COACH' | 'MEMBER' | 'RECEPTIONIST'

let sequence = 0
let passwordHash: string | undefined

export type E2EUser = { id: number; email: string; auth: string; role: RoleName }

export async function createAccount(role: RoleName): Promise<E2EUser> {
  sequence += 1
  passwordHash ??= await bcrypt.hash(E2E_PASSWORD, 4)
  await prisma.role.createMany({ data: [{ name: role }], skipDuplicates: true })
  const roleRow = await prisma.role.findUniqueOrThrow({ where: { name: role } })
  const email = `e2e-${role.toLowerCase()}-${sequence}-${Date.now().toString(36)}@test.local`
  const user = await prisma.user.create({
    data: {
      email,
      displayName: `E2E ${role} ${sequence}`,
      passwordHash,
      emailVerifiedAt: new Date(),
      roleId: roleRow.id,
      ...(role === 'MEMBER' ? { member: { create: { memberCode: `MEM-E2E-${sequence}` } } } : {}),
      ...(role === 'COACH' ? { coach: { create: { coachCode: `COA-E2E-${sequence}` } } } : {}),
    },
  })
  const login = await request(app).post('/api/auth/login').send({ identifier: email, password: E2E_PASSWORD })
  if (login.status !== 200) throw new Error(`Đăng nhập E2E thất bại (${login.status}): ${JSON.stringify(login.body)}`)
  return { id: user.id, email, role, auth: `Bearer ${login.body.accessToken as string}` }
}
