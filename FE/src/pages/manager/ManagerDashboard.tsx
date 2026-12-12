import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, BadgePercent, Banknote, Download, DoorOpen, FileText, HandCoins, LifeBuoy, ReceiptText, BarChart3, Undo2, Wallet, TrendingDown, TrendingUp, UserPlus, Users } from 'lucide-react'
import { Button, Card, Chip, Empty, PageHeader, QueryState, Segmented, Stat, Tabs } from '@/components/ui'
import { BarChart } from '@/components/BarChart'
import { FilterCard, FilterField, FilterMenu } from '@/components/FilterCard'
import { useApi } from '@/lib/hooks'
import { download } from '@/lib/api'
import { compactMoney, isoDay, money, number, toNumber } from '@/lib/format'
import { CHANNEL, ITEM_TYPE } from '@/lib/labels'
import { useAuth } from '@/lib/auth'

type Dashboard = {
  activeMembers: number; newMembersThisMonth: number; classesToday: number; roomsInUse: number; totalRooms: number; roomsInMaintenance: number
  monthlyRevenue: number | string; previousMonthRevenue: number | string; pendingRefunds: number; openSupportRequests: number; pendingOrders: number
  classStatus: Record<string, number>; trend: { month: string; revenue: number; registrations: number }[]
  upcomingSessions: { id: number; classId: number; className: string; sport?: { name: string }; coach?: { displayName: string }; room?: { name: string }; startsAt: string; endsAt: string }[]
}

const pct = (v: number) => `${(v * 100).toFixed(1).replace('.0', '')}%`

export function ManagerDashboard() {
  const { user } = useAuth()
  const query = useApi<Dashboard>('/reports/dashboard')
  // Biểu đồ doanh thu theo tháng (cùng nguồn với trang Báo cáo)
  const revenueTrend = useApi<Analytics>('/reports/revenue/analytics', { period: 'MONTH' })
  return (
    <QueryState query={query}>
      {(d) => {
        const revenue = toNumber(d.monthlyRevenue)
        const todo = [
          { n: d.pendingRefunds, label: 'Yêu cầu hoàn tiền chờ duyệt', to: '/manager/refunds', icon: <HandCoins /> },
          { n: d.openSupportRequests, label: 'Yêu cầu hỗ trợ đang mở', to: '/manager/support', icon: <LifeBuoy /> },
          { n: d.pendingOrders, label: 'Đơn hàng chờ thanh toán', to: '/manager/payments', icon: <ReceiptText /> },
          { n: d.roomsInMaintenance, label: 'Phòng đang bảo trì', to: '/manager/rooms', icon: <AlertTriangle /> },
        ]
        const pending = todo.reduce((n, t) => n + t.n, 0)
        return (
          <div className="stack" style={{ ['--gap' as string]: '24px' }}>
            <section className="welcome">
              <div className="welcome-copy">
                <h1>Chào mừng quay lại, {user?.displayName?.split(' ').slice(-1)[0] ?? 'bạn'}!</h1>
                <p>{pending ? <>Có <b>{pending}</b> việc đang chờ bạn xử lý.</> : 'Không có việc nào đang chờ xử lý.'}</p>
              </div>
              <div className="row welcome-actions">
                <Link to="/manager/reports" className="btn btn-light"><FileText />Báo cáo <ArrowRight /></Link>
                <Link to="/manager/classes" className="btn btn-outline-light">Lớp nhóm</Link>
                <Link to="/manager/payments" className="btn btn-outline-light">Giao dịch</Link>
              </div>
            </section>
            <div className="grid grid-2 stats-h">
              <Stat icon={<HandCoins />} label="Doanh thu tháng này" value={compactMoney(revenue)} />
              <Stat icon={<Users />} tone="lime" label="Hội viên hoạt động" value={number(d.activeMembers)} />
              <Stat icon={<UserPlus />} tone="sky" label="Hội viên mới tháng này" value={number(d.newMembersThisMonth)} />
              <Stat icon={<DoorOpen />} tone="orange" label="Phòng đang dùng" value={`${d.roomsInUse}/${d.totalRooms}`} />
            </div>
            <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' }}>
              <section className="home-col">
                <div className="home-col-head"><h2 className="card-title">Doanh thu theo tháng</h2></div>
                <Card pad={false} className="agenda-card">
                  <div className="card-body">
                  <QueryState query={revenueTrend}>
                    {(a) => <BarChart title="Doanh thu thuần theo tháng" height={240} tableToggle={false} labelHeader="Tháng" data={a.trend.map((t) => ({ label: `T${Number(t.periodStart.slice(5, 7))}/${t.periodStart.slice(2, 4)}`, value: toNumber(t.net) }))} format={compactMoney} />}
                  </QueryState>
                  </div>
                  <div className="card-link-foot"><Link to="/manager/reports" className="link small"><BarChart3 size={15} />Xem báo cáo<ArrowRight size={14} /></Link></div>
                </Card>
              </section>
              <section className="home-col">
                <div className="home-col-head"><h2 className="card-title">Việc cần xử lý</h2>{pending > 0 && <Chip tone="orange">{pending} việc</Chip>}</div>
                <Card pad={false} className="agenda-card">
                  <ul className="todo-list is-joined">
                    {todo.map((t) => (
                      <li key={t.to}><Link to={t.to} className={`todo ${t.n ? '' : 'is-clear'}`}><span className="todo-icon">{t.icon}</span><span className="grow todo-label">{t.label}<b className="todo-count">{t.n}</b></span><ArrowRight className="todo-arrow" /></Link></li>
                    ))}
                  </ul>
                </Card>
              </section>
            </div>
          </div>
        )
      }}
    </QueryState>
  )
}

