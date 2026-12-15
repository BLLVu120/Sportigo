import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { PublicLayout } from '@/layouts/PublicLayout'
import { AppShell } from '@/layouts/AppShell'
import { Loading } from '@/components/ui'
import { Logo } from '@/components/Logo'
import Landing from '@/pages/public/Landing'
import { ForgotPassword, Login, Register, ResetPassword, VerifyEmail } from '@/pages/auth/AuthPages'

/** Lazy-load một named export; mỗi module trang thành một chunk riêng */
function named<M extends Record<string, unknown>>(loader: () => Promise<M>, key: keyof M) {
  return lazy(() => loader().then((m) => ({ default: m[key] as ComponentType<Record<string, unknown>> })))
}

const pub = () => import('@/pages/public/Classes')
const Classes = named(pub, 'default')
// Trang UI kit chỉ đăng ký ở dev, không có trong bản build thật
const UiKit = import.meta.env.DEV ? lazy(() => import('./pages/dev/UiKit')) : null
const ClassDetail = named(() => import('@/pages/public/ClassDetail'), 'default')
const Memberships = named(() => import('@/pages/public/Memberships'), 'default')
const PrivateCourses = named(() => import('@/pages/public/PrivateCourses'), 'default')

const shared = () => import('@/pages/shared/SharedPages')
const Profile = named(shared, 'Profile')
const SupportList = named(shared, 'SupportList')
const SupportThread = named(shared, 'SupportThread')

const MemberHome = named(() => import('@/pages/member/MemberHome'), 'default')
const MyClasses = named(() => import('@/pages/member/MyClasses'), 'default')
const checkout = () => import('@/pages/member/Checkout')
const PaymentResult = named(checkout, 'PaymentResult')
const mPriv = () => import('@/pages/member/MemberPrivate')
const MemberPrivateCourses = named(mPriv, 'MemberPrivateCourses')
const PrivateCourseBooking = named(mPriv, 'PrivateCourseBooking')
const EnrollmentDetail = named(mPriv, 'EnrollmentDetail')
const mAcc = () => import('@/pages/member/MemberAccount')
const MemberTraining = named(mAcc, 'MemberTraining')
const MemberAttendance = named(mAcc, 'MemberAttendance')
const MemberMembership = named(mAcc, 'MemberMembership')
const MemberWallet = named(mAcc, 'MemberWallet')

const coach = () => import('@/pages/coach/CoachPages')
const CoachDashboard = named(coach, 'CoachDashboard')
const CoachSchedule = named(coach, 'CoachSchedule')
const CoachMembers = named(coach, 'CoachMembers')
const CoachPrivate = named(coach, 'CoachPrivate')
const CoachEnrollmentDetail = named(coach, 'CoachEnrollmentDetail')
const CoachClassDetail = named(coach, 'CoachClassDetail')
const CoachPlans = named(coach, 'CoachPlans')
const CoachPlanDetail = named(coach, 'CoachPlanDetail')
const CoachAssessments = named(coach, 'CoachAssessments')
const CoachAvailability = named(coach, 'CoachAvailability')
const CoachAbsences = named(coach, 'CoachAbsences')

const staff = () => import('@/pages/staff/StaffPages')
const MyPayroll = named(staff, 'MyPayroll')
const ReceptionCheckIn = named(staff, 'ReceptionCheckIn')
const ReceptionDashboard = named(staff, 'ReceptionDashboard')
const ReceptionMembers = named(staff, 'ReceptionMembers')
const ReceptionRegister = named(staff, 'ReceptionRegister')
const ReceptionCashier = named(staff, 'ReceptionCashier')
const ReceptionShifts = named(staff, 'ReceptionShifts')

