// Seed đầy đủ cho môi trường dev: XÓA SẠCH dữ liệu rồi dựng lại bộ dữ liệu thực tế cho mọi màn hình
// của Hội viên, HLV, Lễ tân và Quản lý. Mốc thời gian tính theo ngày chạy (tháng trước = lịch sử đã chốt,
// tháng này = đang diễn ra, tháng sau = lớp sắp mở). Chạy: npm run db:seed:full
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import type { Promotion } from '@prisma/client'
import { prisma } from '../src/lib/prisma.js'
import { centerDateOnly, centerDateTime } from '../src/lib/center-time.js'
import { subscriptionEndDate } from '../src/modules/memberships/membership.dates.js'
import { AVAILABILITY_SHIFTS } from '../src/modules/coach-availability/coach-availability.constants.js'
import { validateAvailabilitySelections } from '../src/modules/coach-availability/coach-availability.rules.js'
import { completeRefund } from '../src/modules/finance/finance.service.js'
import { approvePeriod, buildPeriod } from '../src/modules/payroll/payroll.service.js'

const PASSWORD = '12345678'

/* ------------------------------------------------------------------ */
/* Thời gian                                                           */
/* ------------------------------------------------------------------ */
const NOW = new Date()
const TODAY = centerDateOnly(NOW)
const addDays = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n))
const day = (n: number) => addDays(TODAY, n)
const monthStart = (d: Date, offset = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1))
const monthEnd = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
const monthText = (d: Date) => d.toISOString().slice(0, 7)
const PREV = monthStart(TODAY, -1)
const CUR = monthStart(TODAY)
const NEXT = monthStart(TODAY, 1)
/** Thời điểm hh:mm giờ Việt Nam của một ngày (cột @db.Date) */
const at = (date: Date, hhmm: string) => {
  const [hours, minutes] = hhmm.split(':').map(Number)
  return centerDateTime(date, { hours: hours!, minutes: minutes! })
}
/** Giá trị cho cột @db.Time */
const time = (hhmm: string) => new Date(`1970-01-01T${hhmm}:00.000Z`)
const minutes = (date: Date, n: number) => new Date(date.getTime() + n * 60_000)
const hours = (date: Date, n: number) => new Date(date.getTime() + n * 3_600_000)
/** Ngày đầu tiên từ `from` rơi vào thứ `dow` (0 = CN) */
const firstDow = (from: Date, dow: number) => addDays(from, (dow - from.getUTCDay() + 7) % 7)
/** `count` ngày đầu tiên kể từ `start` rơi vào các thứ trong `dows` */
function occurrences(start: Date, dows: number[], count: number) {
  const result: Date[] = []
  for (let d = start; result.length < count; d = addDays(d, 1)) if (dows.includes(d.getUTCDay())) result.push(d)
  return result
}
const ymd = (d: Date) => d.toISOString().slice(0, 10).replaceAll('-', '')

const SHIFT = Object.fromEntries(AVAILABILITY_SHIFTS.map((shift) => [shift.code, shift])) as Record<string, (typeof AVAILABILITY_SHIFTS)[number]>
const shiftCodeOf = (startsAt: Date) => {
  const local = new Date(startsAt.getTime() + 7 * 3_600_000)
  const text = `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`
  return AVAILABILITY_SHIFTS.find((shift) => shift.startTime === text)?.code
}

/* Số ngẫu nhiên cố định để mỗi lần seed ra cùng một bộ dữ liệu */
let rngState = 20261215
const rand = () => {
  rngState = (rngState + 0x6d2b79f5) | 0
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const randInt = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))

/* ------------------------------------------------------------------ */
/* Bảo vệ: chỉ reset database cục bộ                                   */
/* ------------------------------------------------------------------ */
function assertLocalDatabase() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Thiếu DATABASE_URL')
  const host = new URL(url).hostname
  if (!['localhost', '127.0.0.1', '::1'].includes(host) && process.env.SEED_ALLOW_RESET !== '1') {
    throw new Error(`seed-full xóa toàn bộ dữ liệu; từ chối chạy trên host "${host}". Đặt SEED_ALLOW_RESET=1 nếu chắc chắn.`)
  }
}

async function resetDatabase() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`)
}

/* ------------------------------------------------------------------ */
/* Tiện ích tạo dữ liệu                                                */
/* ------------------------------------------------------------------ */
let passwordHash = ''
const roleIds: Record<string, number> = {}

async function createUser(input: { email: string; name: string; role: string; phone: string; createdAt: Date; status?: 'ACTIVE' | 'LOCKED' | 'INACTIVE'; verified?: boolean }) {
  return prisma.user.create({
    data: {
      email: input.email, displayName: input.name, phone: input.phone, passwordHash, roleId: roleIds[input.role]!,
      status: input.status ?? 'ACTIVE', emailVerifiedAt: input.verified === false ? null : input.createdAt, createdAt: input.createdAt,
    },
  })
}

const MEMBER_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const memberCode = () => `SG${Array.from({ length: 6 }, () => MEMBER_CODE_ALPHABET[randInt(0, MEMBER_CODE_ALPHABET.length - 1)]).join('')}`

/* Ví: ghi giao dịch theo đúng thứ tự thời gian để số dư trước/sau khớp nhau */
async function walletMove(input: { memberId: number; type: 'TOP_UP_CREDIT' | 'REFUND_CREDIT' | 'ORDER_DEBIT'; amount: number; referenceType: string; referenceId: string; key: string; description: string; at: Date; createdById: number }) {
  const wallet = await prisma.wallet.upsert({ where: { memberId: input.memberId }, create: { memberId: input.memberId, createdAt: input.at }, update: {} })
  const before = Number(wallet.balance)
  const after = input.type === 'ORDER_DEBIT' ? before - input.amount : before + input.amount
  if (after < 0) throw new Error(`Ví hội viên #${input.memberId} không đủ số dư`)
  await prisma.wallet.update({ where: { id: wallet.id }, data: { balance: after, version: { increment: 1 } } })
  await prisma.walletTransaction.create({
    data: { walletId: wallet.id, createdById: input.createdById, type: input.type, amount: input.amount, balanceBefore: before, balanceAfter: after, referenceType: input.referenceType, referenceId: input.referenceId, idempotencyKey: input.key, description: input.description, createdAt: input.at },
  })
}

type OrderLine = { itemType: 'GROUP_CLASS' | 'PRIVATE_COURSE' | 'MEMBERSHIP' | 'WALLET_TOP_UP'; name: string; unitPrice: number; classRegistrationId?: number; privateEnrollmentId?: number; memberSubscriptionId?: number }
let orderSeq = 0
let invoiceSeq = 0
const methodIds: Record<string, number> = {}

function discountFor(promotion: Promotion | undefined, amount: number) {
  if (!promotion) return 0
  const raw = promotion.discountType === 'PERCENTAGE' ? Math.round((amount * Number(promotion.discountValue)) / 100) : Number(promotion.discountValue)
  return Math.min(raw, promotion.maxDiscount ? Number(promotion.maxDiscount) : raw, amount)
}

async function createOrder(input: { memberId: number; line: OrderLine; createdAt: Date; status: 'PAID' | 'PENDING_PAYMENT' | 'EXPIRED' | 'CANCELLED'; promotion?: Promotion; expiresAt?: Date; paidAt?: Date }) {
  orderSeq += 1
  const discount = discountFor(input.promotion, input.line.unitPrice)
  const final = input.line.unitPrice - discount
  const prefix = input.line.itemType === 'WALLET_TOP_UP' ? 'TOPUP' : 'SO'
  const order = await prisma.serviceOrder.create({
    data: {
      memberId: input.memberId, promotionId: input.promotion?.id, orderNumber: `${prefix}-${ymd(input.createdAt)}-${String(orderSeq).padStart(4, '0')}`,
      originalAmount: input.line.unitPrice, discountAmount: discount, finalAmount: final, status: input.status,
      expiresAt: input.expiresAt, paidAt: input.paidAt, createdAt: input.createdAt,
      items: { create: { itemType: input.line.itemType, itemNameSnapshot: input.line.name, unitPrice: input.line.unitPrice, discountAmount: discount, finalAmount: final, classRegistrationId: input.line.classRegistrationId, privateEnrollmentId: input.line.privateEnrollmentId, memberSubscriptionId: input.line.memberSubscriptionId, createdAt: input.createdAt } },
    },
    include: { items: true },
  })
  return { order, item: order.items[0]!, final }
}

/** Đơn đã thanh toán đủ: đơn + dòng + thanh toán + hóa đơn (+ giao dịch VNPay / trừ ví / mã giảm giá) */
async function paidOrder(input: { memberId: number; line: OrderLine; paidAt: Date; channel: 'ONLINE' | 'COUNTER' | 'WALLET'; collectedById?: number; promotion?: Promotion }) {
  const createdAt = minutes(input.paidAt, -8)
  const { order, item, final } = await createOrder({ memberId: input.memberId, line: input.line, createdAt, status: 'PAID', promotion: input.promotion, paidAt: input.paidAt })
  if (input.channel === 'WALLET') {
    await walletMove({ memberId: input.memberId, type: 'ORDER_DEBIT', amount: final, referenceType: 'ServiceOrder', referenceId: String(order.id), key: `ORDER_DEBIT:${order.id}:seed`, description: `Thanh toán ${order.orderNumber}`, at: input.paidAt, createdById: input.memberId })
  }
  const method = input.channel === 'ONLINE' ? 'VNPAY' : input.channel === 'COUNTER' ? 'CASH' : 'WALLET'
  const reference = input.channel === 'ONLINE' ? `VNP${ymd(input.paidAt)}${String(order.id).padStart(6, '0')}` : `${input.channel === 'COUNTER' ? 'CASH' : 'WAL'}-${input.paidAt.getTime()}-${order.id}`
  const payment = await prisma.payment.create({
    data: { orderId: order.id, paymentMethodId: methodIds[method]!, collectedById: input.channel === 'COUNTER' ? input.collectedById : null, reference, amount: final, channel: input.channel, status: 'SUCCESS', paidAt: input.paidAt, createdAt },
  })
  if (input.channel === 'ONLINE') {
    await prisma.onlineTransaction.create({
      data: { paymentId: payment.id, provider: 'VNPAY', providerTransactionId: `14${String(order.id).padStart(6, '0')}${randInt(100000, 999999)}`, status: 'SUCCESS', processedAt: input.paidAt, requestPayload: { vnp_TxnRef: reference, vnp_Amount: final * 100 }, responsePayload: { vnp_ResponseCode: '00', vnp_TransactionStatus: '00', vnp_BankCode: 'NCB' } },
    })
  }
  if (input.line.itemType === 'WALLET_TOP_UP') {
    await walletMove({ memberId: input.memberId, type: 'TOP_UP_CREDIT', amount: final, referenceType: 'ServiceOrder', referenceId: String(order.id), key: `WALLET_TOP_UP:${order.id}`, description: `Nạp ví qua VNPay - ${order.orderNumber}`, at: input.paidAt, createdById: input.memberId })
  }
  if (input.promotion) await prisma.promotionUsage.create({ data: { promotionId: input.promotion.id, memberId: input.memberId, orderId: order.id, usedAt: input.paidAt } })
  invoiceSeq += 1
  await prisma.invoice.create({ data: { orderId: order.id, invoiceNumber: `INV-${monthText(input.paidAt).replace('-', '')}-${String(invoiceSeq).padStart(4, '0')}`, issuedAt: input.paidAt, subtotal: input.line.unitPrice, discountAmount: Number(order.discountAmount), totalAmount: final } })
  return { order, item, payment }
}

