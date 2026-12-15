import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { app } from '../../src/app.js'
import { prisma } from '../../src/lib/prisma.js'
import { refundClassRegistrationToWallet } from '../../src/modules/finance/automatic-refund.service.js'
import { refundExpiredOrderPayment } from '../../src/modules/finance/expired-payment-refund.js'
import { createServiceOrder } from '../../src/modules/finance/finance.service.js'
import { signVnpay } from '../../src/modules/finance/vnpay.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createCoach, createGroupClass, createManager, createMember, createReceptionist, createRegistration, createSport, DAY, resetDatabase } from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createMember>>
type Method = 'get' | 'post' | 'patch'
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

describe.skipIf(!hasTestDatabase)('API tài chính', () => {
  let manager: User
  let receptionist: User
  let member: User

  const call = (user: User, method: Method, path: string, body?: object) => request(app)[method](`/api${path}`).set('Authorization', user.auth).send(body)
  const ipn = (params: Record<string, string>) => request(app).get('/api/payments/vnpay/ipn').query({ ...params, vnp_SecureHash: signVnpay(params) })
  const paidParams = (reference: string, amount: number) => ({ vnp_TxnRef: reference, vnp_Amount: String(amount * 100), vnp_ResponseCode: '00', vnp_TransactionStatus: '00', vnp_TransactionNo: '123' })
  const balance = async () => Number((await prisma.wallet.findUnique({ where: { memberId: member.id } }))?.balance ?? 0)

  async function classOrder(price = 1_000_000) {
    const groupClass = await createGroupClass({ sportId: (await createSport()).id, coachId: (await createCoach()).id })
    const registration = await createRegistration({ memberId: member.id, classId: groupClass.id, status: 'PENDING_PAYMENT' })
    const order = await createServiceOrder({ memberId: member.id, itemType: 'GROUP_CLASS', itemName: groupClass.name, unitPrice: price, classRegistrationId: registration.id, expiresAt: new Date(Date.now() + 30 * 60_000) })
    return { registration, order }
  }
  const payCash = (orderId: number, amount = 1_000_000) => call(receptionist, 'post', `/orders/${orderId}/payments/cash`, { amount })

  beforeEach(async () => {
    await resetDatabase()
    manager = await createManager()
    receptionist = await createReceptionist()
    member = await createMember()
  })
  afterAll(() => prisma.$disconnect())

  describe('nạp ví qua VNPay', () => {
    it('cộng ví đúng một lần và không cho dùng mã khuyến mãi', async () => {
      expect((await call(member, 'post', '/wallet/top-ups/vnpay', { amount: 5000 })).status).toBe(400)
      const started = await call(member, 'post', '/wallet/top-ups/vnpay', { amount: 200_000 })
      expect(started.status).toBe(201)
      expect(started.body.paymentUrl).toContain(`vnp_TxnRef=${started.body.reference}`)

      await prisma.promotion.create({ data: { code: 'GIAM10', name: 'Giảm', discountType: 'PERCENTAGE', discountValue: 10, startAt: new Date(Date.now() - DAY), endAt: new Date(Date.now() + DAY), status: 'ACTIVE' } })
      expect((await call(member, 'post', `/orders/${started.body.orderId}/promotion`, { code: 'GIAM10' })).body.code).toBe('PROMOTION_SCOPE_MISMATCH')

      const params = paidParams(started.body.reference, 200_000)
      expect((await ipn(params)).body.RspCode).toBe('00')
      expect((await ipn(params)).body.RspCode).toBe('02')
      expect(await balance()).toBe(200_000)
      const wallet = await call(member, 'get', '/members/me/wallet')
      expect(wallet.body).toMatchObject({ balance: 200_000, total: 1 })
      expect(wallet.body.transactions[0].type).toBe('TOP_UP_CREDIT')
    })

    it('từ chối callback sai chữ ký, sai mã, sai số tiền và ghi nhận giao dịch thất bại', async () => {
      const { reference } = (await call(member, 'post', '/wallet/top-ups/vnpay', { amount: 200_000 })).body as { reference: string }
      const bad = await request(app).get('/api/payments/vnpay/ipn').query({ vnp_TxnRef: reference, vnp_SecureHash: 'sai' })
      expect(bad.body.RspCode).toBe('97')
      expect((await ipn(paidParams('KHONG-CO', 200_000))).body.RspCode).toBe('01')
      expect((await ipn(paidParams(reference, 1))).body.RspCode).toBe('04')
      expect((await ipn({ ...paidParams(reference, 200_000), vnp_ResponseCode: '24' })).body.RspCode).toBe('00')
      expect((await ipn({ ...paidParams(reference, 200_000), vnp_ResponseCode: '24' })).body.RspCode).toBe('02')
      expect(await prisma.payment.findUnique({ where: { reference } })).toMatchObject({ status: 'FAILED' })
      expect(await balance()).toBe(0)
    })

    it('trang trả về chuyển hướng sang web kèm tham số, và API xác minh kết quả', async () => {
      const { reference } = (await call(member, 'post', '/wallet/top-ups/vnpay', { amount: 200_000 })).body as { reference: string }
      const params = paidParams(reference, 200_000)
      const query = { ...params, vnp_SecureHash: signVnpay(params) }
      const redirect = await request(app).get('/api/payments/vnpay/return').query(query)
      expect(redirect.status).toBe(302)
      const target = new URL(redirect.headers.location!)
      expect([target.pathname, target.searchParams.get('vnp_TxnRef')]).toEqual(['/member/payments/result', reference])
      expect((await request(app).get('/api/payments/vnpay/verify').query(query)).body).toMatchObject({ valid: true, confirmed: true, paymentStatus: 'SUCCESS' })
      expect((await request(app).get('/api/payments/vnpay/verify').query(params)).body).toMatchObject({ valid: false, paymentStatus: 'INVALID' })
      const unknown = paidParams('KHONG-CO', 1)
      expect((await request(app).get('/api/payments/vnpay/verify').query({ ...unknown, vnp_SecureHash: signVnpay(unknown) })).body).toMatchObject({ valid: true, confirmed: false, paymentStatus: 'NOT_FOUND' })
    })
  })

  it('mở lại thanh toán VNPay dùng chung giao dịch đang chờ; đơn đã trả đủ thì từ chối', async () => {
    const { order } = await classOrder()
    const open = () => call(member, 'post', `/orders/${order.id}/payments/vnpay`)
    const first = await open()
    expect((await open()).body.paymentId).toBe(first.body.paymentId)
    expect(await prisma.payment.count()).toBe(1)
    await payCash(order.id)
    expect((await open()).status).toBe(409)
    expect((await call(member, 'get', '/orders/999999')).status).toBe(404)
  })

  it('ví: chặn vượt số còn thiếu và không đủ số dư', async () => {
    const { order } = await classOrder()
    const pay = (amount: number) => call(member, 'post', `/orders/${order.id}/wallet-payments`, { amount })
    expect((await pay(1_000_001)).body.code).toBe('WALLET_AMOUNT_EXCEEDS_DUE')
    expect((await pay(1000)).body.code).toBe('INSUFFICIENT_WALLET_BALANCE')
  })

  describe('khuyến mãi', () => {
    const promotion = () => ({ code: 'HE2026', name: 'Hè', discountType: 'PERCENTAGE' as const, discountValue: 100, startAt: new Date(Date.now() - DAY).toISOString(), endAt: new Date(Date.now() + DAY).toISOString(), status: 'ACTIVE' as const })
    const apply = (orderId: number, code = 'he2026') => call(member, 'post', `/orders/${orderId}/promotion`, { code })

    it('kiểm tra dữ liệu khi tạo và sửa, ghi audit khi sửa', async () => {
      expect((await call(manager, 'post', '/promotions', { ...promotion(), discountValue: 101 })).status).toBe(400)
      expect((await call(manager, 'post', '/promotions', { ...promotion(), endAt: new Date(0).toISOString() })).status).toBe(400)
      const { id } = (await call(manager, 'post', '/promotions', promotion())).body as { id: number }
      expect((await call(manager, 'patch', `/promotions/${id}`, { discountType: 'PERCENTAGE', discountValue: 120 })).status).toBe(400)
      expect((await call(manager, 'patch', `/promotions/${id}`, { startAt: promotion().endAt, endAt: promotion().startAt })).status).toBe(400)
      expect((await call(manager, 'patch', '/promotions/999999', { name: 'Khác' })).body.code).toBe('PROMOTION_NOT_FOUND')
      const updated = await call(manager, 'patch', `/promotions/${id}`, { code: 'thu2026', status: 'INACTIVE' })
      expect(updated.body).toMatchObject({ code: 'THU2026', status: 'INACTIVE', name: 'Hè' })
      expect(await prisma.auditLog.count({ where: { action: 'UPDATE_PROMOTION' } })).toBe(1)
    })

    it('từ chối mã sai, chưa đạt tối thiểu, sai dịch vụ và đơn đã trả một phần', async () => {
      const { order } = await classOrder()
      expect((await apply(order.id)).body.code).toBe('INVALID_PROMOTION')
      const { id } = await prisma.promotion.create({ data: { ...promotion(), minOrderAmount: 2_000_000 } })
      expect((await apply(order.id)).body.code).toBe('PROMOTION_MINIMUM_NOT_MET')
      await prisma.promotion.update({ where: { id }, data: { minOrderAmount: 0, applicableType: 'MEMBERSHIP' } })
      expect((await apply(order.id)).body.code).toBe('PROMOTION_SCOPE_MISMATCH')
      await prisma.promotion.update({ where: { id }, data: { applicableType: 'ALL' } })
      await prisma.wallet.create({ data: { memberId: member.id, balance: 1000 } })
      await call(member, 'post', `/orders/${order.id}/wallet-payments`, { amount: 1000 })
      expect((await apply(order.id)).body.code).toBe('ORDER_PARTIALLY_PAID')
    })

    it('mã giảm 100% hoàn tất đơn ngay, không cần thanh toán', async () => {
      const { order, registration } = await classOrder()
      await call(manager, 'post', '/promotions', promotion())
      expect((await apply(order.id)).body).toMatchObject({ status: 'PAID' })
      expect(await prisma.classRegistration.findUnique({ where: { id: registration.id } })).toMatchObject({ status: 'CONFIRMED' })
      expect(await prisma.promotionUsage.count()).toBe(1)
    })
  })

  it('quầy: tìm đơn chờ thu theo tên, mã hoặc loại dịch vụ', async () => {
    const { order } = await classOrder()
    const search = async (query: string) => (await call(receptionist, 'get', `/orders/cashier/search${query}`)).body as { id: number; remainingAmount: number }[]
    expect(await search('')).toMatchObject([{ id: order.id, remainingAmount: 1_000_000 }])
    expect(await search(`?q=${order.orderNumber}`)).toHaveLength(1)
    expect(await search(`?q=MEM-${member.id}&itemType=GROUP_CLASS`)).toHaveLength(1)
    expect(await search('?itemType=MEMBERSHIP')).toEqual([])
  })

  it('lịch sử thanh toán: hội viên chỉ thấy của mình, lễ tân lọc và tìm được', async () => {
    const { order } = await classOrder()
    await payCash(order.id)
    const total = async (user: User, query = '') => (await call(user, 'get', `/payments${query}`)).body.total as number
    expect(await total(member)).toBe(1)
    expect(await total(await createMember(), `?memberId=${member.id}`)).toBe(0)
    expect(await total(receptionist, `?q=${order.orderNumber}&channel=COUNTER&status=SUCCESS&memberId=${member.id}`)).toBe(1)
    expect(await total(receptionist, '?q=khong-co')).toBe(0)
    expect(await total(receptionist, `?to=${new Date(Date.now() - DAY).toISOString()}`)).toBe(0)
  })

  it('hóa đơn PDF chỉ tải được bởi chủ đơn và nhân viên', async () => {
    const { order } = await classOrder()
    await payCash(order.id)
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { orderId: order.id } })
    const own = await call(member, 'get', `/invoices/${invoice.id}/pdf`)
    expect(own.headers['content-type']).toContain('application/pdf')
    expect(own.headers['content-disposition']).toContain(`${invoice.invoiceNumber}.pdf`)
    expect((own.body as Buffer).subarray(0, 4).toString()).toBe('%PDF')
    expect((await call(await createMember(), 'get', `/invoices/${invoice.id}/pdf`)).body.code).toBe('INVOICE_NOT_FOUND')
    expect((await call(receptionist, 'get', `/invoices/${invoice.id}/pdf`)).status).toBe(200)
  })

  it('nhật ký hệ thống: lọc, tìm theo ID và xuất Excel', async () => {
    const { order } = await classOrder()
    await payCash(order.id)
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'COLLECT_CASH' } })
    const found = await call(manager, 'get', `/audit-logs?q=${log.entityId}&action=collect&entityType=payment&actorId=${receptionist.id}`)
    expect(found.body.items).toHaveLength(1)
    expect(found.body.facets.actions).toContain('COLLECT_CASH')
    const file = await call(manager, 'get', '/audit-logs/export?action=COLLECT_CASH')
    expect(file.status).toBe(200)
    expect(file.headers['content-type']).toContain(XLSX)
    expect((await call(receptionist, 'get', '/audit-logs/export')).status).toBe(403)
  })

  it('báo cáo doanh thu: từ chối khoảng ngày ngược, xuất PDF và Excel theo bộ lọc', async () => {
    const { order } = await classOrder()
    await payCash(order.id)
    expect((await call(manager, 'get', '/reports/revenue?from=2026-02-01&to=2026-01-01')).status).toBe(400)
    expect((await call(manager, 'get', '/reports/revenue/export?format=pdf&itemType=GROUP_CLASS&channel=COUNTER')).headers['content-type']).toContain('application/pdf')
    expect((await call(manager, 'get', '/reports/revenue/export')).headers['content-type']).toContain(XLSX)
    for (const period of ['MONTH', 'QUARTER', 'YEAR']) expect((await call(manager, 'get', `/reports/revenue/analytics?period=${period}`)).status).toBe(200)
  })

  describe('yêu cầu hoàn tiền', () => {
    const ask = (path: string, amount = 1_000_000) => call(member, 'post', path, { requestedAmount: amount, reason: 'Bận việc đột xuất' })

    it('chỉ nhận khi dịch vụ đã hủy, không trùng và không vượt số tiền', async () => {
      const { order, registration } = await classOrder()
      const paymentId = (await payCash(order.id)).body.id as number
      const path = `/payments/${paymentId}/refund-requests`
      const itemId = (await prisma.orderItem.findFirstOrThrow()).id
      expect((await ask('/payments/999999/refund-requests')).body.code).toBe('PAYMENT_NOT_FOUND')
      expect((await ask('/order-items/999999/refund-requests')).body.code).toBe('ORDER_ITEM_NOT_FOUND')
      expect((await ask(path)).body.code).toBe('SERVICE_NOT_CANCELLED')
      await prisma.classRegistration.update({ where: { id: registration.id }, data: { status: 'CANCELLED' } })
      expect((await ask(path, 1_000_001)).body.code).toBe('REFUND_AMOUNT_EXCEEDED')
      const created = await ask(path, 600_000)
      expect(created.status).toBe(201)
      expect((await ask(`/order-items/${itemId}/refund-requests`)).body.code).toBe('REFUND_ALREADY_PENDING')
      expect((await call(member, 'get', '/refund-requests/me')).body).toHaveLength(1)
      expect((await call(manager, 'get', '/refund-requests')).body).toHaveLength(1)

      const id = created.body.id as number
      const review = (body: object) => call(manager, 'patch', `/refund-requests/${id}/review`, body)
      expect((await review({ decision: 'APPROVE', note: 'Đồng ý' })).status).toBe(400)
      expect((await call(manager, 'post', `/refund-requests/${id}/complete`)).body.code).toBe('REFUND_NOT_APPROVED')
      expect((await call(manager, 'post', '/refund-requests/999999/complete')).body.code).toBe('REFUND_NOT_FOUND')
      expect((await review({ decision: 'REVIEW', note: 'Đang xem' })).body.status).toBe('UNDER_REVIEW')
      expect((await review({ decision: 'APPROVE', note: 'Đồng ý', approvedAmount: 500_000 })).body.status).toBe('APPROVED')
      const complete = () => call(manager, 'post', `/refund-requests/${id}/complete`)
      expect((await complete()).body.status).toBe('COMPLETED')
      expect((await complete()).body.status).toBe('COMPLETED')
      expect(await balance()).toBe(500_000)
    })

    it('giao dịch chưa thành công thì không hoàn được', async () => {
      const { order } = await classOrder()
      const { paymentId } = (await call(member, 'post', `/orders/${order.id}/payments/vnpay`)).body as { paymentId: number }
      expect((await ask(`/payments/${paymentId}/refund-requests`)).body.code).toBe('PAYMENT_NOT_REFUNDABLE')
    })
  })

  describe('hoàn tiền tự động', () => {
    it('hủy lớp: hoàn theo tỉ lệ đúng một lần, hết tiền thì báo lỗi', async () => {
      const { order, registration } = await classOrder()
      const refund = (idempotencyKey: string, refundRate?: number, memberId = member.id) => prisma.$transaction((tx) => refundClassRegistrationToWallet(tx, { registrationId: registration.id, memberId, actorId: member.id, reason: 'Hủy lớp', idempotencyKey, refundRate }))
      await expect(refund('a')).rejects.toMatchObject({ code: 'ORDER_NOT_REFUNDABLE' })
      await payCash(order.id)
      await expect(refund('a', 1, manager.id)).rejects.toMatchObject({ code: 'PAID_ORDER_NOT_FOUND' })
      expect(await refund('a', 0.5)).toEqual({ amount: 500_000, alreadyProcessed: false })
      expect(await refund('a', 0.5)).toEqual({ amount: 500_000, alreadyProcessed: true })
      expect(await prisma.serviceOrder.findUnique({ where: { id: order.id } })).toMatchObject({ status: 'PARTIALLY_REFUNDED' })
      expect(await refund('b')).toMatchObject({ amount: 500_000 })
      expect(await prisma.serviceOrder.findUnique({ where: { id: order.id } })).toMatchObject({ status: 'REFUNDED' })
      expect(await balance()).toBe(1_000_000)
    })

    it('đơn hết hạn: phần đã hoàn trước đó không hoàn lại lần nữa', async () => {
      const { order } = await classOrder()
      const { id } = (await payCash(order.id)).body as { id: number }
      const refund = async () => {
        const payment = await prisma.payment.findUniqueOrThrow({ where: { id }, include: { adjustments: true } })
        return Number(await prisma.$transaction((tx) => refundExpiredOrderPayment(tx, { payment, orderId: order.id, memberId: member.id, reason: 'Hết hạn' })))
      }
      await prisma.paymentAdjustment.create({ data: { paymentId: id, createdById: manager.id, type: 'REFUND', amount: 1_000_000, reason: 'Đã hoàn tay' } })
      expect(await refund()).toBe(0)
      await prisma.paymentAdjustment.updateMany({ data: { amount: 300_000 } })
      expect(await refund()).toBe(700_000)
      expect(await refund()).toBe(0)
      expect(await balance()).toBe(700_000)
    })
  })
})
