import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '../../src/lib/prisma.js'
import {
  getManagerDashboard, getMemberHome, getPublicLanding, invalidatePublicLanding, listPublicPrivateCourses,
} from '../../src/modules/content/content.service.js'
import { hasTestDatabase } from '../support/test-database.js'
import {
  DAY, HOUR, createCoach, createGroupClass, createMember, createPrivateCourse, createRegistration, createRoom, createSport, resetDatabase,
} from '../training/fixtures.js'

// Giữa ngày giờ Việt Nam để "hôm nay" và "tháng này" không lệch theo múi giờ máy chạy test
const NOW = new Date('2026-12-10T05:00:00Z')
const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs)

describe.skipIf(!hasTestDatabase)('Nội dung trang chủ, trang hội viên và dashboard quản lý', () => {
  let member: Awaited<ReturnType<typeof createMember>>
  let coach: Awaited<ReturnType<typeof createCoach>>
  let registeredClassId: number
  let openClassId: number
  let upcomingSessionId: number
  let publicCourseId: number
  let hiddenCourseId: number

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    await resetDatabase()
    member = await createMember()
    coach = await createCoach()

    // Hội viên bị khóa và HLV đang nghỉ không được tính vào số liệu công khai
    const locked = await createMember()
    await prisma.user.update({ where: { id: locked.id }, data: { status: 'LOCKED' } })
    const onLeave = await createCoach()
    await prisma.coach.update({ where: { userId: onLeave.id }, data: { status: 'ON_LEAVE' } })

    const sport = await createSport()
    await createSport(false)
    const room = await createRoom()
    await prisma.room.create({ data: { code: 'MAINT-1', name: 'Phòng bảo trì', capacity: 10, status: 'MAINTENANCE' } })

    // Lớp hội viên đang học: một buổi sau 1 giờ nữa (đang trong tuần)
    const registered = await createGroupClass({ sportId: sport.id, coachId: coach.id })
    registeredClassId = registered.id
    await createRegistration({ memberId: member.id, classId: registered.id })
    upcomingSessionId = (await prisma.classSession.create({ data: { classId: registered.id, roomId: room.id, startsAt: at(HOUR), endsAt: at(2 * HOUR) } })).id
    await prisma.classSession.create({ data: { classId: registered.id, roomId: room.id, startsAt: at(10 * DAY), endsAt: at(10 * DAY + HOUR) } })

    // Lớp đang mở đăng ký: xuất hiện ở trang chủ và được gợi ý cho hội viên
    const open = await createGroupClass({ sportId: sport.id, coachId: coach.id, status: 'OPEN' })
    openClassId = open.id
    await prisma.groupClass.update({ where: { id: open.id }, data: { registrationOpenAt: at(-DAY), registrationCloseAt: at(5 * DAY), startDate: at(7 * DAY) } })
    await createGroupClass({ sportId: sport.id, coachId: coach.id, status: 'DRAFT' })

    // Khóa 1-1: một khóa có HLV đang dạy, một khóa chỉ có HLV đã ngừng dạy
    publicCourseId = (await createPrivateCourse({ sportId: sport.id })).id
    await prisma.coachPrivateCourse.create({ data: { coachId: coach.id, privateCourseId: publicCourseId } })
    hiddenCourseId = (await createPrivateCourse({ sportId: sport.id })).id
    await prisma.coachPrivateCourse.create({ data: { coachId: coach.id, privateCourseId: hiddenCourseId, isActive: false } })

    // Cơ sở vật chất: thứ tự theo sortOrder, mục ẩn không hiện
    await prisma.landingFacility.createMany({ data: [
      { name: 'Sân tennis', sortOrder: 20 },
      { name: 'Hồ bơi', sortOrder: 10 },
      { name: 'Phòng cũ', sortOrder: 5, isActive: false },
    ] })

    // Hoạt động gần đây: thông báo 2 giờ trước, thanh toán 1 giờ trước; thêm một thanh toán tháng trước
    await prisma.notification.create({ data: { userId: member.id, title: 'Đăng ký lớp thành công', content: 'Hẹn gặp bạn ở buổi đầu', type: 'BOOKING', createdAt: at(-2 * HOUR) } })
    const method = await prisma.paymentMethod.create({ data: { code: 'WALLET', name: 'Ví', isOnline: false } })
    const order = await prisma.serviceOrder.create({ data: { memberId: member.id, orderNumber: 'ORD-HOME-1', originalAmount: 1_000_000, finalAmount: 1_000_000, status: 'PAID', paidAt: at(-HOUR) } })
    await prisma.payment.create({ data: { orderId: order.id, paymentMethodId: method.id, reference: 'PAY-HOME-1', amount: 1_000_000, channel: 'WALLET', status: 'SUCCESS', paidAt: at(-HOUR) } })
    const oldOrder = await prisma.serviceOrder.create({ data: { memberId: member.id, orderNumber: 'ORD-HOME-0', originalAmount: 250_000, finalAmount: 250_000, status: 'PAID', paidAt: new Date('2026-11-15T05:00:00Z') } })
    await prisma.payment.create({ data: { orderId: oldOrder.id, paymentMethodId: method.id, reference: 'PAY-HOME-0', amount: 250_000, channel: 'WALLET', status: 'SUCCESS', paidAt: new Date('2026-11-15T05:00:00Z') } })
    await prisma.serviceOrder.create({ data: { memberId: member.id, orderNumber: 'ORD-PENDING', originalAmount: 1, finalAmount: 1, status: 'PENDING_PAYMENT' } })
  })

  afterAll(async () => {
    vi.useRealTimers()
    await prisma.$disconnect()
  })

  describe('trang chủ công khai', () => {
    it('trả số liệu thật, cơ sở vật chất đang hiện và lớp đang mở đăng ký', async () => {
      invalidatePublicLanding()
      const landing = await getPublicLanding()
      expect(landing.stats).toEqual({ activeMembers: 1, sessionsThisWeek: 1, activeCoaches: 1, activeSports: 1 })
      expect(landing.facilities.map((f) => f.name)).toEqual(['Hồ bơi', 'Sân tennis'])
      expect(landing.featured.groupClasses.map((c) => c.id)).toEqual([openClassId])
      expect(landing.featured.privateCourses.map((c) => c.id).sort()).toEqual([publicCourseId, hiddenCourseId].sort())
      expect(landing.coaches.map((c) => c.userId)).toEqual([coach.id])
    })

    it('dùng lại kết quả trong bộ nhớ đệm cho tới khi bị làm mới', async () => {
      expect(getPublicLanding()).toBe(getPublicLanding())
      await prisma.landingFacility.create({ data: { name: 'Studio Yoga', sortOrder: 30 } })
      expect((await getPublicLanding()).facilities).toHaveLength(2)
      invalidatePublicLanding()
      expect((await getPublicLanding()).facilities.map((f) => f.name)).toEqual(['Hồ bơi', 'Sân tennis', 'Studio Yoga'])
    })

    it('hết hạn thì trả bản cũ ngay và tải lại ngầm', async () => {
      await prisma.landingFacility.create({ data: { name: 'Phòng boxing', sortOrder: 40 } })
      vi.setSystemTime(at(61_000))
      expect((await getPublicLanding()).facilities).toHaveLength(3)
      await vi.waitFor(async () => expect((await getPublicLanding()).facilities).toHaveLength(4))
      vi.setSystemTime(NOW)
    })

    it('khóa 1-1 công khai chỉ gồm khóa có HLV đang dạy', async () => {
      const courses = await listPublicPrivateCourses()
      expect(courses.map((c) => c.id)).toEqual([publicCourseId])
      expect(courses[0]!.coaches.map((c) => c.coachId)).toEqual([coach.id])
    })
  })

  describe('trang chủ hội viên', () => {
    it('gồm buổi sắp tới trong tuần, gợi ý lớp chưa đăng ký và hoạt động mới nhất', async () => {
      const home = await getMemberHome(member.id)
      expect(home.profile.id).toBe(member.id)
      expect(home.nextSession).toMatchObject({ sessionId: upcomingSessionId, classId: registeredClassId })
      expect(home.weekSchedule).toHaveLength(1) // buổi sau 10 ngày nằm ngoài tuần
      expect(home.recommendations.map((c) => c.id)).toEqual([openClassId])
      expect(home.privateRecommendations.map((c) => c.id)).toEqual([publicCourseId])
      expect(home.activities.map((a) => [a.type, a.title])).toEqual([
        ['PAYMENT', 'Thanh toán thành công'],
        ['NOTIFICATION', 'Đăng ký lớp thành công'],
        ['PAYMENT', 'Thanh toán thành công'],
      ])
      expect(home.activities[0]!.description).toBe('Đơn hàng ORD-HOME-1')
    })

    it('báo 404 với tài khoản không phải hội viên', async () => {
      await expect(getMemberHome(coach.id)).rejects.toMatchObject({ status: 404, code: 'MEMBER_NOT_FOUND' })
    })
  })

  describe('dashboard quản lý', () => {
    it('đếm chỉ số vận hành, doanh thu theo tháng và buổi học sắp tới', async () => {
      const dashboard = await getManagerDashboard()
      expect(dashboard).toMatchObject({
        activeMembers: 1, newMembersThisMonth: 2, classesToday: 1, roomsInUse: 0, totalRooms: 2, roomsInMaintenance: 1,
        pendingRefunds: 0, openSupportRequests: 0, pendingOrders: 1,
      })
      expect(Number(dashboard.monthlyRevenue)).toBe(1_000_000)
      expect(Number(dashboard.previousMonthRevenue)).toBe(250_000)
      expect(dashboard.classStatus).toEqual({ IN_PROGRESS: 1, OPEN: 1, DRAFT: 1 })
      expect(dashboard.trend).toHaveLength(6)
      expect(dashboard.trend.at(-1)).toEqual({ month: 'Thg 12', revenue: 1_000_000, registrations: 1 })
      expect(dashboard.trend.at(-2)).toMatchObject({ month: 'Thg 11', revenue: 250_000 })
      expect(dashboard.upcomingSessions.map((s) => s.id)[0]).toBe(upcomingSessionId)
    })

    it('dùng bộ nhớ đệm 30 giây rồi tải lại ngầm', async () => {
      expect(getManagerDashboard()).toBe(getManagerDashboard())
      await prisma.serviceOrder.create({ data: { memberId: member.id, orderNumber: 'ORD-PENDING-2', originalAmount: 1, finalAmount: 1, status: 'PENDING_PAYMENT' } })
      vi.setSystemTime(at(31_000))
      expect((await getManagerDashboard()).pendingOrders).toBe(1)
      await vi.waitFor(async () => expect((await getManagerDashboard()).pendingOrders).toBe(2))
      vi.setSystemTime(NOW)
    })
  })
})