/* Đánh giá tiến độ: giá trị chỉ số tăng dần theo `progress` (0 → 1) */
type MetricDef = { id: number; name: string; minValue: number; maxValue: number; direction: 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER' }
const metricsBySport: Record<number, MetricDef[]> = {}

async function createAssessment(input: { memberId: number; coachId: number; sportId: number; date: Date; progress: number; comment: string; recommendation?: string; classRegistrationId?: number; classSessionId?: number; privateEnrollmentId?: number; privateCourseAttendanceId?: number; createdAt: Date }) {
  const defs = metricsBySport[input.sportId] ?? []
  const values = defs.map((def) => {
    const span = def.maxValue - def.minValue
    const level = Math.min(1, Math.max(0, 0.45 + input.progress * 0.4 + (rand() - 0.5) * 0.12))
    const raw = def.direction === 'HIGHER_IS_BETTER' ? def.minValue + span * level : def.maxValue - span * level
    return { def, value: Math.round(raw * 10) / 10 }
  })
  const scored = values.filter((v) => v.def.direction === 'HIGHER_IS_BETTER' && v.def.maxValue === 100)
  const score = scored.length ? Math.round(scored.reduce((sum, v) => sum + v.value, 0) / scored.length) : null
  return prisma.progressAssessment.create({
    data: {
      memberId: input.memberId, coachId: input.coachId, assessmentDate: input.date, score, coachComment: input.comment, recommendation: input.recommendation,
      nextAssessmentDate: addDays(input.date, 21), classRegistrationId: input.classRegistrationId, classSessionId: input.classSessionId,
      privateEnrollmentId: input.privateEnrollmentId, privateCourseAttendanceId: input.privateCourseAttendanceId, createdAt: input.createdAt,
      metrics: Object.fromEntries(values.map((v) => [v.def.name, v.value])),
      metricValues: { create: values.map((v) => ({ definitionId: v.def.id, value: v.value })) },
    },
  })
}

/* ------------------------------------------------------------------ */
/* Seed                                                                */
/* ------------------------------------------------------------------ */
async function main() {
  assertLocalDatabase()
  console.log(`[seed-full] Hôm nay (giờ VN): ${TODAY.toISOString().slice(0, 10)} · tháng trước ${monthText(PREV)} · tháng sau ${monthText(NEXT)}`)
  await resetDatabase()
  passwordHash = await bcrypt.hash(PASSWORD, 12)

  /* ---------- Vai trò, phương thức thanh toán, cài đặt ---------- */
  const roleInfo = [
    ['MEMBER', 'Hội viên'], ['COACH', 'Huấn luyện viên'], ['RECEPTIONIST', 'Lễ tân'],
    ['CENTER_MANAGER', 'Quản lý trung tâm'], ['CASHIER', 'Thu ngân (chưa có giao diện)'], ['ADMIN', 'Quản trị hệ thống (chưa có giao diện)'],
  ] as const
  for (const [name, description] of roleInfo) roleIds[name] = (await prisma.role.create({ data: { name, description } })).id
  for (const [code, name, isOnline, isActive] of [['CASH', 'Tiền mặt tại quầy', false, true], ['VNPAY', 'VNPay', true, true], ['WALLET', 'Ví Sportigo', false, true], ['BANK_TRANSFER', 'Chuyển khoản', true, false]] as const) {
    methodIds[code] = (await prisma.paymentMethod.create({ data: { code, name, isOnline, isActive } })).id
  }
  await prisma.centerSetting.create({ data: { id: 1, minimumShifts: 20 } })
  await prisma.siteSetting.create({
    data: {
      id: 1, hotline: '1900 6868', openingHours: '05:30–22:30 (Thứ 2 – Chủ nhật)', location: '268 Lý Thường Kiệt, Quận 10, TP.HCM',
      brandDescription: 'Tổ hợp thể thao đa môn, nơi mỗi buổi tập là một bước tiến đến phiên bản tốt hơn của bạn.',
      authPromotionTitle: 'Tập đúng cách, tiến bộ mỗi tuần.', authPromotionDescription: 'Lớp nhóm, HLV 1–1 và theo dõi tiến độ — tất cả trong một ứng dụng.',
    },
  })

  /* ---------- Môn, phòng, chỉ số đánh giá ---------- */
  const sportInput = [
    ['Bơi lội', 'Kỹ thuật bơi 4 kiểu, sức bền và an toàn dưới nước cho mọi lứa tuổi.', 70],
    ['Gym', 'Tập sức mạnh, thể lực và cải thiện vóc dáng với giáo án cá nhân hóa.', 70],
    ['Yoga', 'Linh hoạt, thăng bằng, hơi thở và phục hồi vận động.', 65],
    ['Cầu lông', 'Kỹ thuật cầu, phản xạ, di chuyển và chiến thuật thi đấu.', 70],
    ['Tennis', 'Từ nhập môn đến thi đấu: forehand, backhand, giao bóng và bộ chân.', 70],
    ['Boxing', 'Kỹ thuật đấm, phòng thủ, thể lực và phản xạ an toàn.', 65],
  ] as const
  const sport: Record<string, number> = {}
  for (const [name, description, passingScore] of sportInput) sport[name] = (await prisma.sport.create({ data: { name, description, passingScore, createdAt: day(-300) } })).id
  await prisma.sport.create({ data: { name: 'Pickleball', description: 'Môn mới, đang chuẩn bị mở lớp.', isActive: false } })

  const metricInput: Record<string, [string, string, string, number, number, 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER'][]> = {
    'Bơi lội': [['swim_technique', 'Kỹ thuật bơi', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['endurance', 'Sức bền', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['time_50m', 'Thời gian bơi 50m', 'giây', 30, 120, 'LOWER_IS_BETTER']],
    Gym: [['exercise_technique', 'Kỹ thuật động tác', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['strength', 'Sức mạnh', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['body_fat', 'Tỷ lệ mỡ cơ thể', '%', 8, 40, 'LOWER_IS_BETTER']],
    Yoga: [['flexibility', 'Độ linh hoạt', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['pose_control', 'Kiểm soát tư thế', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['breathing_control', 'Kiểm soát nhịp thở', 'điểm', 0, 100, 'HIGHER_IS_BETTER']],
    'Cầu lông': [['technique', 'Kỹ thuật', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['reflex', 'Phản xạ', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['movement', 'Khả năng di chuyển', 'điểm', 0, 100, 'HIGHER_IS_BETTER']],
    Tennis: [['forehand', 'Forehand', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['backhand', 'Backhand', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['footwork', 'Bộ chân', 'điểm', 0, 100, 'HIGHER_IS_BETTER']],
    Boxing: [['technique', 'Kỹ thuật đấm', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['power', 'Lực đấm', 'điểm', 0, 100, 'HIGHER_IS_BETTER'], ['stamina', 'Thể lực', 'điểm', 0, 100, 'HIGHER_IS_BETTER']],
  }
  for (const [sportName, defs] of Object.entries(metricInput)) {
    metricsBySport[sport[sportName]!] = []
    for (const [index, [code, name, unit, minValue, maxValue, direction]] of defs.entries()) {
      const def = await prisma.assessmentMetricDefinition.create({ data: { sportId: sport[sportName]!, code, name, unit, minValue, maxValue, direction, displayOrder: index + 1 } })
      metricsBySport[sport[sportName]!]!.push({ id: def.id, name, minValue, maxValue, direction })
    }
  }

  const roomInput = [
    ['POOL-01', 'Hồ bơi trong nhà', 24, 'Tầng 1 · Khu A', 'AVAILABLE'], ['GYM-01', 'Studio sức mạnh', 20, 'Tầng 2 · Khu A', 'AVAILABLE'],
    ['YOGA-01', 'Studio Yoga', 18, 'Tầng 3 · Khu B', 'AVAILABLE'], ['COURT-01', 'Sân cầu lông A', 16, 'Tầng 1 · Khu C', 'AVAILABLE'],
    ['COURT-02', 'Sân cầu lông B', 16, 'Tầng 1 · Khu C', 'MAINTENANCE'], ['TEN-01', 'Sân tennis ngoài trời', 12, 'Sân thượng', 'AVAILABLE'],
    ['BOX-01', 'Phòng boxing', 14, 'Tầng 2 · Khu B', 'AVAILABLE'], ['GYM-OLD', 'Phòng gym cũ', 10, 'Tầng hầm', 'INACTIVE'],
  ] as const
  const room: Record<string, number> = {}
  for (const [code, name, capacity, location, status] of roomInput) room[code] = (await prisma.room.create({ data: { code, name, capacity, location, status } })).id

  /* ---------- Cơ sở vật chất trên trang chủ (ảnh để trống → trang chủ dùng ảnh mặc định) ---------- */
  const facilityInput = [
    ['Hồ bơi trong nhà', 'Bể bơi nước ấm 25m, hệ thống lọc tuần hoàn.'], ['Studio sức mạnh', 'Khu tạ tự do, máy cardio và khu functional.'],
    ['Studio Yoga', 'Sàn gỗ, ánh sáng tự nhiên, cách âm.'], ['Sân cầu lông', 'Thảm chuyên dụng, trần cao 9m, đèn chống chói.'],
    ['Sân tennis', 'Mặt sân cứng tiêu chuẩn ITF, có đèn tối.'], ['Phòng boxing', 'Võ đài, bao cát và khu tập phản xạ.'],
  ] as const
  await prisma.landingFacility.createMany({ data: facilityInput.map(([name, description], index) => ({ name, description, sortOrder: (index + 1) * 10, isActive: index < 5 })) })

  /* ---------- Nhân sự ---------- */
  const manager = await createUser({ email: 'centermanager1@gmail.com', name: 'Trương Quang Huy', role: 'CENTER_MANAGER', phone: '0901000001', createdAt: day(-400) })
  const receptionInput = [
    ['letan1@gmail.com', 'Ngô Thị Hà', '0902000001', 'LT001', -380],
    ['letan2@gmail.com', 'Phạm Văn Lộc', '0902000002', 'LT002', -250],
  ] as const
  const receptionists: number[] = []
  for (const [email, name, phone, staffCode, hired] of receptionInput) {
    const user = await createUser({ email, name, role: 'RECEPTIONIST', phone, createdAt: day(hired) })
    await prisma.receptionist.create({ data: { userId: user.id, staffCode, hiredAt: day(hired) } })
    receptionists.push(user.id)
  }
  const [r1, r2] = receptionists as [number, number]

  const coachInput = [
    ['coach1@gmail.com', 'Nguyễn Minh Hải', '0903000001', 'HLV001', ['Bơi lội'], 'VĐV bơi lội quốc gia giai đoạn 2012–2018, 8 năm kinh nghiệm dạy bơi cho trẻ em và người lớn.', 'ACTIVE', -360],
    ['coach2@gmail.com', 'Trần Thu An', '0903000002', 'HLV002', ['Gym'], 'Chứng chỉ PT quốc tế NASM, chuyên tăng cơ – giảm mỡ và phục hồi chấn thương.', 'ACTIVE', -340],
    ['coach3@gmail.com', 'Phạm Hoài Thương', '0903000003', 'HLV003', ['Yoga'], 'Giáo viên Yoga RYT-500, chuyên Hatha và Yoga trị liệu.', 'ACTIVE', -320],
    ['coach4@gmail.com', 'Lê Quốc Nam', '0903000004', 'HLV004', ['Cầu lông'], 'Cựu VĐV cầu lông TP.HCM, huấn luyện đội tuyển học sinh.', 'ACTIVE', -300],
    ['coach5@gmail.com', 'Đỗ Thanh Tùng', '0903000005', 'HLV005', ['Tennis'], 'HLV tennis chứng chỉ ITF Level 2.', 'ACTIVE', -200],
    ['coach6@gmail.com', 'Võ Đức Mạnh', '0903000006', 'HLV006', ['Boxing', 'Gym'], 'Võ sĩ boxing nghiệp dư, chuyên thể lực và phản xạ.', 'ACTIVE', -180],
    ['coach7@gmail.com', 'Hoàng Mai Lan', '0903000007', 'HLV007', ['Bơi lội', 'Yoga'], 'HLV bơi và Yoga phục hồi, chuyên lớp trẻ em.', 'ACTIVE', -150],
    ['coach8@gmail.com', 'Bùi Thế Anh', '0903000008', 'HLV008', ['Cầu lông', 'Tennis'], 'Đang nghỉ phép dài hạn.', 'ON_LEAVE', -220],
  ] as const
  const coaches: number[] = []
  for (const [email, name, phone, coachCode, sports, bio, status, hired] of coachInput) {
    const user = await createUser({ email, name, role: 'COACH', phone, createdAt: day(hired) })
    await prisma.coach.create({ data: { userId: user.id, coachCode, bio, status, hiredAt: day(hired), coachSports: { create: sports.map((name) => ({ sportId: sport[name]! })) } } })
    coaches.push(user.id)
  }
  const [c1, c2, c3, c4, c5, c6, c7] = coaches as [number, number, number, number, number, number, number, number]

  /* ---------- Hội viên ---------- */
  const memberInput = [
    ['member1@gmail.com', 'Nguyễn Hoàng An', 'Giảm 5kg và bơi được 500m liên tục', '1998-04-12', 'Nam', -220],
    ['member2@gmail.com', 'Trần Bảo Ngọc', 'Tăng cơ, cải thiện tư thế ngồi làm việc', '1995-09-03', 'Nữ', -210],
    ['member3@gmail.com', 'Lê Minh Khang', 'Tăng sức bền để chạy bán marathon', '2000-01-25', 'Nam', -190],
    ['member4@gmail.com', 'Phạm Thu Trang', 'Học bơi an toàn và giảm đau lưng', '1992-06-18', 'Nữ', -260],
    ['member5@gmail.com', 'Võ Đăng Khoa', 'Duy trì thể lực sau chấn thương gối', '1988-11-30', 'Nam', -170],
    ['member6@gmail.com', 'Đặng Mỹ Linh', 'Giữ dáng và ngủ ngon hơn', '1997-02-14', 'Nữ', -150],
    ['member7@gmail.com', 'Bùi Quang Vinh', 'Chơi tennis giao lưu cuối tuần', '1993-08-08', 'Nam', -140],
    ['member8@gmail.com', 'Huỳnh Gia Hân', 'Linh hoạt cơ thể, giảm căng thẳng', '2001-12-01', 'Nữ', -130],
    ['member9@gmail.com', 'Phan Tuấn Kiệt', 'Tăng cân, tăng cơ', '2003-05-20', 'Nam', -120],
    ['member10@gmail.com', 'Ngô Thanh Thảo', 'Bơi cùng con vào cuối tuần', '1990-07-07', 'Nữ', -110],
    ['member11@gmail.com', 'Đỗ Nhật Minh', 'Phản xạ nhanh hơn khi chơi cầu lông', '1999-03-15', 'Nam', -95],
    ['member12@gmail.com', 'Lý Khánh Vy', 'Học bơi và Yoga cơ bản', '2002-10-10', 'Nữ', -80],
    ['member13@gmail.com', 'Trịnh Đức Anh', 'Học boxing để tự vệ', '1996-12-24', 'Nam', -60],
    ['member14@gmail.com', 'Mai Phương Thảo', 'Giảm mỡ bụng', '1994-04-04', 'Nữ', -45],
    ['member15@gmail.com', 'Cao Hữu Phước', null, '1985-01-01', 'Nam', -200],
    ['member16@gmail.com', 'Tạ Bích Ngân', null, '2004-09-09', 'Nữ', -2],
  ] as const
  const members: number[] = []
  for (const [index, [email, name, goal, dob, gender, joined]] of memberInput.entries()) {
    const status = index === 14 ? 'LOCKED' : 'ACTIVE'
    const user = await createUser({ email, name, role: 'MEMBER', phone: `09040000${String(index + 1).padStart(2, '0')}`, createdAt: day(joined), status, verified: index !== 15 })
    await prisma.member.create({ data: { userId: user.id, memberCode: memberCode(), trainingGoal: goal, dateOfBirth: new Date(`${dob}T00:00:00.000Z`), gender, emergencyContact: `Người thân · 09180000${String(index + 1).padStart(2, '0')}`, joinedAt: day(joined) } })
    members.push(user.id)
  }
  const M = (n: number) => members[n - 1]!

  /* ---------- Mã giảm giá ---------- */
  const promo = {
    sportigo10: await prisma.promotion.create({ data: { code: 'SPORTIGO10', name: 'Giảm 10% mọi dịch vụ', discountType: 'PERCENTAGE', discountValue: 10, maxDiscount: 500000, applicableType: 'ALL', startAt: day(-120), endAt: day(120), totalUsageLimit: 500, perMemberLimit: 3, isPublic: true, status: 'ACTIVE' } }),
    welcome: await prisma.promotion.create({ data: { code: 'WELCOME200', name: 'Ưu đãi hội viên mới 200.000đ', discountType: 'FIXED_AMOUNT', discountValue: 200000, minOrderAmount: 1000000, applicableType: 'ALL', startAt: day(-200), endAt: day(60), perMemberLimit: 1, isPublic: true, status: 'ACTIVE' } }),
    swim: await prisma.promotion.create({ data: { code: 'BOIHE15', name: 'Khóa bơi giảm 15%', discountType: 'PERCENTAGE', discountValue: 15, maxDiscount: 400000, applicableType: 'GROUP_CLASS', startAt: day(-90), endAt: day(30), totalUsageLimit: 100, perMemberLimit: 1, isPublic: true, status: 'ACTIVE' } }),
    blackFriday: await prisma.promotion.create({ data: { code: 'BLACKFRIDAY25', name: 'Black Friday giảm 25% gói tập', discountType: 'PERCENTAGE', discountValue: 25, maxDiscount: 1000000, applicableType: 'MEMBERSHIP', startAt: day(-25), endAt: day(-21), isPublic: true, status: 'EXPIRED' } }),
  }
  await prisma.promotion.create({ data: { code: 'TET2027', name: 'Lì xì Tết 300.000đ', discountType: 'FIXED_AMOUNT', discountValue: 300000, minOrderAmount: 2000000, applicableType: 'ALL', startAt: day(35), endAt: day(60), perMemberLimit: 1, isPublic: false, status: 'DRAFT' } })
  await prisma.promotion.create({ data: { code: 'STAFF50', name: 'Ưu đãi người nhà nhân viên', discountType: 'PERCENTAGE', discountValue: 50, maxDiscount: 2000000, applicableType: 'MEMBERSHIP', startAt: day(-300), endAt: day(300), isPublic: false, status: 'INACTIVE' } })

  /* ---------- Ví: nạp tiền trước khi chi tiêu ---------- */
  await paidOrder({ memberId: M(1), line: { itemType: 'WALLET_TOP_UP', name: 'Nạp ví Sportigo', unitPrice: 2000000 }, paidAt: at(day(-50), '20:15'), channel: 'ONLINE' })
  await paidOrder({ memberId: M(2), line: { itemType: 'WALLET_TOP_UP', name: 'Nạp ví Sportigo', unitPrice: 500000 }, paidAt: at(day(-20), '21:40'), channel: 'ONLINE' })
  await paidOrder({ memberId: M(8), line: { itemType: 'WALLET_TOP_UP', name: 'Nạp ví Sportigo', unitPrice: 3000000 }, paidAt: at(day(-12), '07:05'), channel: 'ONLINE' })

  /* ---------- Gói hội viên & check-in phòng tập ---------- */
  const planInput = [
    ['Gói 1 tháng', 1, 600000, 'Tự do sử dụng cơ sở vật chất trong 1 tháng.', 'ACTIVE'],
    ['Gói 3 tháng', 3, 1650000, 'Tiết kiệm 8% so với gói tháng. Tặng 1 buổi đo InBody.', 'ACTIVE'],
    ['Gói 6 tháng', 6, 3000000, 'Tiết kiệm 17%. Tặng 2 buổi tập cùng PT.', 'ACTIVE'],
    ['Gói 12 tháng', 12, 5400000, 'Tiết kiệm 25%. Tặng áo Sportigo và 4 buổi PT.', 'ACTIVE'],
    ['Gói sinh viên 1 tháng', 1, 450000, 'Dành cho sinh viên có thẻ còn hạn (đang soạn).', 'DRAFT'],
    ['Gói 2 tháng (ngừng bán)', 2, 1150000, 'Gói cũ, không còn mở bán.', 'ARCHIVED'],
  ] as const
  const plan: Record<number, { id: number; name: string; price: number; months: number }> = {}
  for (const [name, months, price, description, status] of planInput) {
    const created = await prisma.membershipPlan.create({ data: { name, durationMonths: months, price, description, status, createdAt: day(-300) } })
    if (status === 'ACTIVE') plan[months] = { id: created.id, name, price, months }
  }
  const subscriptions: { memberId: number; id: number; start: Date; end: Date }[] = []
  async function subscribe(n: number, months: number, startOffset: number, channel: 'ONLINE' | 'COUNTER' | 'WALLET', promotion?: Promotion, start?: Date, paidOffset?: number) {
    const p = plan[months]!
    const startDate = start ?? day(startOffset)
    const endDate = subscriptionEndDate(startDate, months)
    const paidAt = at(paidOffset === undefined ? startDate : day(paidOffset), channel === 'COUNTER' ? '09:20' : '21:10')
    const sub = await prisma.memberSubscription.create({ data: { memberId: M(n), planId: p.id, price: p.price, startDate, endDate, status: 'ACTIVE', purchasedAt: paidAt } })
    await paidOrder({ memberId: M(n), line: { itemType: 'MEMBERSHIP', name: p.name, unitPrice: p.price, memberSubscriptionId: sub.id }, paidAt, channel, collectedById: r1, promotion })
    subscriptions.push({ memberId: M(n), id: sub.id, start: startDate, end: endDate })
    return { sub, endDate }
  }
  await subscribe(1, 3, -45, 'WALLET')
  await subscribe(2, 6, -100, 'ONLINE')
  await subscribe(3, 1, -10, 'COUNTER')
  await subscribe(4, 12, -200, 'ONLINE')
  const member5Sub = await subscribe(5, 3, -60, 'COUNTER')
  const member6Sub = await subscribe(6, 1, -25, 'ONLINE')
  await subscribe(6, 1, 0, 'ONLINE', undefined, addDays(member6Sub.endDate, 1), -2) // gia hạn nối tiếp, chưa tới ngày bắt đầu
  await subscribe(7, 3, -20, 'ONLINE', promo.sportigo10)
  await subscribe(8, 6, -24, 'COUNTER', promo.blackFriday)
  await subscribe(9, 1, -5, 'COUNTER')
  await subscribe(10, 1, -75, 'ONLINE') // đã hết hạn
  await subscribe(12, 12, -150, 'ONLINE')
  // Gói đang chờ thanh toán (lễ tân tạo hộ, hội viên chưa trả)
  const pendingSub = await prisma.memberSubscription.create({ data: { memberId: M(11), planId: plan[3]!.id, price: plan[3]!.price, status: 'PENDING_PAYMENT', purchasedAt: hours(NOW, -3) } })
  await createOrder({ memberId: M(11), line: { itemType: 'MEMBERSHIP', name: plan[3]!.name, unitPrice: plan[3]!.price, memberSubscriptionId: pendingSub.id }, createdAt: hours(NOW, -3), status: 'PENDING_PAYMENT', expiresAt: hours(NOW, 21) })

  let checkIns = 0
  for (const sub of subscriptions) {
    for (let d = sub.start > day(-35) ? sub.start : day(-35); d <= TODAY && d <= sub.end; d = addDays(d, 1)) {
      if (rand() > 0.5) continue
      const checkedInAt = minutes(at(d, '06:00'), randInt(0, 15 * 12) * 5)
      if (checkedInAt > NOW) continue
      const staff = checkedInAt.getTime() < at(d, '14:00').getTime() ? r1 : r2
      await prisma.gymCheckIn.create({ data: { memberId: sub.memberId, subscriptionId: sub.id, checkedInById: staff, checkedInAt } })
      checkIns += 1
    }
  }

  /* ---------- Lớp nhóm ---------- */
  type ClassDef = { name: string; sport: string; coach: number; room: string; capacity: number; fee: number; dows: number[]; shift: string; start: Date; total: number; status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'CANCELLED' | 'IN_PROGRESS' | 'COMPLETED'; description: string; openAt: Date; closeAt: Date; noSessions?: boolean }
  const classDefs: Record<string, ClassDef> = {
    swim: { name: 'Bơi lội kỹ thuật cơ bản', sport: 'Bơi lội', coach: c1, room: 'POOL-01', capacity: 12, fee: 1800000, dows: [1, 3], shift: 'S6', start: firstDow(PREV, 1), total: 16, status: 'IN_PROGRESS', description: 'Làm quen nước, thở, nổi và bơi ếch – sải cơ bản. Phù hợp người mới bắt đầu.', openAt: day(-80), closeAt: addDays(firstDow(PREV, 1), -1) },
    gym: { name: 'Gym sức mạnh nền tảng', sport: 'Gym', coach: c2, room: 'GYM-01', capacity: 14, fee: 2200000, dows: [2, 4], shift: 'S7', start: firstDow(PREV, 2), total: 20, status: 'IN_PROGRESS', description: '5 động tác nền tảng (squat, deadlift, bench, row, press) với kỹ thuật an toàn.', openAt: day(-80), closeAt: addDays(firstDow(PREV, 2), -1) },
    yoga: { name: 'Yoga phục hồi & giảm căng thẳng', sport: 'Yoga', coach: c3, room: 'YOGA-01', capacity: 16, fee: 1200000, dows: [2, 5], shift: 'S2', start: firstDow(PREV, 2), total: 10, status: 'COMPLETED', description: 'Hatha nhẹ nhàng, giãn cơ và hơi thở cho dân văn phòng.', openAt: day(-80), closeAt: addDays(firstDow(PREV, 2), -1) },
    badminton: { name: 'Cầu lông phản xạ và kỹ thuật', sport: 'Cầu lông', coach: c4, room: 'COURT-01', capacity: 6, fee: 1500000, dows: [6, 0], shift: 'S3', start: firstDow(NEXT, 6), total: 12, status: 'OPEN', description: 'Lớp nhỏ 6 người: cầu cao sâu, đập cầu, bỏ nhỏ và di chuyển 6 góc.', openAt: day(-14), closeAt: addDays(firstDow(NEXT, 6), -2) },
    tennis: { name: 'Tennis nhập môn', sport: 'Tennis', coach: c5, room: 'TEN-01', capacity: 10, fee: 2400000, dows: [1, 4], shift: 'S5', start: firstDow(NEXT, 1), total: 12, status: 'OPEN', description: 'Cầm vợt, forehand, backhand và giao bóng cơ bản.', openAt: day(-14), closeAt: addDays(firstDow(NEXT, 1), -2) },
    boxing: { name: 'Boxing thể lực & tự vệ', sport: 'Boxing', coach: c6, room: 'BOX-01', capacity: 12, fee: 1600000, dows: [3, 6], shift: 'S7', start: firstDow(NEXT, 3), total: 12, status: 'OPEN', description: 'Kỹ thuật đấm cơ bản, phòng thủ và bài thể lực cường độ cao.', openAt: day(-14), closeAt: addDays(firstDow(NEXT, 3), -2) },
    swimAdvanced: { name: 'Bơi sải nâng cao', sport: 'Bơi lội', coach: c1, room: 'POOL-01', capacity: 10, fee: 2000000, dows: [2, 4], shift: 'S7', start: firstDow(monthStart(TODAY, 2), 2), total: 16, status: 'DRAFT', description: 'Hoàn thiện kỹ thuật sải, quay đầu và bơi 1.500m.', openAt: day(20), closeAt: addDays(firstDow(monthStart(TODAY, 2), 2), -2), noSessions: true },
    morningGym: { name: 'Gym buổi sáng (đã hủy)', sport: 'Gym', coach: c6, room: 'GYM-01', capacity: 12, fee: 1800000, dows: [1, 3], shift: 'S1', start: firstDow(NEXT, 1), total: 12, status: 'CANCELLED', description: 'Lớp bị hủy do không đủ học viên.', openAt: day(-30), closeAt: day(-3), noSessions: true },
  }
  const classes: Record<string, { id: number; def: ClassDef; sessions: { id: number; startsAt: Date; endsAt: Date; status: string }[] }> = {}
  for (const [key, def] of Object.entries(classDefs)) {
    const dates = occurrences(def.start, def.dows, def.total)
    const shift = SHIFT[def.shift]!
    const created = await prisma.groupClass.create({
      data: {
        sportId: sport[def.sport]!, coachId: def.coach, name: def.name, description: def.description, capacity: def.capacity, totalSessions: def.total, sessionsPerWeek: def.dows.length,
        tuitionFee: def.fee, registrationOpenAt: at(def.openAt, '08:00'), registrationCloseAt: at(def.closeAt, '23:59'), startDate: dates[0]!, endDate: dates[dates.length - 1]!, status: def.status, createdAt: at(addDays(def.openAt, -3), '10:00'),
      },
    })
    const sessions = []
    if (!def.noSessions) {
      for (const date of dates) {
        const startsAt = at(date, shift.startTime)
        const endsAt = at(date, shift.endTime)
        sessions.push(await prisma.classSession.create({ data: { classId: created.id, roomId: room[def.room]!, startsAt, endsAt, status: endsAt < NOW ? 'COMPLETED' : 'SCHEDULED' } }))
      }
    }
    classes[key] = { id: created.id, def, sessions }
  }

  // Đăng ký + thanh toán. Lớp đã chạy: thanh toán trước ngày khai giảng; lớp tháng sau: thanh toán trong 2 tuần qua.
  const registrations: Record<string, { id: number; memberId: number; itemId?: number; paymentId?: number }[]> = {}
  async function register(key: string, memberNs: number[], channelOf: (i: number) => 'ONLINE' | 'COUNTER' | 'WALLET', promotionOf: (i: number) => Promotion | undefined = () => undefined) {
    const cls = classes[key]!
    registrations[key] = []
    for (const [i, n] of memberNs.entries()) {
      const registeredAt = cls.def.start > TODAY ? at(day(-12 + i), '20:30') : at(addDays(cls.def.start, -25 + i * 2), '19:45')
      const reg = await prisma.classRegistration.create({ data: { memberId: M(n), classId: cls.id, status: 'CONFIRMED', registeredAt, price: cls.def.fee } })
      const paid = await paidOrder({ memberId: M(n), line: { itemType: 'GROUP_CLASS', name: cls.def.name, unitPrice: cls.def.fee, classRegistrationId: reg.id }, paidAt: minutes(registeredAt, 6), channel: channelOf(i), collectedById: i % 2 ? r1 : r2, promotion: promotionOf(i) })
      registrations[key]!.push({ id: reg.id, memberId: M(n), itemId: paid.item.id, paymentId: paid.payment.id })
    }
  }
  await register('swim', [1, 2, 4, 6, 7, 9, 10, 12, 13], (i) => (i % 3 === 0 ? 'COUNTER' : 'ONLINE'), (i) => (i === 2 ? promo.swim : undefined))
  await register('gym', [2, 3, 5, 6, 7, 8, 9, 11, 13, 14], (i) => (i % 2 ? 'ONLINE' : 'COUNTER'), (i) => (i === 4 ? promo.sportigo10 : undefined))
  await register('yoga', [1, 4, 5, 8, 9, 10, 12, 14], (i) => (i % 2 ? 'COUNTER' : 'ONLINE'))
  await register('badminton', [2, 3, 5, 7, 11], () => 'ONLINE')
  await register('tennis', [4, 7, 8, 12], (i) => (i === 2 ? 'WALLET' : 'ONLINE'))
  await register('boxing', [1, 3, 13], (i) => (i === 0 ? 'ONLINE' : 'COUNTER'))

  // Đăng ký đang chờ thanh toán / đã hủy / hết hạn
  const tennisPending = await prisma.classRegistration.create({ data: { memberId: M(6), classId: classes.tennis!.id, status: 'PENDING_PAYMENT', registeredAt: hours(NOW, -2), price: classDefs.tennis!.fee } })
  await createOrder({ memberId: M(6), line: { itemType: 'GROUP_CLASS', name: classDefs.tennis!.name, unitPrice: classDefs.tennis!.fee, classRegistrationId: tennisPending.id }, createdAt: hours(NOW, -2), status: 'PENDING_PAYMENT', expiresAt: hours(NOW, 22) })
  const badmintonCancelled = await prisma.classRegistration.create({ data: { memberId: M(14), classId: classes.badminton!.id, status: 'CANCELLED', registeredAt: at(day(-9), '12:00'), cancelledAt: hours(NOW, -1), price: classDefs.badminton!.fee } })
  await createOrder({ memberId: M(14), line: { itemType: 'GROUP_CLASS', name: classDefs.badminton!.name, unitPrice: classDefs.badminton!.fee, classRegistrationId: badmintonCancelled.id }, createdAt: at(day(-9), '12:00'), status: 'CANCELLED' })
  const boxingExpired = await prisma.classRegistration.create({ data: { memberId: M(9), classId: classes.boxing!.id, status: 'CANCELLED', registeredAt: at(day(-6), '22:00'), cancelledAt: at(day(-6), '22:15'), price: classDefs.boxing!.fee } })
  const expired = await createOrder({ memberId: M(9), line: { itemType: 'GROUP_CLASS', name: classDefs.boxing!.name, unitPrice: classDefs.boxing!.fee, classRegistrationId: boxingExpired.id }, createdAt: at(day(-6), '22:00'), status: 'EXPIRED', expiresAt: at(day(-6), '22:15') })
  const failed = await prisma.payment.create({ data: { orderId: expired.order.id, paymentMethodId: methodIds.VNPAY!, reference: `VNP${ymd(day(-6))}${String(expired.order.id).padStart(6, '0')}`, amount: expired.final, channel: 'ONLINE', status: 'FAILED', createdAt: at(day(-6), '22:01') } })
  await prisma.onlineTransaction.create({ data: { paymentId: failed.id, provider: 'VNPAY', status: 'FAILED', processedAt: at(day(-6), '22:05'), responsePayload: { vnp_ResponseCode: '24', message: 'Khách hàng hủy giao dịch' } } })

  // Danh sách chờ lớp cầu lông (đã đủ 5/6 + 1 chỗ vừa trống do hủy → đang mời member1)
  const offerAt = minutes(NOW, -15)
  const offered = await prisma.classWaitlist.create({ data: { memberId: M(1), classId: classes.badminton!.id, status: 'OFFERED', joinedAt: at(day(-8), '10:00'), offeredAt: offerAt, offerExpiresAt: hours(offerAt, 2) } })
  await prisma.classWaitlistInvitation.create({ data: { waitlistId: offered.id, status: 'OFFERED', offeredAt: offerAt, expiresAt: hours(offerAt, 2) } })
  const expiredWait = await prisma.classWaitlist.create({ data: { memberId: M(13), classId: classes.badminton!.id, status: 'EXPIRED', joinedAt: at(day(-10), '09:00'), offeredAt: at(day(-4), '08:00'), offerExpiresAt: at(day(-4), '10:00') } })
  await prisma.classWaitlistInvitation.create({ data: { waitlistId: expiredWait.id, status: 'EXPIRED', offeredAt: at(day(-4), '08:00'), expiresAt: at(day(-4), '10:00'), failureReason: 'NO_RESPONSE' } })
  await prisma.classWaitlist.create({ data: { memberId: M(10), classId: classes.badminton!.id, status: 'WAITING', joinedAt: at(day(-7), '18:00') } })
  await prisma.classWaitlist.create({ data: { memberId: M(12), classId: classes.badminton!.id, status: 'WAITING', joinedAt: at(day(-3), '07:30') } })

  // Điều phối buổi học tương lai: dạy thay, Manager hủy, đổi lịch, báo nghỉ
  const futureOf = (key: string) => classes[key]!.sessions.filter((s) => s.startsAt > NOW)
  const pastInCur = (key: string) => classes[key]!.sessions.filter((s) => s.endsAt < NOW && s.startsAt >= at(CUR, '00:00'))
  const [swimF0, swimF1, swimF2] = futureOf('swim')
  if (swimF0) await prisma.classSession.update({ where: { id: swimF0.id }, data: { coachId: c7, replacedCoachId: c1, coachChangeReason: 'HLV chính tham gia tập huấn trọng tài bơi', coachChangedById: manager.id, coachChangedAt: hours(NOW, -20), note: 'HLV Hoàng Mai Lan dạy thay' } })
  if (swimF1) await prisma.classSession.update({ where: { id: swimF1.id }, data: { status: 'CANCELLED', cancelReason: 'Bảo trì hệ thống lọc nước hồ bơi', cancelledAt: hours(NOW, -30), cancelledById: manager.id } })
  if (swimF2) await prisma.coachAbsenceRequest.create({ data: { sessionId: swimF2.id, coachId: c1, reason: 'Có lịch khám sức khỏe định kỳ', status: 'PENDING', requestedAt: hours(NOW, -5) } })
  const swimPast = pastInCur('swim')[0]
  if (swimPast) await prisma.coachAbsenceRequest.create({ data: { sessionId: swimPast.id, coachId: c1, reason: 'Việc gia đình đột xuất', status: 'REJECTED', requestedAt: hours(swimPast.startsAt, -30), reviewedById: manager.id, reviewedAt: hours(swimPast.startsAt, -26), reviewReason: 'Không tìm được HLV thay trong thời gian ngắn, nhờ anh sắp xếp.' } })

  const [gymF0, gymF1, gymF2] = futureOf('gym')
  if (gymF0) {
    await prisma.classSession.update({ where: { id: gymF0.id }, data: { status: 'CANCELLED', coachAbsent: true, coachChangeReason: 'Chấn thương cổ tay, bác sĩ yêu cầu nghỉ 1 tuần', coachChangedAt: hours(NOW, -26), coachChangedById: manager.id } })
    const makeupDay = addDays(centerDateOnly(gymF0.startsAt), 2)
    const makeup = await prisma.classSession.create({ data: { classId: classes.gym!.id, roomId: room['GYM-01']!, coachId: c6, startsAt: at(makeupDay, SHIFT.S6!.startTime), endsAt: at(makeupDay, SHIFT.S6!.endTime), status: 'SCHEDULED', note: `Buổi bù cho buổi #${gymF0.id}` } })
    await prisma.coachAbsenceRequest.create({ data: { sessionId: gymF0.id, coachId: c2, reason: 'Chấn thương cổ tay, bác sĩ yêu cầu nghỉ 1 tuần', status: 'APPROVED', requestedAt: hours(NOW, -30), reviewedById: manager.id, reviewedAt: hours(NOW, -26), reviewReason: 'Đã xếp HLV Võ Đức Mạnh dạy bù', makeupSessionId: makeup.id, makeupCreatedAt: hours(NOW, -25) } })
  }
  if (gymF1) {
    const newDay = addDays(centerDateOnly(gymF1.startsAt), 1)
    const newStartsAt = at(newDay, SHIFT.S7!.startTime)
    await prisma.classSession.update({ where: { id: gymF1.id }, data: { startsAt: newStartsAt, endsAt: at(newDay, SHIFT.S7!.endTime) } })
    await prisma.scheduleChange.create({ data: { classSessionId: gymF1.id, changedById: manager.id, oldStartsAt: gymF1.startsAt, newStartsAt, oldRoomId: room['GYM-01'], newRoomId: room['GYM-01'], reason: 'Studio sức mạnh có sự kiện thi đấu nội bộ', createdAt: hours(NOW, -48) } })
  }
  if (gymF2) await prisma.coachAbsenceRequest.create({ data: { sessionId: gymF2.id, coachId: c2, reason: 'Tham gia khóa đào tạo PT nâng cao', status: 'PENDING', requestedAt: hours(NOW, -10) } })

  // Điểm danh + đánh giá cho mọi buổi đã diễn ra
  let attendanceCount = 0
  for (const key of ['swim', 'gym', 'yoga']) {
    const cls = classes[key]!
    const done = (await prisma.classSession.findMany({ where: { classId: cls.id, status: 'COMPLETED' }, orderBy: { startsAt: 'asc' } }))
    for (const session of done) {
      for (const reg of registrations[key]!) {
        const roll = rand()
        const status = roll < 0.82 ? 'PRESENT' : roll < 0.9 ? 'LATE' : roll < 0.96 ? 'ABSENT' : 'EXCUSED'
        await prisma.sessionAttendance.create({ data: { registrationId: reg.id, classSessionId: session.id, status, checkedAt: status === 'ABSENT' || status === 'EXCUSED' ? null : minutes(session.startsAt, status === 'LATE' ? 12 : 2), note: status === 'EXCUSED' ? 'Đã xin phép trước' : status === 'LATE' ? 'Đến muộn 10 phút' : null, markedById: session.coachId ?? cls.def.coach, createdAt: minutes(session.endsAt, 5), updatedAt: minutes(session.endsAt, 5) } })
        attendanceCount += 1
      }
    }
    // Đánh giá giữa khóa và cuối khóa (lớp đã xong) / gần nhất (lớp đang chạy)
    const checkpoints = key === 'yoga' ? [done[Math.floor(done.length / 2)], done[done.length - 1]] : [done[Math.min(5, done.length - 1)]]
    for (const [ci, session] of checkpoints.entries()) {
      if (!session) continue
      for (const reg of registrations[key]!) {
        await createAssessment({ memberId: reg.memberId, coachId: cls.def.coach, sportId: sport[cls.def.sport]!, date: centerDateOnly(session.startsAt), progress: (ci + 1) / checkpoints.length, comment: ci === checkpoints.length - 1 && key === 'yoga' ? 'Hoàn thành khóa, tư thế ổn định và kiểm soát hơi thở tốt.' : 'Tiến bộ đều, cần chú ý giữ nhịp thở và tư thế.', recommendation: 'Duy trì tập 3 buổi/tuần.', classRegistrationId: reg.id, classSessionId: session.id, createdAt: minutes(session.endsAt, 30) })
      }
    }
  }

  /* ---------- Giáo án ---------- */
  async function workoutPlan(input: { sport: string; coach: number; name: string; level: string; weeks: number; perWeek: number; status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'; description: string; topics: string[] }) {
    const created = await prisma.workoutPlan.create({ data: { sportId: sport[input.sport]!, createdById: input.coach, name: input.name, level: input.level, description: input.description, durationWeeks: input.weeks, status: input.status, createdAt: day(-90) } })
    for (let week = 1; week <= input.weeks; week += 1) {
      for (let session = 1; session <= input.perWeek; session += 1) {
        const topic = input.topics[(week - 1) % input.topics.length]!
        await prisma.workoutPlanItem.create({ data: { workoutPlanId: created.id, weekNumber: week, sessionNumber: session, itemOrder: 1, title: `Khởi động & ${topic.toLowerCase()}`, content: `Khởi động 10 phút, luyện ${topic.toLowerCase()} theo nhóm bài tuần ${week}.`, durationMinutes: 30, intensity: week <= input.weeks / 3 ? 'LOW' : week <= (2 * input.weeks) / 3 ? 'MEDIUM' : 'HIGH' } })
        await prisma.workoutPlanItem.create({ data: { workoutPlanId: created.id, weekNumber: week, sessionNumber: session, itemOrder: 2, title: `Bài chính tuần ${week}`, content: 'Bài tập chính theo giáo án, nghỉ 60–90 giây giữa các hiệp.', durationMinutes: 45, sets: 3 + Math.floor(week / 4), repetitions: 10 + (week % 3) * 2, intensity: week % 2 ? 'MEDIUM' : 'HIGH', note: 'Điều chỉnh theo thể trạng hội viên.' } })
      }
    }
    return created
  }
  const planSwim = await workoutPlan({ sport: 'Bơi lội', coach: c1, name: 'Bơi nền tảng 12 tuần', level: 'BEGINNER', weeks: 12, perWeek: 2, status: 'ACTIVE', description: 'Từ làm quen nước đến bơi ếch – sải 200m liên tục.', topics: ['Thở và nổi', 'Đạp chân ếch', 'Quạt tay ếch', 'Phối hợp ếch', 'Đập chân sải', 'Tay sải'] })
  const planSwimFast = await workoutPlan({ sport: 'Bơi lội', coach: c1, name: 'Bơi cấp tốc 4 tuần', level: 'BEGINNER', weeks: 4, perWeek: 2, status: 'ACTIVE', description: 'Biết bơi ếch an toàn sau 8 buổi.', topics: ['Thở và nổi', 'Chân ếch', 'Tay ếch', 'Phối hợp'] })
  const planGym = await workoutPlan({ sport: 'Gym', coach: c2, name: 'Gym sức mạnh 12 tuần', level: 'INTERMEDIATE', weeks: 12, perWeek: 2, status: 'ACTIVE', description: 'Tăng sức mạnh 5 động tác chính, theo dõi 1RM.', topics: ['Squat', 'Deadlift', 'Bench press', 'Row', 'Overhead press', 'Core'] })
  const planYoga = await workoutPlan({ sport: 'Yoga', coach: c3, name: 'Yoga linh hoạt 12 tuần', level: 'BEGINNER', weeks: 12, perWeek: 1, status: 'ACTIVE', description: 'Mở hông, giãn gân kheo và cột sống.', topics: ['Hơi thở', 'Chào mặt trời', 'Mở hông', 'Vặn xoắn', 'Thăng bằng'] })
  await workoutPlan({ sport: 'Tennis', coach: c5, name: 'Tennis nhập môn 6 tuần', level: 'BEGINNER', weeks: 6, perWeek: 2, status: 'DRAFT', description: 'Đang soạn.', topics: ['Cầm vợt', 'Forehand', 'Backhand'] })
  await workoutPlan({ sport: 'Gym', coach: c2, name: 'Gym giảm mỡ (bản cũ)', level: 'BEGINNER', weeks: 8, perWeek: 3, status: 'ARCHIVED', description: 'Đã thay bằng giáo án mới.', topics: ['Cardio', 'Circuit'] })
  await workoutPlan({ sport: 'Boxing', coach: c6, name: 'Boxing cơ bản 8 tuần', level: 'BEGINNER', weeks: 8, perWeek: 2, status: 'INACTIVE', description: 'Tạm ngưng để cập nhật.', topics: ['Thế đứng', 'Jab – Cross', 'Hook', 'Phòng thủ'] })

  /* ---------- Khóa 1-1 ---------- */
  const courseInput = [
    ['swim24', 'Bơi 1-1 cơ bản 24 buổi', 'Bơi lội', 24, 90, 150, 7200000, 'ACTIVE', [c1, c7]],
    ['swim8', 'Bơi 1-1 cấp tốc 8 buổi', 'Bơi lội', 8, 90, 45, 2600000, 'ACTIVE', [c1]],
    ['gym24', 'PT Gym 1-1 24 buổi', 'Gym', 24, 90, 120, 9600000, 'ACTIVE', [c2, c6]],
    ['yoga12', 'Yoga trị liệu 1-1 12 buổi', 'Yoga', 12, 90, 100, 4200000, 'ACTIVE', [c3, c7]],
    ['tennis10', 'Tennis 1-1 10 buổi', 'Tennis', 10, 90, 75, 5000000, 'ACTIVE', [c5]],
    ['boxing10', 'Boxing 1-1 10 buổi', 'Boxing', 10, 90, 75, 4500000, 'DRAFT', [c6]],
  ] as const
  const course: Record<string, { id: number; name: string; price: number; sessions: number; validity: number }> = {}
  for (const [key, name, sportName, sessions, duration, validity, price, status, coachIds] of courseInput) {
    const created = await prisma.privateCourse.create({ data: { sportId: sport[sportName]!, name, description: `Lịch cố định hằng tuần, giáo án và đánh giá tiến độ riêng. ${sessions} buổi, ${duration} phút/buổi.`, totalSessions: sessions, sessionDurationMinutes: duration, validityDays: validity, price, status, createdAt: day(-200) } })
    for (const [i, coachId] of coachIds.entries()) await prisma.coachPrivateCourse.create({ data: { coachId, privateCourseId: created.id, customPrice: i === 1 ? price - 400000 : null } })
    course[key] = { id: created.id, name, price, sessions, validity }
  }

  type EnrollmentDef = { member: number; course: string; coach: number; room: string; dows: number[]; shift: string; start: Date; channel: 'ONLINE' | 'COUNTER'; plan?: number; status: 'ACTIVE' | 'COMPLETED' | 'PENDING_PAYMENT'; promotion?: Promotion }
  const enrollmentDefs: Record<string, EnrollmentDef> = {
    e1: { member: 1, course: 'swim24', coach: c1, room: 'POOL-01', dows: [2, 4], shift: 'S4', start: firstDow(PREV, 2), channel: 'ONLINE', plan: planSwim.id, status: 'ACTIVE', promotion: promo.welcome },
    e2: { member: 2, course: 'gym24', coach: c2, room: 'GYM-01', dows: [1, 5], shift: 'S4', start: firstDow(PREV, 1), channel: 'COUNTER', plan: planGym.id, status: 'ACTIVE' },
    e3: { member: 3, course: 'yoga12', coach: c3, room: 'YOGA-01', dows: [3], shift: 'S4', start: firstDow(day(3), 3), channel: 'ONLINE', plan: planYoga.id, status: 'ACTIVE' },
    e4: { member: 4, course: 'swim8', coach: c1, room: 'POOL-01', dows: [6], shift: 'S2', start: firstDow(day(4), 6), channel: 'ONLINE', status: 'PENDING_PAYMENT', promotion: promo.sportigo10 },
    e5: { member: 5, course: 'swim8', coach: c1, room: 'POOL-01', dows: [3, 6], shift: 'S2', start: firstDow(PREV, 3), channel: 'ONLINE', plan: planSwimFast.id, status: 'COMPLETED' },
  }
  const enrollments: Record<string, { id: number; def: EnrollmentDef; schedules: { id: number; dow: number }[]; itemId?: number; paymentId?: number }> = {}
  for (const [key, def] of Object.entries(enrollmentDefs)) {
    const c = course[def.course]!
    const shift = SHIFT[def.shift]!
    const dates = occurrences(def.start, def.dows, c.sessions)
    const expiryDate = addDays(def.start, c.validity)
    const effectiveTo = def.status === 'COMPLETED' ? dates[dates.length - 1]! : expiryDate
    const enrolledAt = def.status === 'PENDING_PAYMENT' ? hours(NOW, -1) : def.start > TODAY ? at(day(-3), '20:00') : at(addDays(def.start, -6), '20:00')
    const enrollment = await prisma.privateCourseEnrollment.create({ data: { memberId: M(def.member), privateCourseId: c.id, coachId: def.coach, purchasedSessions: c.sessions, remainingSessions: c.sessions, purchasedPrice: c.price, startDate: def.start, expiryDate, status: def.status, enrolledAt } })
    const schedules = []
    for (const dow of def.dows) {
      const schedule = await prisma.privateCourseSchedule.create({ data: { enrollmentId: enrollment.id, roomId: room[def.room]!, dayOfWeek: dow, startTime: time(shift.startTime), endTime: time(shift.endTime), effectiveFrom: def.start, effectiveTo, status: 'ACTIVE' } })
      schedules.push({ id: schedule.id, dow })
    }
    const line: OrderLine = { itemType: 'PRIVATE_COURSE', name: c.name, unitPrice: c.price, privateEnrollmentId: enrollment.id }
    let itemId: number | undefined
    let paymentId: number | undefined
    if (def.status === 'PENDING_PAYMENT') {
      const pending = await createOrder({ memberId: M(def.member), line, createdAt: enrolledAt, status: 'PENDING_PAYMENT', expiresAt: hours(NOW, 23), promotion: def.promotion })
      await prisma.promotionReservation.create({ data: { promotionId: def.promotion!.id, memberId: M(def.member), orderId: pending.order.id, status: 'ACTIVE', expiresAt: hours(NOW, 23) } })
    } else {
      const paid = await paidOrder({ memberId: M(def.member), line, paidAt: minutes(enrolledAt, 5), channel: def.channel, collectedById: r1, promotion: def.promotion })
      itemId = paid.item.id
      paymentId = paid.payment.id
    }
    if (def.plan) await prisma.planPrivateEnrollment.create({ data: { enrollmentId: enrollment.id, workoutPlanId: def.plan, assignedById: def.coach, assignedAt: minutes(enrolledAt, 60 * 24), status: def.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE' } })
    enrollments[key] = { id: enrollment.id, def, schedules, itemId, paymentId }
  }
  // Khóa hết hạn thanh toán
  const lapsed = await prisma.privateCourseEnrollment.create({ data: { memberId: M(12), privateCourseId: course.yoga12!.id, coachId: c3, purchasedSessions: 12, remainingSessions: 12, purchasedPrice: course.yoga12!.price, startDate: day(5), expiryDate: day(105), status: 'CANCELLED', enrolledAt: at(day(-4), '21:00') } })
  await createOrder({ memberId: M(12), line: { itemType: 'PRIVATE_COURSE', name: course.yoga12!.name, unitPrice: course.yoga12!.price, privateEnrollmentId: lapsed.id }, createdAt: at(day(-4), '21:00'), status: 'EXPIRED', expiresAt: at(day(-4), '21:15') })

  // Buổi 1-1 đã diễn ra: tháng trước xác nhận hết (để chốt lương); tháng này có buổi chờ xác nhận, tranh chấp, bị hủy, dời lịch
  let privateAttendanceCount = 0
  for (const [key, enrollment] of Object.entries(enrollments)) {
    const def = enrollment.def
    if (def.status === 'PENDING_PAYMENT') continue
    const shift = SHIFT[def.shift]!
    const dates = occurrences(def.start, def.dows, course[def.course]!.sessions).filter((d) => at(d, shift.endTime) < NOW)
    const scheduleOf = (d: Date) => enrollment.schedules.find((s) => s.dow === d.getUTCDay())!.id
    const curDates = dates.filter((d) => d >= CUR)
    const cancelledDate = key === 'e1' ? curDates[0] : undefined
    const disputedDate = key === 'e2' ? curDates[curDates.length - 2] : undefined
    const rejectedDate = key === 'e2' ? curDates[0] : undefined
    if (cancelledDate) await prisma.privateCourseScheduleException.create({ data: { scheduleId: scheduleOf(cancelledDate), sessionDate: cancelledDate, action: 'CANCELLED', reason: 'Hội viên đi công tác, báo trước 24 giờ', changedAt: at(addDays(cancelledDate, -2), '09:00') } })
    const confirmed: { id: number; endsAt: Date; date: Date }[] = []
    for (const [index, date] of dates.entries()) {
      if (date === cancelledDate) continue
      const startsAt = at(date, shift.startTime)
      const endsAt = at(date, shift.endTime)
      const isLast = index === dates.length - 1 && date >= CUR
      const status = date === disputedDate ? 'DISPUTED' : date === rejectedDate ? 'REJECTED' : isLast && def.status === 'ACTIVE' ? 'PENDING_CONFIRMATION' : 'CONFIRMED'
      const attendance = await prisma.privateCourseAttendance.create({
        data: {
          scheduleId: scheduleOf(date), sessionDate: date, startsAt, endsAt, completedAt: minutes(endsAt, 3), markedById: def.coach, status,
          confirmedAt: status === 'CONFIRMED' ? hours(endsAt, 5) : null,
          disputeReason: status === 'DISPUTED' ? 'Tôi không tham gia buổi này, HLV điểm danh nhầm.' : status === 'REJECTED' ? 'Buổi học bị dời nhưng vẫn được ghi nhận.' : null,
          resolvedById: status === 'REJECTED' ? manager.id : null, resolvedAt: status === 'REJECTED' ? hours(endsAt, 30) : null,
          resolutionNote: status === 'REJECTED' ? 'Đã kiểm tra camera, hội viên không có mặt. Không trừ buổi.' : null,
        },
      })
      privateAttendanceCount += 1
      if (status === 'CONFIRMED') confirmed.push({ id: attendance.id, endsAt, date })
    }
    await prisma.privateCourseEnrollment.update({ where: { id: enrollment.id }, data: { remainingSessions: course[def.course]!.sessions - confirmed.length } })
    // Tick bài giáo án đã hoàn thành theo thứ tự buổi
    const assignment = await prisma.planPrivateEnrollment.findFirst({ where: { enrollmentId: enrollment.id } })
    if (assignment) {
      const items = await prisma.workoutPlanItem.findMany({ where: { workoutPlanId: assignment.workoutPlanId }, orderBy: [{ weekNumber: 'asc' }, { sessionNumber: 'asc' }, { itemOrder: 'asc' }] })
      const slots = [...new Set(items.map((item) => `${item.weekNumber}:${item.sessionNumber}`))]
      for (const [i, attendance] of confirmed.entries()) {
        const slot = slots[i]
        if (!slot) break
        for (const item of items.filter((v) => `${v.weekNumber}:${v.sessionNumber}` === slot)) {
          await prisma.workoutPlanItemCompletion.create({ data: { planAssignmentId: assignment.id, workoutPlanItemId: item.id, privateCourseAttendanceId: attendance.id, completedById: def.coach, completedAt: minutes(attendance.endsAt, 2), note: i % 3 === 0 ? 'Hoàn thành tốt' : null } })
        }
      }
    }
    // Đánh giá mỗi ~4 buổi
    const sportName = courseInput.find((v) => v[0] === def.course)![2]
    for (const [i, attendance] of confirmed.entries()) {
      if ((i + 1) % 4 !== 0) continue
      await createAssessment({ memberId: M(def.member), coachId: def.coach, sportId: sport[sportName]!, date: attendance.date, progress: Math.min(1, (i + 1) / course[def.course]!.sessions + 0.2), comment: 'Kỹ thuật tiến bộ rõ, cần duy trì đều đặn.', recommendation: 'Tăng dần cường độ ở tuần tiếp theo.', privateEnrollmentId: enrollment.id, privateCourseAttendanceId: attendance.id, createdAt: minutes(attendance.endsAt, 20) })
    }
  }
  // Dời 1 buổi 1-1 tương lai + báo nghỉ buổi 1-1
  const e1 = enrollments.e1!
  const e1Next = occurrences(TODAY, e1.def.dows, 3).filter((d) => at(d, SHIFT.S4!.startTime) > NOW)
  if (e1Next[1]) {
    const moved = addDays(e1Next[1], 1)
    await prisma.privateCourseScheduleException.create({ data: { scheduleId: e1.schedules.find((s) => s.dow === e1Next[1]!.getUTCDay())!.id, sessionDate: e1Next[1], action: 'RESCHEDULED', rescheduledStartsAt: at(moved, SHIFT.S5!.startTime), rescheduledEndsAt: at(moved, SHIFT.S5!.endTime), newRoomId: room['POOL-01'], reason: 'Hội viên xin dời sang chiều hôm sau', changedAt: hours(NOW, -6) } })
  }
  const e2 = enrollments.e2!
  const e2Next = occurrences(day(1), e2.def.dows, 2)[1]
  if (e2Next) await prisma.privateCoachAbsenceRequest.create({ data: { scheduleId: e2.schedules.find((s) => s.dow === e2Next.getUTCDay())!.id, sessionDate: e2Next, coachId: c2, reason: 'Tham gia khóa đào tạo PT nâng cao', status: 'PENDING', requestedAt: hours(NOW, -9), originalStartsAt: at(e2Next, SHIFT.S4!.startTime), originalEndsAt: at(e2Next, SHIFT.S4!.endTime) } })

  /* ---------- Hoàn tiền ---------- */
  const boxingReg = registrations.boxing![0]! // member1
  await prisma.classRegistration.update({ where: { id: boxingReg.id }, data: { status: 'CANCELLED', cancelledAt: at(day(-5), '08:30') } })
  const refundCompleted = await prisma.refundRequest.create({ data: { paymentId: boxingReg.paymentId, orderItemId: boxingReg.itemId!, memberId: M(1), requestedAmount: classDefs.boxing!.fee, reason: 'Trùng lịch làm việc ca tối, xin hủy lớp boxing.', status: 'APPROVED', requestedAt: at(day(-5), '08:35'), reviewedById: manager.id, reviewedAt: at(day(-4), '10:00'), reviewNote: 'Hủy trước khai giảng, hoàn 90% theo chính sách.', approvedAmount: Math.round(classDefs.boxing!.fee * 0.9) } })
  await completeRefund(refundCompleted.id, manager.id)

  const tennisReg = registrations.tennis!.find((r) => r.memberId === M(7))!
  await prisma.classRegistration.update({ where: { id: tennisReg.id }, data: { status: 'CANCELLED', cancelledAt: at(day(-2), '19:00') } })
  await prisma.refundRequest.create({ data: { paymentId: tennisReg.paymentId, orderItemId: tennisReg.itemId!, memberId: M(7), requestedAmount: classDefs.tennis!.fee, reason: 'Muốn chuyển sang khóa tennis 1-1.', status: 'APPROVED', requestedAt: at(day(-2), '19:05'), reviewedById: manager.id, reviewedAt: hours(NOW, -4), reviewNote: 'Đồng ý hoàn 100% vì chưa khai giảng.', approvedAmount: classDefs.tennis!.fee } })
  const yogaReg = registrations.yoga!.find((r) => r.memberId === M(9))!
  await prisma.refundRequest.create({ data: { paymentId: yogaReg.paymentId, orderItemId: yogaReg.itemId!, memberId: M(9), requestedAmount: 300000, reason: 'Vắng 3 buổi cuối do ốm, xin hoàn một phần học phí.', status: 'REQUESTED', requestedAt: hours(NOW, -20) } })
  const gymReg = registrations.gym!.find((r) => r.memberId === M(3))!
  await prisma.refundRequest.create({ data: { paymentId: gymReg.paymentId, orderItemId: gymReg.itemId!, memberId: M(3), requestedAmount: 800000, reason: 'Chấn thương đầu gối, không thể tiếp tục tập.', status: 'UNDER_REVIEW', requestedAt: at(day(-3), '14:00'), reviewedById: manager.id, reviewedAt: at(day(-2), '09:00'), reviewNote: 'Đang chờ giấy xác nhận của bác sĩ.' } })
  const member5Item = await prisma.orderItem.findFirstOrThrow({ where: { memberSubscriptionId: member5Sub.sub.id }, include: { order: { include: { payments: true } } } })
  await prisma.refundRequest.create({ data: { paymentId: member5Item.order.payments[0]!.id, orderItemId: member5Item.id, memberId: M(5), requestedAmount: 550000, reason: 'Ít đến phòng tập, muốn hoàn phần còn lại.', status: 'REJECTED', requestedAt: at(day(-15), '11:00'), reviewedById: manager.id, reviewedAt: at(day(-14), '16:00'), reviewNote: 'Gói đã sử dụng quá 50% thời hạn, không thuộc diện hoàn tiền.' } })

  /* ---------- Ca làm lễ tân & chấm công ---------- */
  // Lễ tân 1: ca sáng T2–T7; Lễ tân 2: ca chiều T3–CN. Tháng trước chấm công đủ để chốt lương.
  const shiftIds: { id: number; staffId: number; date: Date; startsAt: Date; endsAt: Date }[] = []
  for (let d = PREV; d <= day(14); d = addDays(d, 1)) {
    const dow = d.getUTCDay()
    const plans: [number, string, string][] = []
    if (dow !== 0) plans.push([r1, '06:00', '14:00'])
    if (dow !== 1) plans.push([r2, '14:00', '22:00'])
    for (const [staffId, from, to] of plans) {
      const startsAt = at(d, from)
      const endsAt = at(d, to)
      const clockInAt = startsAt < NOW ? minutes(startsAt, randInt(-10, 8)) : null
      const clockOutAt = endsAt < NOW ? minutes(endsAt, randInt(-3, 15)) : null
      const created = await prisma.staffShift.create({ data: { staffId, startsAt, endsAt, clockInAt, clockOutAt, createdById: manager.id, note: dow === 6 || dow === 0 ? 'Cuối tuần đông khách' : null, createdAt: at(addDays(monthStart(d), -5), '09:00') } })
      shiftIds.push({ id: created.id, staffId, date: d, startsAt, endsAt })
    }
  }
  const curPastShifts = shiftIds.filter((s) => s.date >= CUR && s.endsAt < NOW)
  const missingOut = curPastShifts.filter((s) => s.staffId === r1).at(-2)
  if (missingOut) {
    await prisma.staffShift.update({ where: { id: missingOut.id }, data: { clockOutAt: null } })
    await prisma.timeClockAdjustment.create({ data: { shiftId: missingOut.id, requestedById: r1, clockOutAt: minutes(missingOut.endsAt, 5), oldClockOutAt: null, reason: 'Quên bấm giờ ra do bàn giao ca gấp', status: 'PENDING', createdAt: minutes(missingOut.endsAt, 60 * 15) } })
  }
  const approvedFix = curPastShifts.filter((s) => s.staffId === r2)[1]
  if (approvedFix) {
    const old = await prisma.staffShift.findUniqueOrThrow({ where: { id: approvedFix.id } })
    const corrected = minutes(approvedFix.startsAt, -2)
    await prisma.staffShift.update({ where: { id: approvedFix.id }, data: { clockInAt: corrected } })
    await prisma.timeClockAdjustment.create({ data: { shiftId: approvedFix.id, requestedById: r2, clockInAt: corrected, oldClockInAt: old.clockInAt, reason: 'Máy chấm công lỗi, đến đúng giờ nhưng hệ thống ghi muộn', status: 'APPROVED', reviewedById: manager.id, reviewedAt: hours(approvedFix.endsAt, 16), reviewNote: 'Đã đối chiếu camera', createdAt: hours(approvedFix.endsAt, 2) } })
  }
  const rejectedFix = curPastShifts.filter((s) => s.staffId === r2)[3]
  if (rejectedFix) {
    const old = await prisma.staffShift.findUniqueOrThrow({ where: { id: rejectedFix.id } })
    await prisma.timeClockAdjustment.create({ data: { shiftId: rejectedFix.id, requestedById: r2, clockOutAt: minutes(rejectedFix.endsAt, 45), oldClockOutAt: old.clockOutAt, reason: 'Ở lại hỗ trợ khách sau giờ', status: 'REJECTED', reviewedById: manager.id, reviewedAt: hours(rejectedFix.endsAt, 20), reviewNote: 'Không có phân công tăng ca', createdAt: hours(rejectedFix.endsAt, 3) } })
  }
  const futureShift = shiftIds.filter((s) => s.staffId === r2 && s.startsAt > NOW)[4]
  if (futureShift) await prisma.staffShift.update({ where: { id: futureShift.id }, data: { status: 'CANCELLED', cancelReason: 'Nhân viên xin nghỉ phép, đã đổi ca' } })

  /* ---------- Lịch rảnh HLV (availability) ---------- */
  // Ca đã được phân công của từng HLV theo tháng (từ buổi nhóm + lịch 1-1)
  const assigned = new Map<string, Set<string>>() // `${coachId}:${YYYY-MM}` -> "dow:S#"
  const mark = (coachId: number, startsAt: Date) => {
    const code = shiftCodeOf(startsAt)
    if (!code) return
    const local = new Date(startsAt.getTime() + 7 * 3_600_000)
    const key = `${coachId}:${local.toISOString().slice(0, 7)}`
    if (!assigned.has(key)) assigned.set(key, new Set())
    assigned.get(key)!.add(`${local.getUTCDay()}:${code}`)
  }
  for (const session of await prisma.classSession.findMany({ where: { status: { not: 'CANCELLED' } }, include: { groupClass: true } })) mark(session.coachId ?? session.groupClass.coachId, session.startsAt)
  for (const enrollment of Object.values(enrollments)) {
    const shift = SHIFT[enrollment.def.shift]!
    for (const d of occurrences(enrollment.def.start, enrollment.def.dows, course[enrollment.def.course]!.sessions)) if (d <= monthEnd(NEXT)) mark(enrollment.def.coach, at(d, shift.startTime))
  }
  const SHIFT_ORDER = ['S2', 'S4', 'S5', 'S6', 'S7', 'S3', 'S1']
  function selectionsFor(coachId: number, month: Date) {
    const taken = assigned.get(`${coachId}:${monthText(month)}`) ?? new Set<string>()
    const byDay = new Map<number, Set<string>>()
    for (const key of taken) {
      const [dow, code] = key.split(':')
      if (!byDay.has(Number(dow))) byDay.set(Number(dow), new Set())
      byDay.get(Number(dow))!.add(code!)
    }
    for (const dow of [1, 2, 3, 4, 5, 6, 0]) {
      if (byDay.size >= 5) break
      if (!byDay.has(dow)) byDay.set(dow, new Set())
    }
    for (const codes of byDay.values()) for (const code of SHIFT_ORDER) if (codes.size < 4) codes.add(code)
    const selections = [...byDay.entries()].flatMap(([dayOfWeek, codes]) => [...codes].map((shiftCode) => ({ dayOfWeek, shiftCode })))
    validateAvailabilitySelections(selections, 20)
    return { selections, taken }
  }
  async function availability(coachId: number, month: Date, status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED', rejectionReason?: string) {
    const { selections, taken } = selectionsFor(coachId, month)
    const submittedAt = status === 'DRAFT' ? null : at(addDays(month, -8), '21:00')
    const submission = await prisma.coachAvailabilitySubmission.create({
      data: {
        coachId, month, status, submittedAt, rejectionReason, revision: 1,
        reviewedAt: status === 'APPROVED' || status === 'REJECTED' ? at(addDays(month, -5), '10:00') : null,
        reviewedById: status === 'APPROVED' || status === 'REJECTED' ? manager.id : null, createdAt: at(addDays(month, -10), '20:00'),
      },
    })
    for (const selection of selections) {
      const shift = SHIFT[selection.shiftCode]!
      const approved = status === 'APPROVED'
        ? await prisma.coachAvailability.create({ data: { coachId, dayOfWeek: selection.dayOfWeek, startTime: time(shift.startTime), endTime: time(shift.endTime), effectiveFrom: month, effectiveTo: monthEnd(month), status: 'AVAILABLE' } })
        : null
      await prisma.coachAvailabilitySelection.create({ data: { submissionId: submission.id, ...selection, isAssigned: taken.has(`${selection.dayOfWeek}:${selection.shiftCode}`), approvedAvailabilityId: approved?.id } })
    }
    return { submission, selections, taken }
  }
  const activeCoaches = [c1, c2, c3, c4, c5, c6, c7]
  const curSubmissions: Record<number, Awaited<ReturnType<typeof availability>>> = {}
  for (const coachId of activeCoaches) {
    await availability(coachId, PREV, 'APPROVED')
    curSubmissions[coachId] = await availability(coachId, CUR, 'APPROVED')
  }
  const nextStatus: Record<number, ['DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED', string?]> = {
    [c1]: ['SUBMITTED'], [c2]: ['SUBMITTED'], [c3]: ['DRAFT'], [c4]: ['APPROVED'], [c5]: ['APPROVED'], [c6]: ['APPROVED'], [c7]: ['REJECTED', 'Tuần đầu tháng thiếu HLV bơi buổi sáng, nhờ chị bổ sung ca S1–S2 ngày thứ 2 và thứ 4.'],
  }
  for (const coachId of activeCoaches) await availability(coachId, NEXT, nextStatus[coachId]![0], nextStatus[coachId]![1])
  // Yêu cầu đổi ca trong tháng hiện tại
  for (const [coachId, status, reason, rejection] of [
    [c1, 'SUBMITTED', 'Thứ 6 có lịch học thêm buổi chiều, xin đổi sang thứ 7.', undefined],
    [c5, 'REJECTED', 'Muốn nghỉ ca tối thứ 3.', 'Ca tối thứ 3 đã có học viên đặt lịch 1-1, chưa thể đổi.'],
  ] as const) {
    const current = curSubmissions[coachId]!
    const free = current.selections.find((s) => !current.taken.has(`${s.dayOfWeek}:${s.shiftCode}`))!
    const used = new Set(current.selections.map((s) => `${s.dayOfWeek}:${s.shiftCode}`))
    const target = [6, 0, 5, 4].flatMap((dow) => SHIFT_ORDER.map((code) => ({ dow, code }))).find((v) => v.dow !== free.dayOfWeek && !used.has(`${v.dow}:${v.code}`))!
    await prisma.coachAvailabilityChangeRequest.create({ data: { coachId, submissionId: current.submission.id, oldDayOfWeek: free.dayOfWeek, oldShiftCode: free.shiftCode, newDayOfWeek: target.dow, newShiftCode: target.code, reason, status, submittedAt: hours(NOW, -30), reviewedAt: status === 'REJECTED' ? hours(NOW, -8) : null, reviewedById: status === 'REJECTED' ? manager.id : null, rejectionReason: rejection, affectedSummary: { sessions: 0, privateSchedules: 0 } } })
  }

  /* ---------- Lương ---------- */
  for (const [staffId, base, hired] of [[c1, 14000000, -360], [c2, 15000000, -340], [c3, 12000000, -320], [c4, 12000000, -300], [c5, 13000000, -200], [c6, 12500000, -180], [c7, 11000000, -150], [coaches[7]!, 12000000, -220], [r1, 8500000, -380], [r2, 8000000, -250]] as const) {
    await prisma.payrollCompensation.create({ data: { staffId, baseSalary: base, effectiveFromMonth: monthText(day(hired)), createdAt: day(hired) } })
  }
  await prisma.payrollCompensation.create({ data: { staffId: c1, baseSalary: 15500000, effectiveFromMonth: monthText(CUR), createdAt: at(CUR, '09:00') } }) // tăng lương từ tháng này
  for (const [staffId, name, kind, amount, from, to] of [
    [c1, 'Phụ cấp xăng xe', 'ALLOWANCE', 500000, -360, null], [c2, 'Phụ cấp chứng chỉ PT', 'ALLOWANCE', 1000000, -340, null],
    [r1, 'Phụ cấp ăn trưa', 'ALLOWANCE', 730000, -380, null], [r2, 'Phụ cấp ăn trưa', 'ALLOWANCE', 730000, -250, null],
    [c6, 'Hoàn tạm ứng', 'DEDUCTION', 1000000, -40, -40], [r2, 'Đồng phục', 'DEDUCTION', 200000, -40, -40],
  ] as const) {
    await prisma.payrollRecurringItem.create({ data: { staffId, name, kind, amount, effectiveFromMonth: monthText(day(from)), effectiveToMonth: to === null ? null : monthText(day(to)) } })
  }
  const prevMonth = monthText(PREV)
  const period = await buildPeriod(prevMonth, manager.id, NOW)
  const issues = period.entries.flatMap((entry) => (entry.reviewIssues as string[]).map((issue) => `${entry.staffName}: ${issue}`))
  if (issues.length) console.warn(`[seed-full] Bảng lương ${prevMonth} còn ${issues.length} mục cần kiểm tra, để ở trạng thái nháp:\n  ${issues.slice(0, 8).join('\n  ')}`)
  else await approvePeriod(prevMonth, manager.id)

  /* ---------- Hỗ trợ ---------- */
  const supportInput = [
    { requester: M(1), subject: 'Chưa nhận được hóa đơn điện tử', category: 'PAYMENT', priority: 'MEDIUM', status: 'OPEN', at: hours(NOW, -6), messages: [[M(1), 'Tôi đã thanh toán gói 3 tháng bằng ví nhưng chưa thấy hóa đơn trong email.', false]] },
    { requester: M(2), subject: 'Xin đổi lịch PT sang buổi tối', category: 'PRIVATE_COURSE', priority: 'HIGH', status: 'ASSIGNED', at: at(day(-2), '09:00'), assignee: r1, messages: [[M(2), 'Tháng sau tôi đổi ca làm, xin chuyển lịch PT sang 19:30.', false], [r1, 'Đã ghi nhận, em sẽ kiểm tra lịch HLV An và phản hồi trong hôm nay ạ.', false], [r1, 'HLV An còn trống S7 thứ 2 và thứ 6.', true]] },
    { requester: M(3), subject: 'Tủ đồ số 24 bị kẹt khóa', category: 'FACILITY', priority: 'URGENT', status: 'IN_PROGRESS', at: hours(NOW, -26), assignee: r2, messages: [[M(3), 'Tủ 24 không mở được, đồ của tôi vẫn ở trong.', false], [r2, 'Bộ phận kỹ thuật đang xử lý, anh vui lòng chờ ở quầy ạ.', false]] },
    { requester: M(1), subject: 'Hỏi về lớp bơi nâng cao', category: 'CLASS', priority: 'LOW', status: 'RESOLVED', at: at(day(-10), '18:00'), assignee: r1, resolvedAt: at(day(-9), '10:00'), messages: [[M(1), 'Khi nào trung tâm mở lớp bơi sải nâng cao?', false], [r1, 'Dự kiến khai giảng tháng sau nữa, anh có thể đăng ký nhận thông báo ạ.', false]] },
    { requester: M(5), subject: 'Không đăng nhập được trên điện thoại', category: 'ACCOUNT', priority: 'MEDIUM', status: 'CLOSED', at: at(day(-20), '07:00'), assignee: r2, resolvedAt: at(day(-19), '08:00'), messages: [[M(5), 'App báo sai mật khẩu dù tôi nhập đúng.', false], [r2, 'Em đã gửi link đặt lại mật khẩu, anh kiểm tra email giúp em.', false]] },
    { requester: c2, subject: 'Máy chạy bộ số 3 phát tiếng kêu', category: 'FACILITY', priority: 'HIGH', status: 'OPEN', at: hours(NOW, -3), messages: [[c2, 'Máy chạy số 3 kêu to khi chạy trên 10 km/h, đề nghị kiểm tra.', false]] },
    { requester: M(9), subject: 'Hoàn tiền lớp Yoga', category: 'PAYMENT', priority: 'MEDIUM', status: 'CANCELLED', at: at(day(-1), '08:00'), messages: [[M(9), 'Tôi đã gửi yêu cầu hoàn tiền trong mục Thanh toán rồi, hủy phiếu này giúp tôi.', false]] },
  ] as const
  for (const ticket of supportInput) {
    const request = await prisma.supportRequest.create({ data: { requesterId: ticket.requester, subject: ticket.subject, description: ticket.messages[0][1], category: ticket.category, priority: ticket.priority, status: ticket.status, createdAt: ticket.at, resolvedAt: 'resolvedAt' in ticket ? ticket.resolvedAt : null } })
    for (const [i, [senderId, content, isInternal]] of ticket.messages.entries()) await prisma.supportMessage.create({ data: { requestId: request.id, senderId, content, isInternal, sentAt: minutes(ticket.at, i * 40) } })
    if ('assignee' in ticket) await prisma.requestAssignment.create({ data: { requestId: request.id, assignedToId: ticket.assignee, assignedById: manager.id, assignedAt: minutes(ticket.at, 20), status: ticket.status === 'RESOLVED' || ticket.status === 'CLOSED' ? 'COMPLETED' : 'ACTIVE', note: 'Tiếp nhận và phản hồi hội viên.' } })
  }

  /* ---------- Thông báo ---------- */
  const notes: [number, string, string, string, boolean, Date][] = [
    [M(1), 'WAITLIST_OFFER', 'Có chỗ trống lớp Cầu lông', `Lớp "${classDefs.badminton!.name}" vừa có chỗ. Bạn có 2 giờ để xác nhận và thanh toán.`, false, offerAt],
    [M(1), 'REFUND', 'Đã hoàn tiền vào ví', `Yêu cầu hoàn tiền #${refundCompleted.id} đã hoàn tất, tiền đã được cộng vào ví Sportigo.`, false, hours(NOW, -1)],
    [M(1), 'SCHEDULE_CHANGE', 'Đổi HLV buổi bơi', 'Buổi bơi sắp tới do HLV Hoàng Mai Lan dạy thay.', true, hours(NOW, -20)],
    [M(1), 'PAYMENT_SUCCESS', 'Thanh toán thành công', 'Gói 3 tháng đã được kích hoạt.', true, at(day(-45), '21:11')],
    [M(2), 'SCHEDULE_CHANGE', 'Buổi Gym bị hủy do HLV nghỉ', 'Trung tâm đã xếp buổi học bù với HLV Võ Đức Mạnh.', false, hours(NOW, -25)],
    [M(2), 'PAYMENT_SUCCESS', 'Nạp ví thành công', 'Ví Sportigo đã được cộng 500.000đ.', true, at(day(-20), '21:41')],
    [M(3), 'REFUND', 'Yêu cầu hoàn tiền đang được xem xét', 'Quản lý đang chờ giấy xác nhận của bác sĩ.', false, at(day(-2), '09:00')],
    [M(4), 'PAYMENT_EXPIRED', 'Đơn hàng sắp hết hạn', 'Đơn khóa Bơi cấp tốc sẽ hết hạn giữ chỗ trong 23 giờ.', false, hours(NOW, -1)],
    [M(5), 'REFUND', 'Yêu cầu hoàn tiền bị từ chối', 'Gói đã sử dụng quá 50% thời hạn.', true, at(day(-14), '16:00')],
    [M(7), 'REFUND', 'Yêu cầu hoàn tiền đã được duyệt', 'Tiền sẽ được cộng vào ví khi kế toán hoàn tất.', false, hours(NOW, -4)],
    [M(9), 'PAYMENT_EXPIRED', 'Đơn hàng đã hết hạn', 'Đơn lớp Boxing đã hết hạn thanh toán.', true, at(day(-6), '22:15')],
    [M(16), 'ACCOUNT_VERIFIED', 'Xác minh email', 'Vui lòng xác minh email để kích hoạt tài khoản.', false, day(-2)],
    [c1, 'COACH_AVAILABILITY', 'Lịch availability đã được duyệt', `Lịch tháng ${monthText(CUR)} đã có hiệu lực.`, true, at(addDays(CUR, -5), '10:00')],
    [c1, 'SCHEDULE_CHANGE', 'Yêu cầu báo nghỉ bị từ chối', 'Không tìm được HLV thay trong thời gian ngắn.', true, hours(NOW, -100)],
    [c2, 'SCHEDULE_CHANGE', 'Đã duyệt báo nghỉ', 'Buổi Gym đã hủy và xếp buổi bù.', false, hours(NOW, -26)],
    [c6, 'SCHEDULE_CHANGE', 'Đã xếp buổi học bù', 'Bạn dạy bù lớp Gym sức mạnh nền tảng.', false, hours(NOW, -25)],
    [c7, 'COACH_AVAILABILITY', 'Lịch availability cần chỉnh sửa', nextStatus[c7]![1]!, false, at(addDays(NEXT, -5), '10:00')],
    [c7, 'SCHEDULE_CHANGE', 'Phân công dạy thay', 'Bạn dạy thay buổi Bơi lội kỹ thuật cơ bản.', false, hours(NOW, -20)],
    [r1, 'SUPPORT', 'Phiếu hỗ trợ mới được giao', 'Xin đổi lịch PT sang buổi tối.', false, at(day(-2), '09:20')],
    [r2, 'SUPPORT', 'Phiếu hỗ trợ khẩn', 'Tủ đồ số 24 bị kẹt khóa.', true, hours(NOW, -26)],
    [manager.id, 'SUPPORT', 'Phiếu hỗ trợ mới', 'HLV Trần Thu An báo máy chạy bộ số 3 có tiếng kêu.', false, hours(NOW, -3)],
    [manager.id, 'REFUND', 'Có yêu cầu hoàn tiền mới', 'Phan Tuấn Kiệt yêu cầu hoàn 300.000đ lớp Yoga.', false, hours(NOW, -20)],
  ]
  for (const [userId, type, title, content, isRead, createdAt] of notes) await prisma.notification.create({ data: { userId, type, title, content, isRead, createdAt } })

  /* ---------- Nhật ký hoạt động ---------- */
  const audits: [number, string, string, string, Record<string, string | number>, Date][] = [
    [manager.id, 'CREATE_GROUP_CLASS', 'GroupClass', String(classes.badminton!.id), { name: classDefs.badminton!.name, status: 'OPEN' }, at(day(-15), '10:00')],
    [manager.id, 'CREATE_GROUP_CLASS', 'GroupClass', String(classes.tennis!.id), { name: classDefs.tennis!.name, status: 'OPEN' }, at(day(-15), '10:20')],
    [manager.id, 'UPDATE_GROUP_CLASS', 'GroupClass', String(classes.morningGym!.id), { status: 'CANCELLED', reason: 'Không đủ học viên' }, at(day(-3), '17:00')],
    [manager.id, 'CANCEL_SESSION', 'ClassSession', String(swimF1?.id ?? 0), { reason: 'Bảo trì hệ thống lọc nước hồ bơi' }, hours(NOW, -30)],
    [manager.id, 'CHANGE_SESSION_COACH', 'ClassSession', String(swimF0?.id ?? 0), { coachId: c7, replacedCoachId: c1 }, hours(NOW, -20)],
    [manager.id, 'COACH_ABSENCE_APPROVED', 'COACH_ABSENCE', String(gymF0?.id ?? 0), { status: 'APPROVED' }, hours(NOW, -26)],
    [manager.id, 'CREATE_PROMOTION', 'Promotion', 'SPORTIGO10', { status: 'ACTIVE' }, day(-120)],
    [manager.id, 'UPDATE_PROMOTION', 'Promotion', 'BLACKFRIDAY25', { status: 'EXPIRED' }, day(-21)],
    [manager.id, 'CREATE_MEMBERSHIP_PLAN', 'MembershipPlan', 'Gói sinh viên 1 tháng', { status: 'DRAFT' }, day(-7)],
    [manager.id, 'LOCK_USER', 'User', String(M(15)), { status: 'LOCKED', reason: 'Nhiều lần vi phạm nội quy hồ bơi' }, day(-30)],
    [manager.id, 'APPROVE_TIME_CLOCK_ADJUSTMENT', 'TimeClockAdjustment', String(approvedFix?.id ?? 0), { status: 'APPROVED' }, hours(NOW, -40)],
    [r1, 'COLLECT_CASH', 'Payment', 'CASH', { amount: '600000' }, at(day(-10), '09:20')],
    [r1, 'CREATE_MEMBER', 'User', String(M(14)), { email: 'member14@gmail.com' }, day(-45)],
    [r2, 'GYM_CHECK_IN', 'GymCheckIn', String(M(3)), { method: 'MANUAL' }, hours(NOW, -5)],
  ]
  for (const [actorId, action, entityType, entityId, newData, createdAt] of audits) await prisma.auditLog.create({ data: { actorId, action, entityType, entityId, newData, ipAddress: '127.0.0.1', createdAt } })

  /* ---------- Tổng kết ---------- */
  const payroll = await prisma.payrollPeriod.findUnique({ where: { month: prevMonth } })
  console.log(`[seed-full] Xong. Điểm danh nhóm: ${attendanceCount}, buổi 1-1: ${privateAttendanceCount}, check-in: ${checkIns}, bảng lương ${prevMonth}: ${payroll?.status}`)
  console.log(`[seed-full] Mật khẩu mọi tài khoản: ${PASSWORD}`)
  console.log('[seed-full] Quản lý: centermanager1@gmail.com · Lễ tân: letan1, letan2@gmail.com · HLV: coach1…coach8@gmail.com · Hội viên: member1…member16@gmail.com')
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error('[seed-full] Lỗi:', error)
    await prisma.$disconnect()
    process.exit(1)
  })
