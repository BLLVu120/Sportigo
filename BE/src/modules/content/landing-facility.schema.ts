import { z } from 'zod'

// Kiểm tra đầu vào cơ sở vật chất trên trang chủ
// note: chuỗi rỗng từ form được coi là "không có", để quản lý xóa được mô tả hoặc ảnh
const optionalText = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || null)

const name = z.string().trim().min(1, 'Nhập tên cơ sở vật chất').max(160)
const sortOrder = z.number().int().min(0).max(9999)

export const idParamSchema = z.object({ id: z.coerce.number().int().positive() })

export const createLandingFacilitySchema = z.object({
  name,
  description: optionalText(300),
  imageUrl: optionalText(2000),
  sortOrder: sortOrder.default(0),
  isActive: z.boolean().default(true),
})

// note: không dùng .partial(): zod 4 vẫn điền giá trị mặc định, làm một lần sửa nhỏ ghi đè sortOrder/isActive
export const updateLandingFacilitySchema = z.object({
  name: name.optional(),
  description: optionalText(300).optional(),
  imageUrl: optionalText(2000).optional(),
  sortOrder: sortOrder.optional(),
  isActive: z.boolean().optional(),
})

export type CreateLandingFacilityInput = z.output<typeof createLandingFacilitySchema>
export type UpdateLandingFacilityInput = z.output<typeof updateLandingFacilitySchema>
