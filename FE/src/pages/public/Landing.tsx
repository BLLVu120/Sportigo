import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Clock, Dumbbell, Pause, Play, Trophy, UserRound, Users } from 'lucide-react'
import { Chip } from '@/components/ui'
import { useApi, useAutoAdvance } from '@/lib/hooks'
import { IMG, coachImage, sportImage } from '@/lib/images'
import { dateLong, money, number, time } from '@/lib/format'
import type { LandingCoach, LandingData, MembershipPlan } from './landing-types'
import { PlanCard } from './Memberships'

const SLIDE_MS = 6000

const HERO = {
  title: 'Tập đúng cách, tiến bộ mỗi ngày',
  subtitle: 'Lớp nhóm theo trình độ, huấn luyện 1–1 cùng HLV giàu kinh nghiệm và đánh giá tiến bộ định kỳ cho mọi môn thể thao.',
  image: IMG.heroes[0],
}

/** Hiện khi chưa có lớp nhóm đang mở */
const PLACEHOLDER_CLASSES = [
  { eyebrow: 'Bơi lội', subtitle: 'Bể bơi tiêu chuẩn, lộ trình từ làm quen nước đến thi đấu.' },
  { eyebrow: 'Tennis', subtitle: 'Lớp nhóm theo trình độ và huấn luyện 1–1 cùng HLV giàu kinh nghiệm.' },
  { eyebrow: 'Bóng rổ', subtitle: 'Giáo án kỹ thuật – thể lực – chiến thuật cho mọi lứa tuổi.' },
]

/** Rooms không có ảnh riêng: chọn ảnh minh họa theo tên phòng/sân */
const FACILITY_IMAGE_RULES: [RegExp, number][] = [
  [/bơi|hồ|pool/i, 0], [/gym|thể lực|tạ|cardio/i, 1], [/bóng|rổ|court|đa năng/i, 2],
  [/yoga|studio|múa|aerobic/i, 3], [/tennis|cầu lông|pickleball/i, 4], [/võ|boxing|đấu/i, 5],
]
const facilityImage = (name: string, i: number) => IMG.facilities[FACILITY_IMAGE_RULES.find(([re]) => re.test(name))?.[1] ?? i % IMG.facilities.length]

function useLanding() {
  return useApi<LandingData>('/public/landing')
}

/* ------------------------------ Hero ------------------------------ */
function Hero({ data }: { data?: LandingData }) {
  const stats = data?.stats

  return (
    <section className="hero" aria-label="Giới thiệu trung tâm">
      <div className="hero-slide is-active">
        <img src={HERO.image} alt="" className="hero-img" loading="eager" fetchPriority="high" />
      </div>
      <div className="hero-shade" aria-hidden="true" />
      <div className="container hero-content">
        <div className="hero-copy">
          <h1 className="hero-title">{HERO.title}</h1>
          <p className="hero-sub">{HERO.subtitle}</p>
          <div className="hero-ctas">
            <Link to="/register" className="btn btn-lg btn-energy">Đăng ký hội viên <ArrowRight /></Link>
            <Link to="/classes" className="btn btn-lg btn-outline-light">Xem lịch lớp nhóm</Link>
          </div>
        </div>
      </div>

      {stats && <div className="hero-stats">
        <div className="container hero-stats-inner">
          {[
            { icon: <Users />, value: number(stats.activeMembers), label: 'Hội viên đang hoạt động' },
            { icon: <CalendarDays />, value: number(stats.sessionsThisWeek), label: 'Buổi học 7 ngày tới' },
            { icon: <Trophy />, value: number(stats.activeCoaches), label: 'Huấn luyện viên' },
            { icon: <Dumbbell />, value: number(stats.activeSports), label: 'Môn thể thao' },
          ].map((s) => (
            <div key={s.label} className="hero-stat"><span className="hero-stat-icon">{s.icon}</span><div><b className="tabular">{s.value}</b><span>{s.label}</span></div></div>
          ))}
        </div>
      </div>}
    </section>
  )
}

