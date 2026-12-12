import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Clock, CreditCard, Info, Tag, TicketCheck, Wallet, XCircle } from 'lucide-react'
import { Alert, Button, ErrorState, Input, Loading, Modal, StatusChip } from '@/components/ui'
import { useAction, useApi } from '@/lib/hooks'
import { api, errorMessage } from '@/lib/api'
import { dateTime, money, toNumber } from '@/lib/format'
import { CHANNEL, ITEM_TYPE } from '@/lib/labels'

type PromoOption = { id: number; code: string; name: string; discountType: string; discountValue: string | number; maxDiscount?: string | number | null; minOrderAmount?: string | number | null; status?: string; isPublic?: boolean }
const promoValue = (p: PromoOption) => (p.discountType === 'PERCENTAGE' ? `Giảm ${toNumber(p.discountValue)}%${p.maxDiscount ? ` tối đa ${money(p.maxDiscount)}` : ''}` : `Giảm ${money(p.discountValue)}`)

type Order = {
  id: number; orderNumber: string; status: string; originalAmount: string; discountAmount: string; finalAmount: string; expiresAt: string | null
  promotion?: { code: string; name: string } | null
  items: { id: number; itemType: string; itemNameSnapshot: string; unitPrice: string; discountAmount: string; finalAmount: string }[]
  payments: { id: number; amount: string; status: string; channel: string; paidAt: string | null }[]
}

function useCountdown(target?: string | null) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id) }, [])
  if (!target) return null
  const left = Math.max(0, new Date(target).getTime() - now)
  return { left, label: `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}` }
}

/** Mở cổng thanh toán VNPay */
export function openPaymentUrl(url: string) {
  window.location.href = url
}

/** Trang VNPay trả về: BE redirect tới /member/payments/result?vnp_... → xác minh lại với BE */
export function PaymentResult() {
  const [params] = useSearchParams()
  const query = useApi<{ valid: boolean; confirmed: boolean; paymentStatus: string; orderId?: number; responseCode?: string }>('/payments/vnpay/verify', Object.fromEntries(params.entries()))
  const order = useApi<Order>(query.data?.orderId ? `/orders/${query.data.orderId}` : null)
  const [payId, setPayId] = useState<number | null>(null)
  if (query.isLoading) return <Loading label="Đang xác minh giao dịch…" />
  const r = query.data
  const o = order.data
  const ok = !!(r?.valid && r.confirmed) || o?.status === 'PAID'
  const payment = o?.payments.filter((p) => p.status === 'SUCCESS').at(-1)
  const title = ok ? 'Thanh toán thành công' : r?.valid === false ? 'Giao dịch không hợp lệ' : 'Thanh toán chưa hoàn tất'
  return (
    <div className="receipt-page">
    <div className={`receipt card ${ok ? 'is-ok' : 'is-fail'}`}>
      <div className="receipt-hero">
        <span className="receipt-icon">{ok ? <CheckCircle2 /> : <XCircle />}</span>
        <h1>{title}</h1>
        <p>{ok ? 'Dịch vụ đã được kích hoạt.' : `Mã phản hồi VNPay: ${r?.responseCode ?? '—'}. Bạn có thể thử thanh toán lại trước khi đơn hết hạn.`}</p>
        {o && <b className="receipt-amount">{money(o.finalAmount)}</b>}
      </div>
      <div className="receipt-cut" aria-hidden="true" />
      <div className="receipt-body">
        {query.error ? <Alert tone="error">{errorMessage(query.error)}</Alert> : null}
        {o ? (
          <dl className="receipt-rows">
            <div><dt>Mã đơn</dt><dd>{o.orderNumber}</dd></div>
            {o.items.map((i) => <div key={i.id}><dt>{ITEM_TYPE[i.itemType] ?? 'Dịch vụ'}</dt><dd>{i.itemNameSnapshot}</dd></div>)}
            <div><dt>Phương thức</dt><dd>{payment ? CHANNEL[payment.channel] ?? payment.channel : 'VNPay'}</dd></div>
            {payment?.paidAt && <div><dt>Thời gian</dt><dd>{dateTime(payment.paidAt)}</dd></div>}
            <div><dt>Trạng thái</dt><dd><StatusChip status={ok ? 'PAID' : o.status} /></dd></div>
          </dl>
        ) : r?.orderId ? <Loading /> : null}
        <div className="receipt-actions">
          {r?.orderId && !ok && <Button block onClick={() => setPayId(r.orderId!)}>Thử lại</Button>}
          <Link to="/member" className={`btn btn-block ${ok ? 'btn-primary' : 'btn-secondary'}`}>Về tổng quan</Link>
          <Link to="/member/wallet?tab=payments" className="btn btn-secondary btn-block">Lịch sử thanh toán</Link>
        </div>
      </div>
    </div>
    <PayOrderDialog orderId={payId} onClose={() => setPayId(null)} />
    </div>
  )
}

