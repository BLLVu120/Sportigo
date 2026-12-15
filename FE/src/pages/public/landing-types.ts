type Ref = { id: number; name: string; imageUrl?: string | null }
type UserRef = { id: number; displayName: string; avatarUrl?: string | null }

export type LandingClass = {
  id: number
  name: string
  description?: string | null
  capacity: number
  tuitionFee: string | number
  startDate: string
  endDate: string
  totalSessions?: number | null
  sessionsPerWeek?: number | null
  sport?: Ref
  coach?: { userId: number; user: UserRef }
  sessions?: { id: number; startsAt: string; endsAt: string; room?: { id: number; name: string } }[]
  _count?: { registrations: number }
}

export type LandingPrivateCourse = {
  id: number
  name: string
  description?: string | null
  price: string | number
  totalSessions: number
  sessionDurationMinutes: number
  validityDays: number
  sport?: Ref
  coaches?: { coach: { userId: number; user: UserRef } }[]
}

export type LandingCoach = {
  userId: number
  bio?: string | null
  hiredAt?: string | null
  user: UserRef
  coachSports?: { sport: { id: number; name: string } }[]
}

export type LandingData = {
  facilities: { id: number; name: string; description?: string | null; imageUrl?: string | null }[]
  settings: { hotline: string; openingHours: string; location: string; brandDescription: string; authPromotionTitle?: string | null; authPromotionDescription?: string | null } | null
  stats: { activeMembers: number; sessionsThisWeek: number; activeCoaches: number; activeSports: number }
  featured: { groupClasses: LandingClass[]; privateCourses: LandingPrivateCourse[] }
  coaches: LandingCoach[]
}

export type MembershipPlan = { id: number; name: string; durationMonths: number; price: string | number; description?: string | null; status: string }