const mDash = () => import('@/pages/manager/ManagerDashboard')
const ManagerDashboard = named(mDash, 'ManagerDashboard')
const ManagerReports = named(mDash, 'ManagerReports')
const mOps = () => import('@/pages/manager/ManagerOps')
const ManagerSports = named(mOps, 'ManagerSports')
const ManagerRooms = named(mOps, 'ManagerRooms')
const ManagerClasses = named(mOps, 'ManagerClasses')
const ManagerClassDetail = named(mOps, 'ManagerClassDetail')
const ManagerPrivateCourses = named(mOps, 'ManagerPrivateCourses')
const ManagerPrivateCourseDetail = named(mOps, 'ManagerPrivateCourseDetail')
const ManagerPlans = named(mOps, 'ManagerPlans')
const mPeople = () => import('@/pages/manager/ManagerPeople')
const ManagerUsers = named(mPeople, 'ManagerUsers')
const ManagerStaff = named(mPeople, 'ManagerStaff')
const mSched = () => import('@/pages/manager/ManagerSchedule')
const ManagerAvailability = named(mSched, 'ManagerAvailability')
const ManagerSessionCoaches = named(mSched, 'ManagerSessionCoaches')
const ManagerAbsences = named(mSched, 'ManagerAbsences')
const ManagerShifts = named(mSched, 'ManagerShifts')
const ManagerPayroll = named(mSched, 'ManagerPayroll')
const mFin = () => import('@/pages/manager/ManagerFinance')
const ManagerPayments = named(mFin, 'ManagerPayments')
const ManagerRefunds = named(mFin, 'ManagerRefunds')
const ManagerPromotions = named(mFin, 'ManagerPromotions')
const ManagerAudit = named(mFin, 'ManagerAudit')
const mContent = () => import('@/pages/manager/ManagerContent')
const ManagerDisputes = named(mContent, 'ManagerDisputes')
const ManagerLandingFacilities = named(mContent, 'ManagerLandingFacilities')

const page = (el: ReactNode) => <Suspense fallback={<Loading />}>{el}</Suspense>

/** Route chung cho mọi vai trò đã đăng nhập: hồ sơ, thông báo, hỗ trợ */
function commonRoutes(base: string, staffView: boolean) {
  return [
    <Route key="profile" path="profile" element={page(<Profile />)} />,
    <Route key="support" path="support" element={page(<SupportList base={base} staff={staffView} />)} />,
    <Route key="support-id" path="support/:id" element={page(<SupportThread base={base} staff={staffView} />)} />,
  ]
}

