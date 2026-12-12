import { z } from 'zod'

export const idParamSchema = z.coerce.number().int().positive()
export const paginationSchema = z.object({ page: z.coerce.number().int().positive().default(1), limit: z.coerce.number().int().min(1).max(100).default(20) })
export const paymentListSchema = paginationSchema.extend({ from: z.coerce.date().optional(), to: z.coerce.date().optional(), status: z.enum(['PENDING','SUCCESS','FAILED','CANCELLED','PARTIALLY_REFUNDED','REFUNDED']).optional(), channel: z.enum(['ONLINE','COUNTER','WALLET']).optional(), memberId: z.coerce.number().int().positive().optional(), q: z.string().trim().min(1).max(100).optional() })
export const revenueReportSchema = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional(), channel: z.enum(['ONLINE','COUNTER','WALLET']).optional(), itemType: z.enum(['GROUP_CLASS','PRIVATE_COURSE','MEMBERSHIP']).optional() }).superRefine((value, ctx) => {
  if (value.from && value.to && value.from > value.to) ctx.addIssue({ code: 'custom', path: ['to'], message: 'Ngày kết thúc phải từ ngày bắt đầu trở đi' })
})
export const revenueAnalyticsSchema = z.object({ period: z.enum(['MONTH', 'QUARTER', 'YEAR']).default('MONTH'), anchor: z.iso.date().optional(), channel: z.enum(['ONLINE','COUNTER','WALLET']).optional(), itemType: z.enum(['GROUP_CLASS','PRIVATE_COURSE','MEMBERSHIP']).optional() })
export const auditListSchema = paginationSchema.extend({ q: z.string().trim().max(100).optional(), actorId: z.coerce.number().int().positive().optional(), action: z.string().trim().min(1).optional(), entityType: z.string().trim().min(1).optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional() })
export const auditExportSchema = auditListSchema.omit({ page: true, limit: true })
export const promotionApplySchema = z.object({ code: z.string().trim().min(1).max(50) })
export const walletPaymentSchema = z.object({ amount: z.coerce.number().positive().multipleOf(0.01) })
export const walletTopUpSchema = z.object({ amount: z.coerce.number().int().min(10000).max(50000000) })
// note: q bỏ trống thì liệt kê các đơn chờ thanh toán mới nhất; itemType lọc theo loại dịch vụ trong đơn
export const cashOrderSearchSchema = z.object({ q: z.string().trim().min(2).max(100).optional(), itemType: z.enum(['GROUP_CLASS', 'PRIVATE_COURSE', 'MEMBERSHIP']).optional() })
export const cashPaymentSchema = z.object({ amount: z.coerce.number().positive().multipleOf(0.01) })
export const refundCreateSchema = z.object({ requestedAmount: z.coerce.number().positive().multipleOf(0.01), reason: z.string().trim().min(5).max(1000) })
export const refundReviewSchema = z.object({ decision: z.enum(['REVIEW', 'APPROVE', 'REJECT']), note: z.string().trim().min(3).max(1000), approvedAmount: z.coerce.number().positive().multipleOf(0.01).optional() }).superRefine((value, ctx) => { if (value.decision === 'APPROVE' && !value.approvedAmount) ctx.addIssue({ code: 'custom', path: ['approvedAmount'], message: 'Cần nhập số tiền được duyệt' }) })
export const promotionSchema = z.object({
  code: z.string().trim().min(3).max(50).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2).max(160), discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.coerce.number().positive(), maxDiscount: z.coerce.number().positive().nullable().optional(),
  minOrderAmount: z.coerce.number().min(0).default(0), applicableType: z.enum(['ALL', 'GROUP_CLASS', 'PRIVATE_COURSE', 'MEMBERSHIP']).default('ALL'),
  startAt: z.coerce.date(), endAt: z.coerce.date(), totalUsageLimit: z.coerce.number().int().positive().nullable().optional(),
  perMemberLimit: z.coerce.number().int().positive().nullable().optional(), isPublic: z.boolean().default(false), status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'EXPIRED']).default('DRAFT'),
}).refine((value) => value.endAt > value.startAt, { message: 'Thời gian khuyến mãi không hợp lệ', path: ['endAt'] })
  .refine((value) => value.discountType !== 'PERCENTAGE' || value.discountValue <= 100, { message: 'Mức giảm phần trăm tối đa 100%', path: ['discountValue'] })

export const promotionUpdateSchema = z.object({
  code: z.string().trim().min(3).max(50).transform((value) => value.toUpperCase()).optional(),
  name: z.string().trim().min(2).max(160).optional(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']).optional(),
  discountValue: z.coerce.number().positive().optional(),
  maxDiscount: z.coerce.number().positive().nullable().optional(),
  minOrderAmount: z.coerce.number().min(0).optional(),
  applicableType: z.enum(['ALL', 'GROUP_CLASS', 'PRIVATE_COURSE', 'MEMBERSHIP']).optional(),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  totalUsageLimit: z.coerce.number().int().positive().nullable().optional(),
  perMemberLimit: z.coerce.number().int().positive().nullable().optional(),
  isPublic: z.boolean().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'EXPIRED']).optional(),
}).refine((value) => !value.startAt || !value.endAt || value.endAt > value.startAt, { message: 'Thời gian khuyến mãi không hợp lệ', path: ['endAt'] })
  .refine((value) => value.discountType !== 'PERCENTAGE' || value.discountValue === undefined || value.discountValue <= 100, { message: 'Mức giảm phần trăm tối đa 100%', path: ['discountValue'] })