/* ============================== Reports ============================== */
type Metrics = { gross: number; refunds: number; net: number; transactions: number; averageTransaction: number; refundRate: number }
type Analytics = { period: string; range: { from: string; to: string }; current: Metrics; previous: Metrics; yearAgo: Metrics; change: { previous: number | null; yearAgo: number | null }; trend: ({ periodStart: string } & Metrics)[] }
type Revenue = { gross: number | string; discount: number | string; refunds: number | string; net: number | string; transactions: number; walletTopUps?: number | string; byChannel: Record<string, number | string>; byService: Record<string, number | string>; bySport?: Record<string, number | string> | { sport: string; amount: number }[] }

export function ManagerReports() {
  const [tab, setTab] = useState<'revenue' | 'detail'>('revenue')
  return (
    <>
      <PageHeader title="Báo cáo" subtitle="Xu hướng doanh thu theo tháng, quý, năm và chi tiết theo khoảng ngày. Xuất Excel cho kế toán." />
      <div style={{ marginBottom: 20 }}><Tabs value={tab} onChange={setTab} items={[{ value: 'revenue', label: 'Xu hướng doanh thu' }, { value: 'detail', label: 'Chi tiết doanh thu' }]} /></div>
      {tab === 'revenue' && <RevenueReport view="trend" />}
      {tab === 'detail' && <RevenueReport view="detail" />}
    </>
  )
}

const monthStart = () => `${isoDay().slice(0, 7)}-01`

function DateRange({ from, to, onFrom, onTo, onExport }: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void; onExport: () => void }) {
  return (
    <div className="row" style={{ ['--gap' as string]: '8px', flexWrap: 'nowrap' }}>
      <FilterMenu active={from !== monthStart() || to !== isoDay() ? 1 : 0} onReset={() => { onFrom(monthStart()); onTo(isoDay()) }}>
        <FilterField label="Từ ngày"><input className="input" type="date" value={from} max={to} onChange={(e) => e.target.value && onFrom(e.target.value)} aria-label="Từ ngày" /></FilterField>
        <FilterField label="Đến ngày"><input className="input" type="date" value={to} min={from} onChange={(e) => e.target.value && onTo(e.target.value)} aria-label="Đến ngày" /></FilterField>
      </FilterMenu>
      <Button variant="secondary" onClick={onExport}><Download />Xuất Excel</Button>
    </div>
  )
}

/** Cơ cấu doanh thu: mỗi dòng có tên, tỉ trọng, số tiền và thanh tỉ lệ */
function Breakdown({ title, icon, rows }: { title: string; icon: ReactNode; rows: { label: string; value: number }[] }) {
  const sorted = [...rows].sort((a, b) => b.value - a.value)
  const total = sorted.reduce((sum, x) => sum + x.value, 0)
  return (
    <section className="card breakdown">
      <header className="breakdown-head"><span className="breakdown-icon">{icon}</span><span className="occ-info grow"><b>{title}</b><span className="xs muted">Tổng {money(total)}</span></span></header>
      {sorted.length ? (
        <ul className="breakdown-list">
          {sorted.map((x, i) => {
            const share = total ? x.value / total : 0
            return (
              <li key={x.label}>
                <div className="breakdown-row"><span className="breakdown-label"><i className={`breakdown-rank${i === 0 ? ' is-top' : ''}`}>{i + 1}</i>{x.label}<span className="breakdown-share">{pct(share)}</span></span><b className="breakdown-value">{compactMoney(x.value)}</b></div>
                <span className="breakdown-track"><span className="breakdown-fill" style={{ width: `${Math.max(2, share * 100)}%` }} /></span>
              </li>
            )
          })}
        </ul>
      ) : <div className="card-body"><Empty title="Chưa có doanh thu" /></div>}
    </section>
  )
}

