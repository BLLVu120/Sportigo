import bcrypt from 'bcryptjs'
import type { Prisma } from '@prisma/client'
import { HttpError } from '../../lib/http-error.js'
import type { AuthUser } from '../../middleware/auth.js'
import { resendVerification } from '../auth/auth.service.js'
import { isUniqueViolation } from './users.repository.js'
import {
  createStaff as insertStaff,
  findUserByEmailOrPhone,
  searchStaff,
  type StaffRow,
} from './staff.repository.js'
import { STAFF_ROLES, type CreateStaffInput, type ListStaffQuery } from './staff.schema.js'
import { KeyedReadCache } from '../../lib/read-cache.js'
import { invalidateUserListCache } from './user-admin.service.js'

type StaffListResult = { items: ReturnType<typeof toStaff>[]; page: number; pageSize: number; total: number }
const staffListCache = new KeyedReadCache<StaffListResult>(30_000)

function invalidateStaffListCache() {
  staffListCache.invalidate()
}

const toDateOnly = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : null)
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`)


function toStaff(user: StaffRow) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    role: user.role.name,
    status: user.status,
    emailVerified: user.emailVerifiedAt !== null,
    // note: Coach dùng coachCode, Receptionist dùng staffCode; FE chỉ thấy một cột "staffCode"
    staffCode: user.coach?.coachCode ?? user.receptionist?.staffCode ?? null,
    hiredAt: toDateOnly(user.coach?.hiredAt ?? user.receptionist?.hiredAt),
    bio: user.coach?.bio ?? null,
    coachStatus: user.coach?.status ?? null,
    createdAt: user.createdAt,
  }
}

function duplicateAccount(found: { email: string; phone: string | null }, email?: string) {
  const field = found.email === email ? 'email' : 'phone'
  return new HttpError(409, (field === 'email' ? 'Email' : 'Số điện thoại') + ' đã được sử dụng', 'ACCOUNT_EXISTS', { field })
}


// FR-07
export async function listStaff(query: ListStaffQuery) {
  const key = JSON.stringify(query)
  return staffListCache.get(key, async () => {
    const contains = { contains: query.q ?? '', mode: 'insensitive' as const }
    const where: Prisma.UserWhereInput = {
      role: { name: query.role ? query.role : { in: [...STAFF_ROLES] } },
      ...(query.q
        ? {
            OR: [
              { displayName: contains },
              { email: contains },
              { phone: { contains: query.q } },
              { coach: { coachCode: contains } },
              { receptionist: { staffCode: contains } },
            ],
          }
        : {}),
    }
    const [rows, total] = await searchStaff(where, (query.page - 1) * query.pageSize, query.pageSize)
    return { items: rows.map(toStaff), page: query.page, pageSize: query.pageSize, total }
  })
}

// FR-07
export async function createStaff(actor: AuthUser, input: CreateStaffInput, ipAddress?: string) {
  if (input.role === 'RECEPTIONIST' && input.bio !== undefined) {
    throw new HttpError(400, 'Trường không áp dụng cho Receptionist', 'FIELD_NOT_ALLOWED', { fields: ['bio'] })
  }
  const existing = await findUserByEmailOrPhone(input.email, input.phone)
  if (existing) throw duplicateAccount(existing, input.email)
  let created: StaffRow
  try {
    created = await insertStaff(
      {
        role: input.role,
        displayName: input.displayName,
        email: input.email,
        phone: input.phone,
        passwordHash: await bcrypt.hash(input.password, 12),
        avatarUrl: input.avatarUrl ?? null,
        hiredAt: input.hiredAt ? toDate(input.hiredAt) : null,
        bio: input.bio ?? null,
      },
      actor.id,
      ipAddress,
    )
  } catch (error) {
    // note: 2 Manager tạo cùng lúc vượt qua pre-check → unique của DB chặn, trả 409 thay vì 500
    if (isUniqueViolation(error)) throw new HttpError(409, 'Email, số điện thoại hoặc mã nhân sự đã tồn tại', 'ACCOUNT_EXISTS')
    throw error
  }

  // note: gửi OTP xác minh bằng luồng sẵn có của auth; lỗi gửi mail không làm hỏng tài khoản đã tạo
  let emailSent = true
  try {
    await resendVerification(created.email)
  } catch (error) {
    console.error('Verification email could not be delivered after staff creation', error)
    emailSent = false
  }
  invalidateStaffListCache()
  invalidateUserListCache()
  return { ...toStaff(created), emailSent }
}

