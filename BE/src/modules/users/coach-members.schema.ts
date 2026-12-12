import { z } from 'zod'

// FR-11
export const listCoachMembersSchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    // note: CLASS = học viên lớp nhóm, PRIVATE = học viên khóa 1-1; bỏ trống = cả hai
    type: z.enum(['CLASS', 'PRIVATE']).optional(),
    // Lọc học viên của một lớp nhóm / một khóa 1-1 cụ thể (trong phạm vi coach phụ trách)
    classId: z.coerce.number().int().positive().optional(),
    privateCourseId: z.coerce.number().int().positive().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()

export type ListCoachMembersQuery = z.infer<typeof listCoachMembersSchema>
