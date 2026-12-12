import { strongPasswordSchema } from '../../lib/password.js'
import { z } from 'zod'

// FR-07: Manager chỉ tạo được 2 loại nhân sự này; Manager mới không tạo qua API
export const STAFF_ROLES = ['COACH', 'RECEPTIONIST'] as const

const phoneSchema = z.string().trim().regex(/^(0|\+84)[0-9]{9,10}$/, 'Số điện thoại không hợp lệ')

const hiredAtSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải theo định dạng YYYY-MM-DD')
  .refine((value) => new Date(`${value}T00:00:00.000Z`).toISOString().startsWith(value), 'Ngày không hợp lệ')

export const listStaffSchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    role: z.enum(STAFF_ROLES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()

export type ListStaffQuery = z.infer<typeof listStaffSchema>

export const createStaffSchema = z
  .object({
    role: z.enum(STAFF_ROLES),
    displayName: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email(),
    phone: phoneSchema,
    // note: mật khẩu ban đầu do Manager đặt, nhân sự tự đổi lại bằng FR-62 sau khi xác minh email
    password: strongPasswordSchema,
    avatarUrl: z.string().url().nullable().optional(),
    hiredAt: hiredAtSchema.optional(),
    bio: z.string().trim().max(1000).optional(),
  })
  .strict()

export type CreateStaffInput = z.infer<typeof createStaffSchema>

