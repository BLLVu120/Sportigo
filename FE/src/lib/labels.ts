export type Tone = 'blue' | 'sky' | 'lime' | 'orange' | 'red' | 'gray' | 'ink' | 'violet'

type Entry = [label: string, tone: Tone]

// Nhãn tiếng Việt + màu cho mọi enum trạng thái của BE (prisma/schema.prisma)
const STATUS: Record<string, Entry> = {
  // chung
  ACTIVE: ['Đang hoạt động', 'lime'],
  INACTIVE: ['Ngưng hoạt động', 'gray'],
  LOCKED: ['Đã khóa', 'red'],
  DRAFT: ['Bản nháp', 'gray'],
  ARCHIVED: ['Đã lưu trữ', 'gray'],
  ON_LEAVE: ['Nghỉ phép', 'orange'],
  PENDING: ['Chờ xử lý', 'orange'],
  APPROVED: ['Đã duyệt', 'lime'],
  REJECTED: ['Từ chối', 'red'],
  SUBMITTED: ['Đã gửi', 'blue'],
  CANCELLED: ['Đã hủy', 'gray'],
  COMPLETED: ['Hoàn thành', 'lime'],
  EXPIRED: ['Hết hạn', 'gray'],
  // lớp
  OPEN: ['Mở đăng ký', 'lime'],
  CLOSED: ['Đã đóng', 'gray'],
  IN_PROGRESS: ['Đang diễn ra', 'sky'],
  SCHEDULED: ['Đã lên lịch', 'blue'],
  // phòng
  AVAILABLE: ['Sẵn sàng', 'lime'],
  MAINTENANCE: ['Bảo trì', 'orange'],
  UNAVAILABLE: ['Không rảnh', 'gray'],
  // đăng ký / thanh toán
  PENDING_PAYMENT: ['Chờ thanh toán', 'orange'],
  CONFIRMED: ['Đã xác nhận', 'lime'],
  REFUNDED: ['Đã hoàn tiền', 'sky'],
  PARTIALLY_REFUNDED: ['Hoàn một phần', 'sky'],
  CART: ['Giỏ hàng', 'gray'],
  PAID: ['Đã thanh toán', 'lime'],
  SUCCESS: ['Thành công', 'lime'],
  FAILED: ['Thất bại', 'red'],
  // waitlist
  WAITING: ['Đang chờ', 'orange'],
  OFFERED: ['Được mời', 'blue'],
  ACCEPTED: ['Đã nhận', 'lime'],
  DECLINED: ['Từ chối', 'gray'],
  PAYMENT_FAILED: ['Thanh toán lỗi', 'red'],
  PAYMENT_EXPIRED: ['Quá hạn thanh toán', 'gray'],
  FULFILLED: ['Hoàn tất', 'lime'],
  // điểm danh
  PRESENT: ['Có mặt', 'lime'],
  ABSENT: ['Vắng', 'red'],
  // bản ghi cũ: Đi muộn tính Có mặt, Có phép tính Vắng
  LATE: ['Có mặt', 'lime'],
  EXCUSED: ['Vắng', 'red'],
  PENDING_CONFIRMATION: ['Chờ xác nhận', 'orange'],
  DISPUTED: ['Khiếu nại', 'red'],
  // hỗ trợ
  ASSIGNED: ['Đã phân công', 'blue'],
  RESOLVED: ['Đã giải quyết', 'lime'],
  // hoàn tiền
  REQUESTED: ['Đã yêu cầu', 'orange'],
  UNDER_REVIEW: ['Đang xem xét', 'blue'],
  // lịch
  PAUSED: ['Tạm dừng', 'orange'],
  SUBSCRIBED: ['Đã đăng ký', 'lime'],
}

export const statusLabel = (status?: string | null) => (status ? STATUS[status]?.[0] ?? status : '—')
export const statusTone = (status?: string | null): Tone => (status ? STATUS[status]?.[1] ?? 'gray' : 'gray')

export const ROLE_LABEL: Record<string, string> = {
  MEMBER: 'Hội viên',
  COACH: 'Huấn luyện viên',
  RECEPTIONIST: 'Lễ tân',
  CENTER_MANAGER: 'Quản lý trung tâm',
}

export const PRIORITY: Record<string, Entry> = {
  LOW: ['Thấp', 'gray'],
  MEDIUM: ['Trung bình', 'blue'],
  HIGH: ['Cao', 'orange'],
  URGENT: ['Khẩn cấp', 'red'],
}

export const SUPPORT_CATEGORY: Record<string, string> = {
  ACCOUNT: 'Tài khoản',
  PAYMENT: 'Thanh toán',
  CLASS: 'Lớp nhóm',
  PRIVATE_COURSE: 'Khóa 1–1',
  FACILITY: 'Cơ sở vật chất',
  OTHER: 'Khác',
}

export const ITEM_TYPE: Record<string, string> = {
  GROUP_CLASS: 'Lớp nhóm',
  PRIVATE_COURSE: 'Khóa 1–1',
  MEMBERSHIP: 'Gói hội viên',
  WALLET_TOP_UP: 'Nạp ví',
  ALL: 'Tất cả dịch vụ',
}

export const CHANNEL: Record<string, string> = { ONLINE: 'VNPay', COUNTER: 'Tại quầy', WALLET: 'Ví Sportigo' }

export const WALLET_TX: Record<string, Entry> = {
  TOP_UP_CREDIT: ['Nạp ví', 'lime'],
  REFUND_CREDIT: ['Hoàn tiền', 'sky'],
  ORDER_DEBIT: ['Thanh toán', 'orange'],
  ORDER_DEBIT_REVERSAL: ['Hoàn giao dịch', 'sky'],
}

export const LEVEL: Record<string, string> = { BEGINNER: 'Cơ bản', INTERMEDIATE: 'Trung cấp', ADVANCED: 'Nâng cao' }
export const GENDER: Record<string, string> = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' }

export const SHIFTS = [
  { code: 'S1', startTime: '07:00', endTime: '08:30' },
  { code: 'S2', startTime: '09:00', endTime: '10:30' },
  { code: 'S3', startTime: '11:00', endTime: '12:30' },
  { code: 'S4', startTime: '13:30', endTime: '15:00' },
  { code: 'S5', startTime: '15:30', endTime: '17:00' },
  { code: 'S6', startTime: '17:30', endTime: '19:00' },
  { code: 'S7', startTime: '19:30', endTime: '21:00' },
] as const
