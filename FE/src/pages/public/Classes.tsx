import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Search, UserRound } from 'lucide-react'
import { Chip, Empty, PageHeader, Progress, QueryState } from '@/components/ui'
import { useApi } from '@/lib/hooks'
import { FilterField, FilterMenu } from '@/components/FilterCard'
import { dateLong, money } from '@/lib/format'
import { IMG, sportImage } from '@/lib/images'
import type { LandingClass } from './landing-types'

type ClassList = { data: LandingClass[]; pagination: { total: number } }

function ClassCard({ c, to }: { c: LandingClass; to: string }) {
  const taken = c._count?.registrations ?? 0
  const seats = Math.max(0, c.capacity - taken)
  return (
    <Link to={to} className="catalog-card card-hover">
      <div className="catalog-media">
        <img src={sportImage(c.sport?.name, c.id, c.sport?.imageUrl)} alt="" loading="lazy" />
        <Chip tone="ink" className="catalog-sport">{c.sport?.name ?? 'Lớp nhóm'}</Chip>
      </div>
      <div className="catalog-body">
        <h3>{c.name}</h3>
        <p className="muted small catalog-desc">{c.description || 'Giáo án theo trình độ, theo dõi tiến bộ sau mỗi buổi.'}</p>
        <div className="catalog-meta">
          <span><CalendarDays size={15} />{dateLong(c.startDate)}</span>
          <span><UserRound size={15} />HLV {c.coach?.user.displayName ?? '—'}</span>
        </div>
        <div className="catalog-seats">
          <Progress value={taken} max={c.capacity} tone={seats <= 3 ? 'orange' : undefined} label={`Đã đăng ký ${taken}/${c.capacity} học viên`} />
          <b className="tabular" aria-hidden="true">{taken}/{c.capacity}</b>
        </div>
        <div className="catalog-foot">
          <span className="small muted">Học phí</span>
          <b className="catalog-price">{money(c.tuitionFee)}</b>
        </div>
      </div>
    </Link>
  )
}

export default function Classes({ basePath = '/classes', embedded = false }: { basePath?: string; embedded?: boolean }) {
  const query = useApi<ClassList>('/bookings/classes', { limit: 100 })
  const [sport, setSport] = useState<number | 'all'>('all')
  const [search, setSearch] = useState('')
  const [date, setDate] = useState('')

  const classes = query.data?.data ?? []
  const sports = useMemo(() => {
    const map = new Map<number, string>()
    classes.forEach((c) => c.sport && map.set(c.sport.id, c.sport.name))
    return [...map.entries()]
  }, [classes])
  const filtered = classes.filter((c) =>
    (sport === 'all' || c.sport?.id === sport) &&
    (!search || `${c.name} ${c.coach?.user.displayName} ${c.sport?.name}`.toLowerCase().includes(search.toLowerCase())) &&
    (!date || (c.startDate.slice(0, 10) <= date && c.endDate.slice(0, 10) >= date)))

  const body = (
    <>
      <div className="catalog-filters card">
        <div className="input-wrap">
          <Search />
          <input className="input" type="search" placeholder="Tìm theo tên lớp, HLV, môn…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Tìm lớp" />
        </div>
        <FilterMenu active={(sport !== 'all' ? 1 : 0) + (date ? 1 : 0)} onReset={() => { setSport('all'); setDate('') }}>
          <FilterField label="Môn">
            <select className="select" value={sport} onChange={(e) => setSport(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
              <option value="all">Tất cả môn</option>
              {sports.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </FilterField>
          <FilterField label="Ngày học">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FilterField>
        </FilterMenu>
      </div>
      <QueryState query={query}>
        {() => filtered.length ? (
          <div className="catalog-grid">{filtered.map((c) => <ClassCard key={c.id} c={c} to={`${basePath}/${c.id}`} />)}</div>
        ) : <div className="card catalog-empty"><Empty title="Không có lớp phù hợp">Thử bỏ bớt bộ lọc hoặc quay lại sau — lớp mới được mở đăng ký hằng tuần.</Empty></div>}
      </QueryState>
    </>
  )

  if (embedded) return <><PageHeader title="Khám phá lớp" subtitle="Tìm lớp nhóm theo môn, ngày học và huấn luyện viên." />{body}</>
  return (
    <div className="page-public">
      <section className="public-hero">
        <img src={IMG.heroes[2]} alt="" />
        <div className="container public-hero-copy">
          <span className="eyebrow light">Lớp nhóm</span>
          <h1>Lịch lớp đang mở đăng ký</h1>
          <p>Lọc theo môn, ngày học và huấn luyện viên. Giữ chỗ ngay — thanh toán trong thời hạn để xác nhận.</p>
        </div>
      </section>
      <section className="section" style={{ paddingTop: 40 }}><div className="container">{body}</div></section>
    </div>
  )
}
