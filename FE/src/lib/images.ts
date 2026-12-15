// Ảnh thể thao sinh cục bộ (WebP nén) — xem scripts/generate-images.mjs
import heroSwim from '@/assets/img/hero-swim.webp'
import heroTennis from '@/assets/img/hero-tennis.webp'
import heroBasketball from '@/assets/img/hero-basketball.webp'
import heroTrack from '@/assets/img/hero-track.webp'
import authTrack from '@/assets/img/auth-track.webp'
import authPool from '@/assets/img/auth-pool.webp'
import facilityPool from '@/assets/img/facility-pool.webp'
import facilityGym from '@/assets/img/facility-gym.webp'
import facilityCourt from '@/assets/img/facility-court.webp'
import facilityStudio from '@/assets/img/facility-studio.webp'
import facilityTennis from '@/assets/img/facility-tennis.webp'
import facilityBoxing from '@/assets/img/facility-boxing.webp'
import sportSwimming from '@/assets/img/sport-swimming.webp'
import sportTennis from '@/assets/img/sport-tennis.webp'
import sportBasketball from '@/assets/img/sport-basketball.webp'
import sportRunning from '@/assets/img/sport-running.webp'
import sportGym from '@/assets/img/sport-gym.webp'
import sportYoga from '@/assets/img/sport-yoga.webp'
import sportBoxing from '@/assets/img/sport-boxing.webp'
import sportBadminton from '@/assets/img/sport-badminton.webp'
import sportFootball from '@/assets/img/sport-football.webp'
import coach1 from '@/assets/img/coach-1.webp'
import coach2 from '@/assets/img/coach-2.webp'
import coach3 from '@/assets/img/coach-3.webp'
import coach4 from '@/assets/img/coach-4.webp'
import coach5 from '@/assets/img/coach-5.webp'
import coach6 from '@/assets/img/coach-6.webp'

export const IMG = {
  heroes: [heroSwim, heroTennis, heroBasketball, heroTrack],
  auth: { login: authTrack, register: authPool },
  facilities: [facilityPool, facilityGym, facilityCourt, facilityStudio, facilityTennis, facilityBoxing],
  coaches: [coach1, coach2, coach3, coach4, coach5, coach6],
}

const SPORT_MATCHERS: [RegExp, string][] = [
  [/bơi|swim/i, sportSwimming],
  [/tennis|quần vợt/i, sportTennis],
  [/bóng rổ|basket/i, sportBasketball],
  [/chạy|run|điền kinh/i, sportRunning],
  [/gym|thể hình|fitness|tạ|crossfit/i, sportGym],
  [/yoga|pilates|thiền|dance|nhảy|aerobic/i, sportYoga],
  [/boxing|quyền anh|võ|kick|muay|mma/i, sportBoxing],
  [/cầu lông|badminton|pickleball/i, sportBadminton],
  [/bóng đá|football|soccer|futsal/i, sportFootball],
]
const ROTATION = [sportGym, sportSwimming, sportTennis, sportYoga, sportBasketball, sportBoxing, sportBadminton, sportRunning, sportFootball]

/** Ảnh minh họa theo tên môn; dùng khi dữ liệu BE chưa có imageUrl */
export function sportImage(name?: string | null, seed = 0, remote?: string | null) {
  if (remote) return remote
  const hit = SPORT_MATCHERS.find(([re]) => re.test(name ?? ''))
  return hit ? hit[1] : ROTATION[Math.abs(seed) % ROTATION.length]
}

export const coachImage = (seed: number, remote?: string | null) => remote || IMG.coaches[Math.abs(seed) % IMG.coaches.length]

/** Cơ sở vật chất chưa có ảnh riêng: chọn ảnh minh họa theo tên (hồ bơi, gym, sân…) */
const FACILITY_IMAGE_RULES: [RegExp, number][] = [
  [/bơi|hồ|pool/i, 0], [/gym|thể lực|sức mạnh|tạ|cardio/i, 1], [/bóng|rổ|court|đa năng/i, 2],
  [/yoga|studio|múa|aerobic/i, 3], [/tennis|cầu lông|pickleball/i, 4], [/võ|boxing|đấu/i, 5],
]
export function facilityImage(name: string, seed = 0, remote?: string | null) {
  return remote || IMG.facilities[FACILITY_IMAGE_RULES.find(([re]) => re.test(name))?.[1] ?? Math.abs(seed) % IMG.facilities.length]
}
