import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ShieldCheck, Sparkles } from 'lucide-react'
import { Button, Empty, Kv, Modal, QueryState } from '@/components/ui'
import { PayOrderDialog } from '@/pages/member/Checkout'
import { useAction, useApi } from '@/lib/hooks'
import { api } from '@/lib/api'
import { money } from '@/lib/format'
import { IMG } from '@/lib/images'
import { useAuth } from '@/lib/auth'
import type { MembershipPlan } from './landing-types'

const PERKS = ['Check-in phòng tập không giới hạn', 'Theo dõi lượt tập trên ứng dụng', 'Ưu tiên nhận mã khuyến mãi lớp nhóm']

function usePurchasePlan() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [confirming, setConfirming] = useState(false)
  const [orderId, setOrderId] = useState<number | null>(null)
  const action = useAction((planId: number) => api.post<{ orderId: number }>('/memberships/purchase', { planId }), {
    invalidate: ['/members/me'],
    onSuccess: (result) => { setConfirming(false); setOrderId(result.orderId) },
  })
  return {
    pending: action.isPending,
    confirming, orderId,
    /** Bấm "Chọn gói này": khách → đăng nhập; hội viên → mở hộp thoại xác nhận */
    open: () => {
      if (!user) { navigate(`/login?next=${encodeURIComponent('/memberships')}`); return }
      if (user.role !== 'MEMBER') return
      setConfirming(true)
    },
    cancel: () => setConfirming(false),
    confirm: (planId: number) => action.mutate(planId),
    /** Đóng hộp thoại thanh toán: về trang gói hội viên của tôi để thấy đơn/gói mới */
    closePay: () => { setOrderId(null); if (!window.location.pathname.startsWith('/member/membership')) navigate('/member/membership') },
    canBuy: !user || user.role === 'MEMBER',
  }
}

export function PlanCard({ plan, featured, index = 0 }: { plan: MembershipPlan; featured?: boolean; index?: number }) {
  const purchase = usePurchasePlan()
  const monthly = Number(plan.price) / Math.max(plan.durationMonths, 1)
  return (
    <article className={`plan-card plan-tone-${index % 3} ${featured ? 'is-featured' : ''}`}>
      {featured && <span className="plan-flag-inline"><Sparkles size={13} />Phổ biến nhất</span>}
      <div className="plan-body">
        <div className="plan-head"><h3>{plan.name}</h3></div>
        <div className="plan-price"><b>{money(plan.price)}</b>{plan.durationMonths > 1 && <span>≈ {money(monthly)}/tháng</span>}</div>
        {plan.description && <p className="muted small">{plan.description}</p>}
        <ul className="plan-perks">{PERKS.map((p) => <li key={p}><Check size={16} />{p}</li>)}</ul>
        <Button variant={featured ? 'primary' : 'secondary'} block onClick={purchase.open} disabled={!purchase.canBuy}>
          {purchase.canBuy ? 'Chọn gói này' : 'Dành cho hội viên'}
        </Button>
      </div>
      <Modal open={purchase.confirming} onClose={purchase.cancel} title="Xác nhận mua gói" description="Kiểm tra thông tin gói trước khi tạo đơn."
        footer={<>
          <Button variant="secondary" onClick={purchase.cancel}>Hủy</Button>
          <Button loading={purchase.pending} onClick={() => purchase.confirm(plan.id)}>Tạo đơn & thanh toán</Button>
        </>}>
        <div className="stack" style={{ ['--gap' as string]: '16px' }}>
          <div className="confirm-summary">
            <Kv items={[
              ['Gói', <b key="n">{plan.name}</b>],
              ['Thời hạn', `${plan.durationMonths} tháng`],
              ['Quyền lợi', PERKS[0]],
              ['Giá', <b key="p">{money(plan.price)}</b>],
            ]} />
          </div>
          <p className="booking-note"><ShieldCheck size={16} aria-hidden="true" /><span>Nếu đang có gói hiệu lực, gói mới tự nối tiếp sau ngày hết hạn — không mất ngày nào.</span></p>
        </div>
      </Modal>
      <PayOrderDialog orderId={purchase.orderId} onClose={purchase.closePay} />
    </article>
  )
}

export default function Memberships() {
  const query = useApi<MembershipPlan[]>('/memberships/plans')
  return (
    <div className="page-public">
      <section className="public-hero">
        <img src={IMG.facilities[1]} alt="" />
        <div className="container public-hero-copy">
          <span className="eyebrow light">Gói hội viên</span>
          <h1>Một thẻ, mở cửa mọi buổi tập</h1>
          <p>Chọn thời hạn phù hợp. Gói mới tự nối tiếp sau ngày hết hạn của gói hiện tại — không mất ngày nào.</p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <QueryState query={query} isEmpty={(d) => !d.length} empty={<Empty title="Chưa có gói đang bán">Vui lòng quay lại sau hoặc liên hệ quầy lễ tân.</Empty>}>
            {(plans) => <div className="plan-grid">{plans.map((p, i) => <PlanCard key={p.id} plan={p} index={i} featured={plans.length >= 3 ? i === 1 : i === 0} />)}</div>}
          </QueryState>
        </div>
      </section>
    </div>
  )
}