function RevenueReport({ view }: { view: 'trend' | 'detail' }) {
  const [period, setPeriod] = useState<'MONTH' | 'QUARTER' | 'YEAR'>('MONTH')
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(isoDay())
  const analytics = useApi<Analytics>('/reports/revenue/analytics', { period })
  const report = useApi<Revenue>('/reports/revenue', { from, to: `${to}T23:59:59` })
  // note: BE chỉ trả % thay đổi của doanh thu thuần (change.previous, null khi kỳ trước = 0); các chỉ số khác tự so với kỳ trước
  const rateVsPrevious = (a: Analytics, key: keyof Metrics) => {
    const base = toNumber(a.previous[key])
    return base === 0 ? null : (toNumber(a.current[key]) - base) / Math.abs(base)
  }
  const changeChip = (v?: number | null) => v == null ? null : <span className={`kpi-delta ${v >= 0 ? 'is-up' : 'is-down'}`}>{v >= 0 ? <TrendingUp /> : <TrendingDown />}{v >= 0 ? '+' : ''}{pct(v)}</span>
  const periodLabel = { MONTH: 'tháng', QUARTER: 'quý', YEAR: 'năm' }[period]
  return (
    <div className="stack" style={{ ['--gap' as string]: '24px' }}>
      {view === 'trend' && <div>
      <FilterCard title="Xu hướng doanh thu" description={`So sánh với ${periodLabel} trước`} style={{ marginBottom: 16 }}>
        <Segmented label="Chu kỳ" value={period} onChange={setPeriod} items={[{ value: 'MONTH', label: 'Tháng' }, { value: 'QUARTER', label: 'Quý' }, { value: 'YEAR', label: 'Năm' }]} />
      </FilterCard>
      <QueryState query={analytics}>
        {(a) => (
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            <div className="grid grid-2 stats-h">
              <Stat icon={<HandCoins />} label={<span className="stat-label-row">Doanh thu thuần {periodLabel} này{changeChip(a.change.previous)}</span>} value={compactMoney(a.current.net)} />
              <Stat icon={<ReceiptText />} tone="sky" label={<span className="stat-label-row">Giao dịch{changeChip(rateVsPrevious(a, 'transactions'))}</span>} value={number(a.current.transactions)} />
              <Stat icon={<Wallet />} tone="lime" label={<span className="stat-label-row">Giá trị TB/giao dịch{changeChip(rateVsPrevious(a, 'averageTransaction'))}</span>} value={compactMoney(a.current.averageTransaction)} />
              <Stat icon={<Undo2 />} tone="orange" label="Tỷ lệ hoàn tiền" value={pct(a.current.refundRate || 0)} />
            </div>
            <Card>
              <BarChart title={`Doanh thu thuần theo ${periodLabel}`} height={260} labelHeader={periodLabel.charAt(0).toUpperCase() + periodLabel.slice(1)} data={a.trend.map((t) => ({ label: period === 'YEAR' ? t.periodStart.slice(0, 4) : period === 'QUARTER' ? `Q${Math.floor((Number(t.periodStart.slice(5, 7)) - 1) / 3) + 1}/${t.periodStart.slice(0, 4)}` : `${t.periodStart.slice(5, 7)}/${t.periodStart.slice(0, 4)}`, value: toNumber(t.net) }))} format={compactMoney} />
            </Card>
          </div>
        )}
      </QueryState>
      </div>}
      {view === 'detail' && <div>
      <FilterCard title="Chi tiết theo khoảng ngày" description="Doanh thu gộp, giảm giá, hoàn tiền và cơ cấu nguồn thu" style={{ marginBottom: 16 }}>
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} onExport={() => download('/reports/revenue/export', { from, to: `${to}T23:59:59` }, `doanh-thu-${from}-${to}.xlsx`)} />
      </FilterCard>
      <QueryState query={report}>
        {(r) => (
          <div className="stack" style={{ ['--gap' as string]: '16px' }}>
            <div className="grid grid-2 stats-h">
              <Stat icon={<Banknote />} label="Doanh thu gộp" value={money(r.gross)} />
              <Stat icon={<BadgePercent />} tone="sky" label="Giảm giá" value={<>−{money(r.discount)}</>} />
              <Stat icon={<Undo2 />} tone="orange" label="Hoàn tiền" value={<>−{money(r.refunds)}</>} />
              <Stat icon={<HandCoins />} tone="lime" label={<span className="stat-label-stack">Doanh thu thuần<span className="xs muted">{number(r.transactions)} giao dịch</span></span>} value={money(r.net)} />
            </div>
            <div className="grid grid-2">
              <Breakdown title="Theo kênh thanh toán" icon={<Wallet />} rows={Object.entries(r.byChannel).map(([k, v]) => ({ label: CHANNEL[k] ?? k, value: toNumber(v) }))} />
              <Breakdown title="Theo loại dịch vụ" icon={<ReceiptText />} rows={Object.entries(r.byService).map(([k, v]) => ({ label: ITEM_TYPE[k] ?? k, value: toNumber(v) }))} />
            </div>
          </div>
        )}
      </QueryState>
      </div>}
    </div>
  )
}