/* ------------------------------ Facilities ------------------------------ */
function Facilities({ data }: { data?: LandingData }) {
  const items = (data?.facilities ?? []).map((f, i) => ({
    name: f.name,
    description: [`Sức chứa ${f.capacity} người`, f.location].filter(Boolean).join(' · '),
    image: facilityImage(f.name, i),
  }))
  if (!items.length) return null
  const loop = [...items, ...items]
  return (
    <section id="facilities" className="section facilities" aria-labelledby="fac-title">
      <div className="container section-head">
        <div>
          <span className="eyebrow">Cơ sở vật chất</span>
          <h2 id="fac-title" className="section-title">Không gian tập luyện chuẩn thi đấu</h2>
        </div>
        <p className="section-lead">Từ bể bơi, sân bóng đến studio — mọi khu vực được bảo trì định kỳ và đặt lịch thông minh để bạn luôn có chỗ tập.</p>
      </div>
      <div className="marquee" tabIndex={0} aria-label="Danh sách cơ sở vật chất, có thể cuộn ngang">
        <ul className="marquee-track">
          {loop.map((f, i) => (
            <li key={i} className="facility-card" aria-hidden={i >= items.length}>
              <img src={f.image} alt="" loading="lazy" />
              <div className="facility-meta"><b>{f.name}</b>{f.description && <span>{f.description}</span>}</div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------ Classes ------------------------------ */
function Classes({ data, loading }: { data?: LandingData; loading: boolean }) {
  const classes = data?.featured?.groupClasses ?? []
  const privates = data?.featured?.privateCourses ?? []
  return (
    <section className="section" aria-labelledby="cls-title">
      <div className="container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Lớp nhóm đang mở</span>
            <h2 id="cls-title" className="section-title">Chọn lớp, chốt lịch, bắt đầu ngay</h2>
          </div>
          <Link to="/classes" className="btn btn-secondary">Xem tất cả lớp <ArrowRight /></Link>
        </div>

        {loading ? (
          <div className="class-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 380, borderRadius: 24 }} />)}</div>
        ) : classes.length ? (
          <div className="class-grid">
            {classes.map((c, i) => {
              const seats = Math.max(0, c.capacity - (c._count?.registrations ?? 0))
              const next = c.sessions?.[0]
              return (
                <Link key={c.id} to={`/classes/${c.id}`} className={`class-card ${i === 0 && classes.length % 4 === 3 ? 'is-feature' : ''}`}>
                  <img src={sportImage(c.sport?.name, c.id, c.sport?.imageUrl)} alt="" loading="lazy" />
                  <div className="class-card-shade" />
                  <div className="class-card-top">
                    <Chip tone="ink">{c.sport?.name ?? 'Lớp nhóm'}</Chip>
                    <Chip tone={seats <= 3 ? 'orange' : 'lime'}>{seats > 0 ? `Còn ${seats} chỗ` : 'Hết chỗ · Waitlist'}</Chip>
                  </div>
                  <div className="class-card-body">
                    <h3>{c.name}</h3>
                    <div className="class-card-meta">
                      <span><CalendarDays size={15} />Khai giảng {dateLong(c.startDate)}</span>
                      {next && <span><Clock size={15} />{time(next.startsAt)} · {next.room?.name}</span>}
                      {c.coach && <span><UserRound size={15} />HLV {c.coach.user.displayName}</span>}
                    </div>
                    <div className="class-card-foot">
                      <span className="class-coach">Học phí</span>
                      <b>{money(c.tuitionFee)}</b>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        ) : (
          <div className="class-grid">
            {PLACEHOLDER_CLASSES.map((s, i) => (
              <Link key={i} to="/classes" className={`class-card ${i === 0 ? 'is-feature' : ''}`}>
                <img src={sportImage(s.eyebrow, i)} alt="" loading="lazy" />
                <div className="class-card-shade" />
                <div className="class-card-top"><Chip tone="ink">{s.eyebrow}</Chip></div>
                <div className="class-card-body"><h3>Lớp {s.eyebrow.toLowerCase()} theo trình độ</h3><p className="class-card-desc">{s.subtitle}</p><div className="class-card-foot"><span className="class-coach">Lịch khai giảng sắp công bố</span><ArrowRight /></div></div>
              </Link>
            ))}
          </div>
        )}

        {privates.length > 0 && (
          <div className="private-block" aria-labelledby="pc-title">
            <div className="section-head">
              <div>
                <span className="eyebrow">Huấn luyện 1–1</span>
                <h2 id="pc-title" className="section-title">Lộ trình riêng, chọn HLV và ca học phù hợp</h2>
              </div>
              <Link to="/private-courses" className="btn btn-secondary">Xem tất cả khóa <ArrowRight /></Link>
            </div>
            <div className="class-grid">
              {privates.slice(0, 4).map((p) => {
                const coaches = (p.coaches ?? []).map((c) => c.coach.user.displayName)
                return (
                  <Link key={p.id} to={`/member/private-courses/${p.id}`} className="class-card">
                    <img src={sportImage(p.sport?.name, p.id, p.sport?.imageUrl)} alt="" loading="lazy" />
                    <div className="class-card-shade" />
                    <div className="class-card-top">
                      <Chip tone="ink">{p.sport?.name ?? 'Huấn luyện 1–1'}</Chip>
                      <Chip tone="sky">1 kèm 1</Chip>
                    </div>
                    <div className="class-card-body">
                      <h3>{p.name}</h3>
                      <div className="class-card-meta">
                        <span><CalendarDays size={15} />{p.totalSessions} buổi · dùng trong {p.validityDays} ngày</span>
                        <span><Clock size={15} />{p.sessionDurationMinutes} phút mỗi buổi</span>
                        {coaches.length > 0 && <span><UserRound size={15} />HLV {coaches.join(', ')}</span>}
                      </div>
                      <div className="class-card-foot">
                        <span className="class-coach">Học phí</span>
                        <b>{money(p.price)}</b>
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

/* ------------------------------ Plans ------------------------------ */
function Plans() {
  const query = useApi<MembershipPlan[]>('/memberships/plans')
  const plans = (Array.isArray(query.data) ? query.data : []).slice(0, 3)
  if (!query.isLoading && !plans.length) return null
  return (
    <section className="section plans-section" aria-labelledby="plan-title">
      <div className="container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Gói hội viên</span>
            <h2 id="plan-title" className="section-title">Tập không giới hạn, chi phí rõ ràng</h2>
          </div>
          <p className="section-lead">Gói hội viên mở quyền check-in phòng tập. Lớp nhóm và khóa 1–1 được đăng ký riêng theo nhu cầu.</p>
        </div>
        <div className="plan-grid">
          {query.isLoading ? [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 420, borderRadius: 28 }} />)
            : plans.map((plan, i) => <PlanCard key={plan.id} plan={plan} index={i} featured={plans.length === 3 ? i === 1 : i === 0} />)}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------ Coaches ------------------------------ */
const FALLBACK_COACHES: LandingCoach[] = ['Bơi lội', 'Thể hình', 'Boxing', 'Tennis', 'Yoga', 'Bóng đá'].map((sport, i) => ({
  userId: -i - 1, bio: `Đội ngũ huấn luyện ${sport.toLowerCase()} sẽ được cập nhật tại đây.`, user: { id: -i - 1, displayName: `Huấn luyện viên ${sport}` }, coachSports: [{ sport: { id: i, name: sport } }],
}))

function Coaches({ data }: { data?: LandingData }) {
  const coaches = data?.coaches?.length ? data.coaches : FALLBACK_COACHES
  const pages = Math.max(1, coaches.length - 2)
  const [paused, setPaused] = useState(false)
  const [hovering, setHovering] = useState(false)
  const { index, setIndex, next, prev, reduced } = useAutoAdvance(pages, SLIDE_MS, paused || hovering)
  const stopped = paused || reduced
  const trackRef = useRef<HTMLDivElement>(null)

  return (
    <section id="coaches" className="section coaches" aria-labelledby="coach-title"
      onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
      <div className="container">
        <div className="section-head">
          <div>
            <span className="eyebrow">Huấn luyện viên</span>
            <h2 id="coach-title" className="section-title">Đồng hành bởi những người hiểu bạn</h2>
          </div>
          <div className="row">
            <button type="button" className="round-btn" onClick={prev} aria-label="Huấn luyện viên trước"><ChevronLeft /></button>
            <button type="button" className="round-btn" onClick={() => setPaused((p) => !p)} disabled={reduced} aria-pressed={stopped} aria-label={stopped ? 'Tiếp tục tự chuyển' : 'Tạm dừng tự chuyển'}>{stopped ? <Play /> : <Pause />}</button>
            <button type="button" className="round-btn" onClick={next} aria-label="Huấn luyện viên tiếp theo"><ChevronRight /></button>
          </div>
        </div>
        <div className="coach-viewport" aria-roledescription="carousel" aria-label="Danh sách huấn luyện viên">
          <div ref={trackRef} className="coach-track" style={{ ['--i' as string]: index }}>
            {coaches.map((coach, i) => (
              <article key={coach.userId} className="coach-card" aria-hidden={i < index || i > index + 2} role="group" aria-roledescription="slide">
                <div className="coach-photo"><img src={coachImage(i, coach.user.avatarUrl)} alt="" loading="lazy" /></div>
                <div className="coach-info">
                  <div className="row" style={{ ['--gap' as string]: '6px' }}>
                    <h3>{coach.user.displayName}</h3>
                    {(coach.coachSports ?? []).slice(0, 3).map((cs) => <Chip key={cs.sport.id} tone="blue">{cs.sport.name}</Chip>)}
                  </div>
                  <p className="muted small">{coach.bio || 'Huấn luyện viên Sportigo — giáo án cá nhân hóa, theo dõi tiến bộ sau từng buổi.'}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
        <div className="coach-dots" role="tablist" aria-label="Chọn nhóm huấn luyện viên">
          {Array.from({ length: pages }).map((_, i) => <button key={i} type="button" role="tab" aria-selected={i === index} aria-label={`Nhóm ${i + 1}`} className={i === index ? 'is-active' : ''} onClick={() => setIndex(i)} />)}
        </div>
      </div>
    </section>
  )
}


/* ------------------------------ CTA ------------------------------ */
function CtaBand({ data }: { data?: LandingData }) {
  return (
    <section className="section">
      <div className="container">
        <div className="cta-band">
          <img src={IMG.heroes[3]} alt="" loading="lazy" />
          <div className="cta-band-copy">
            <h2>{data?.settings?.authPromotionTitle || 'Buổi tập đầu tiên bắt đầu từ một cú chạm'}</h2>
            <p>{data?.settings?.authPromotionDescription || 'Tạo tài khoản trong 1 phút, chọn lớp phù hợp và thanh toán bằng VNPay hoặc ví Sportigo.'}</p>
          </div>
          <div className="row">
            <Link to="/register" className="btn btn-lg btn-light">Tạo tài khoản</Link>
            <Link to="/classes" className="btn btn-lg btn-outline-light">Khám phá lớp học</Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export default function Landing() {
  const { data, isLoading } = useLanding()
  return (
    <>
      <Hero data={data} />
      <Facilities data={data} />
      <Classes data={data} loading={isLoading} />
      <Plans />
      <Coaches data={data} />
      <CtaBand data={data} />
    </>
  )
}