/** URL cũ /classes/:id trong khu hội viên → /member/browse/:id */
function RedirectBrowse() {
  const { id } = useParams()
  return <Navigate to={`/member/browse/${id}`} replace />
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Landing />} />
        <Route path="classes" element={page(<Classes />)} />
        <Route path="classes/:id" element={page(<ClassDetail />)} />
        <Route path="private-courses" element={page(<PrivateCourses />)} />
        <Route path="memberships" element={page(<Memberships />)} />
      </Route>

      <>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
      </>

      <Route path="member" element={<AppShell role="MEMBER" />}>
        <Route index element={page(<MemberHome />)} />
        <Route path="browse" element={page(<Classes basePath="/member/browse" embedded />)} />
        <Route path="browse/:id" element={page(<ClassDetail back="/member/browse" />)} />
        <Route path="classes" element={page(<MyClasses />)} />
        <Route path="classes/:id" element={<RedirectBrowse />} />
        <Route path="private-courses" element={page(<MemberPrivateCourses />)} />
        <Route path="private-courses/:id" element={page(<PrivateCourseBooking />)} />
        <Route path="enrollments/:id" element={page(<EnrollmentDetail />)} />
        <Route path="training" element={page(<MemberTraining />)} />
        <Route path="attendance" element={page(<MemberAttendance />)} />
        <Route path="membership" element={page(<MemberMembership />)} />
        <Route path="history" element={<Navigate to="/member/membership?tab=checkins" replace />} />
        <Route path="wallet" element={page(<MemberWallet />)} />
        <Route path="payments/result" element={page(<PaymentResult />)} />
        {commonRoutes('/member', false)}
      </Route>

      <Route path="coach" element={<AppShell role="COACH" />}>
        <Route index element={page(<CoachDashboard />)} />
        <Route path="schedule" element={page(<CoachSchedule />)} />
        <Route path="classes/:id" element={page(<CoachClassDetail />)} />
        <Route path="members" element={page(<CoachMembers />)} />
        <Route path="private" element={page(<CoachPrivate />)} />
        <Route path="private/:id" element={page(<CoachEnrollmentDetail />)} />
        <Route path="plans" element={page(<CoachPlans />)} />
        <Route path="plans/:id" element={page(<CoachPlanDetail />)} />
        <Route path="assessments" element={page(<CoachAssessments />)} />
        <Route path="attendance" element={<Navigate to="/coach/schedule?tab=history" replace />} />
        <Route path="availability" element={page(<CoachAvailability />)} />
        <Route path="absences" element={page(<CoachAbsences />)} />
        <Route path="payroll" element={page(<MyPayroll />)} />
        {commonRoutes('/coach', false)}
      </Route>

      <Route path="staff" element={<AppShell role="RECEPTIONIST" />}>
        <Route index element={page(<ReceptionDashboard />)} />
        <Route path="check-in" element={page(<ReceptionCheckIn />)} />
        <Route path="members" element={page(<ReceptionMembers />)} />
        <Route path="register" element={page(<ReceptionRegister />)} />
        <Route path="cashier" element={page(<ReceptionCashier />)} />
        <Route path="shifts" element={page(<ReceptionShifts />)} />
        <Route path="payroll" element={page(<MyPayroll />)} />
        {commonRoutes('/staff', true)}
      </Route>

      <Route path="manager" element={<AppShell role="CENTER_MANAGER" />}>
        <Route index element={page(<ManagerDashboard />)} />
        <Route path="reports" element={page(<ManagerReports />)} />
        <Route path="sports" element={page(<ManagerSports />)} />
        <Route path="rooms" element={page(<ManagerRooms />)} />
        <Route path="classes" element={page(<ManagerClasses />)} />
        <Route path="classes/:id" element={page(<ManagerClassDetail />)} />
        <Route path="private-courses" element={page(<ManagerPrivateCourses />)} />
        <Route path="private-courses/:id" element={page(<ManagerPrivateCourseDetail />)} />
        <Route path="plans" element={page(<ManagerPlans />)} />
        <Route path="members" element={page(<ManagerUsers />)} />
        <Route path="users" element={<Navigate to="/manager/members" replace />} />
        <Route path="staff" element={page(<ManagerStaff />)} />
        <Route path="availability" element={page(<ManagerAvailability />)} />
        <Route path="session-coaches" element={page(<ManagerSessionCoaches />)} />
        <Route path="absences" element={page(<ManagerAbsences />)} />
        <Route path="shifts" element={page(<ManagerShifts />)} />
        <Route path="payroll" element={page(<ManagerPayroll />)} />
        <Route path="payments" element={page(<ManagerPayments />)} />
        <Route path="refunds" element={page(<ManagerRefunds />)} />
        <Route path="promotions" element={page(<ManagerPromotions />)} />
        <Route path="audit" element={page(<ManagerAudit />)} />
        <Route path="disputes" element={page(<ManagerDisputes />)} />
        <Route path="landing-facilities" element={page(<ManagerLandingFacilities />)} />
        {commonRoutes('/manager', true)}
      </Route>

      {UiKit && <Route path="ui-kit" element={page(<UiKit />)} />}
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

function NotFound() {
  return (
    <main className="not-found">
      <Logo />
      <p className="not-found-code">404</p>
      <h1>Trang này đã rời sân</h1>
      <p className="muted">Đường dẫn không tồn tại hoặc đã được di chuyển.</p>
      <Link to="/" className="btn btn-primary btn-lg">Về trang chủ</Link>
    </main>
  )
}