/** Thanh toán trong hộp thoại (nơi thanh toán duy nhất): mã khuyến mãi, chọn ví hoặc VNPay, không rời trang. */
export function PayOrderDialog({ orderId, onClose }: { orderId: number | null; onClose: () => void }) {
  const open = orderId !== null
  const query = useApi<Order>(open ? `/orders/${orderId}` : null)
  const wallet = useApi<{ balance: number }>(open ? '/members/me/wallet' : null, { limit: 1 })
  const [picked, setMethod] = useState<'WALLET' | 'VNPAY' | null>(null)
  const countdown = useCountdown(query.data?.expiresAt)
  // Tạm hiện các mã đang mở để hội viên chọn nhanh
  const promoList = useApi<PromoOption[]>(open ? '/promotions' : null)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')
  const promo = useAction((c: string) => api.post(`/orders/${orderId}/promotion`, { code: c }), {
    silentError: true, success: 'Đã áp dụng mã khuyến mãi', invalidate: ['/orders', '/bookings', '/members/me'],
  })
  const applyCode = (c: string) => {
    setCode(c); setCodeError('')
    if (!c.trim()) { setCodeError('Nhập mã khuyến mãi'); return }
    promo.mutate(c.trim(), { onError: (err) => setCodeError(errorMessage(err)) })
  }
  const vnpay = useAction(() => api.post<{ paymentUrl: string }>(`/orders/${orderId}/payments/vnpay`), {
    onSuccess: (r) => openPaymentUrl(r.paymentUrl),
  })
  const payWallet = useAction((amount: number) => api.post<{ remainingAmount: number }>(`/orders/${orderId}/wallet-payments`, { amount }), {
    invalidate: ['/orders', '/members/me', '/payments', '/bookings'],
    success: (r) => (r.remainingAmount > 0 ? `Đã trừ ví. Còn lại ${money(r.remainingAmount)}` : 'Thanh toán thành công!'),
    onSuccess: () => onClose(),
  })

  const o = query.data
  const paid = o ? o.payments.filter((p) => p.status === 'SUCCESS' || p.status === 'PARTIALLY_REFUNDED').reduce((s, p) => s + toNumber(p.amount), 0) : 0
  const due = o ? Math.max(0, toNumber(o.finalAmount) - paid) : 0
  const balance = wallet.data?.balance ?? 0
  const walletShort = balance < due
  const method = picked ?? (walletShort ? 'VNPAY' : 'WALLET')
  const expired = !!countdown && countdown.left === 0
  const busy = vnpay.isPending || payWallet.isPending
  const confirm = () => (method === 'WALLET' ? payWallet.mutate(due) : vnpay.mutate())
  const close = () => { setMethod(null); setCode(''); setCodeError(''); onClose() }
  const canPromo = !!o && paid === 0 && !expired && !o.items.some((i) => i.itemType === 'WALLET_TOP_UP')
  const promoOptions = (promoList.data ?? []).filter((p) => (p.status ?? 'ACTIVE') === 'ACTIVE' && p.isPublic !== false && p.code !== o?.promotion?.code)

  return (
    <Modal open={open} onClose={close} title="Thanh toán đơn hàng" description={o ? `Mã đơn ${o.orderNumber}` : undefined}
      footer={<>
        {countdown && <span className={`pay-hold ${expired ? 'is-expired' : countdown.left < 120000 ? 'is-warn' : ''}`}><Clock /><span>{expired ? 'Đơn đã hết hạn giữ chỗ.' : <>Chỗ được giữ trong <b className="tabular">{countdown.label}</b></>}</span></span>}
        <Button loading={busy} disabled={!o || expired || due <= 0 || (method === 'WALLET' && walletShort)} onClick={confirm}>
          {method === 'WALLET' ? <Wallet /> : <CreditCard />}Thanh toán
        </Button>
      </>}>
      {query.isLoading ? <Loading /> : query.error || !o ? <ErrorState error={query.error} onRetry={query.refetch} /> : (
        <div className="stack" style={{ ['--gap' as string]: '16px' }}>
          <div className="confirm-summary pay-total">
            <div className="pay-total-main">
              {o.items.map((item) => (
                <div key={item.id} className="pay-item-name"><b>{item.itemNameSnapshot}</b><span className="xs muted">{ITEM_TYPE[item.itemType] ?? item.itemType}</span></div>
              ))}
              {paid > 0 && <span className="xs pay-total-note">Đã thanh toán −{money(paid)}</span>}
            </div>
            <b>{money(due)}</b>
          </div>
          {canPromo && <hr className="pay-divider" />}
          {canPromo && (
            <div className="pay-promo">
              <form className="promo-form" onSubmit={(e) => { e.preventDefault(); applyCode(code) }} noValidate>
                <Input placeholder="Mã khuyến mãi" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setCodeError('') }} error={codeError} icon={<Tag />} aria-label="Mã khuyến mãi" />
                <Button type="submit" variant="secondary" loading={promo.isPending}>Áp dụng</Button>
              </form>
              {o.promotion && (
                <div className="promo-applied">
                  <span className="promo-applied-icon"><TicketCheck /></span>
                  <span className="promo-applied-copy"><b>{o.promotion.code}</b><span className="xs muted">{o.promotion.name}</span></span>
                  {toNumber(o.discountAmount) > 0 && <b className="promo-applied-value">−{money(o.discountAmount)}</b>}
                </div>
              )}
              {promoOptions.length > 0 && (
                <div className="promo-options">
                  <ul className="promo-list">
                    {promoOptions.map((p) => (
                      <li key={p.id}>
                        <button type="button" className="promo-option" disabled={promo.isPending} onClick={() => applyCode(p.code)}>
                          <Tag /><span className="promo-option-copy"><b>{p.code}</b><span className="muted">{promoValue(p)}{toNumber(p.minOrderAmount) > 0 ? ` · đơn từ ${money(p.minOrderAmount)}` : ''}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {canPromo && <hr className="pay-divider" />}
          <div className="pay-methods" role="radiogroup" aria-label="Phương thức thanh toán">
            <button type="button" role="radio" aria-checked={method === 'WALLET'} className="pay-method" onClick={() => setMethod('WALLET')}>
              <span className="pay-method-icon"><Wallet /></span>
              <span><b>Ví Sportigo</b><small className={walletShort ? 'text-danger' : ''}>Số dư {money(balance)}</small></span>
            </button>
            <button type="button" role="radio" aria-checked={method === 'VNPAY'} className="pay-method" onClick={() => setMethod('VNPAY')}>
              <span className="pay-method-icon"><CreditCard /></span>
              <span><b>VNPay</b><small>Thẻ ATM, Visa, QR ngân hàng</small></span>
            </button>
          </div>
          {walletShort && <p className="booking-note"><Info size={16} aria-hidden="true" /><span>Ví không đủ số dư. <Link to="/member/wallet" className="link" onClick={close}>Nạp thêm</Link> hoặc chọn VNPay.</span></p>}
        </div>
      )}
    </Modal>
  )
}
