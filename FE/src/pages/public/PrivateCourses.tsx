import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Dumbbell, Search, Timer, UserRound } from 'lucide-react'
import { Chip, Empty, QueryState } from '@/components/ui'
import { useApi } from '@/lib/hooks'
import { FilterField, FilterMenu } from '@/components/FilterCard'
import { money } from '@/lib/format'
import { IMG, sportImage } from '@/lib/images'
import type { LandingPrivateCourse } from './landing-types'

/** Đặt khóa 1–1 nằm trong khu hội viên; khách sẽ được chuyển qua đăng nhập rồi quay lại đúng khóa */
const bookingPath = (id: number) => `/member/private-courses/${id}`

function PrivateCourseCard({ p }: { p: LandingPrivateCourse }) {
  const coaches = (p.coaches ?? []).map((c) => c.coach.user.displayName)
  return (
    <Link to={bookingPath(p.id)} className="catalog-card card-hover">
      <div className="catalog-media">
        <img src={sportImage(p.sport?.name, p.id, p.sport?.imageUrl)} alt="" loading="lazy" />
        <Chip tone="ink" className="catalog-sport">{p.sport?.name ?? 'Huấn luyện 1–1'}</Chip>
      </div>
      <div className="catalog-body">
        <h3>{p.name}</h3>
        <p className="muted small catalog-desc">{p.description || 'Giáo án riêng theo mục tiêu, chọn HLV và ca học phù hợp với lịch của bạn.'}</p>
        <div className="catalog-meta">
          <span><Dumbbell size={15} />{p.totalSessions} buổi</span>
          <span><Timer size={15} />{p.sessionDurationMinutes} phút</span>
          <span><CalendarDays size={15} />{p.validityDays} ngày</span>
          <span><UserRound size={15} />{coaches.length ? `${coaches.length} HLV phụ trách` : 'HLV sẽ được sắp xếp'}</span>
        </div>
        <div className="catalog-foot">
          <span className="small muted">Học phí</span>
          <b className="catalog-price">{money(p.price)}</b>
        </div>
      </div>
    </Link>
  )
}

export default function PrivateCourses() {
  const query = useApi<LandingPrivateCourse[]>('/public/private-courses')
  const [sport, setSport] = useState<number | 'all'>('all')
  const [search, setSearch] = useState('')

  const courses = query.data ?? []
  const sports = useMemo(() => {
    const map = new Map<number, string>()
    courses.forEach((p) => p.sport && map.set(p.sport.id, p.sport.name))
    return [...map.entries()]
  }, [courses])
  const term = search.trim().toLowerCase()
  const filtered = courses.filter((p) =>
    (sport === 'all' || p.sport?.id === sport) &&
    (!term || [p.name, p.sport?.name, ...(p.coaches ?? []).map((c) => c.coach.user.displayName)].join(' ').toLowerCase().includes(term)))

  return (
    <div className="page-public">
      <section className="public-hero">
        <img src={IMG.heroes[1]} alt="" />
        <div className="container public-hero-copy">
          <span className="eyebrow light">Huấn luyện 1–1</span>
          <h1>Lộ trình riêng theo mục tiêu</h1>
          <p>Chọn khóa và huấn luyện viên, rồi tự đặt từng ca học theo lịch rảnh của HLV.</p>
        </div>
      </section>
      <section className="section" style={{ paddingTop: 40 }}>
        <div className="container">
          <div className="catalog-filters card">
            <div className="input-wrap">
              <Search />
              <input className="input" type="search" placeholder="Tìm theo tên khóa, HLV, môn…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Tìm khóa 1–1" />
            </div>
            <FilterMenu active={sport !== 'all' ? 1 : 0} onReset={() => setSport('all')}>
              <FilterField label="Môn">
                <select className="select" value={sport} onChange={(e) => setSport(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
                  <option value="all">Tất cả môn</option>
                  {sports.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </FilterField>
            </FilterMenu>
          </div>
          <QueryState query={query}>
            {() => filtered.length ? (
              <div className="catalog-grid">{filtered.map((p) => <PrivateCourseCard key={p.id} p={p} />)}</div>
            ) : <div className="card catalog-empty"><Empty title="Không có khóa phù hợp">Thử bỏ bớt bộ lọc hoặc liên hệ lễ tân để được tư vấn lộ trình riêng.</Empty></div>}
          </QueryState>
        </div>
      </section>
    </div>
  )
}
