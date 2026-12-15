import { expect, test, type Page } from '@playwright/test'
import { ACCOUNTS, EXTRA, login, SEED } from './helpers'

const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name })
/** Ngày theo giờ Việt Nam, lệch n ngày so với hôm nay */
const vnDay = (n: number) => new Date(Date.now() + (7 + n * 24) * 3_600_000).toISOString().slice(0, 10)
const DAY_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
/** Mở phiên thứ hai (vai trò khác) trong cùng một bài */
const otherUser = async (page: Page, role: Parameters<typeof login>[1]) => {
  const context = await page.context().browser()!.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', baseURL: new URL(page.url()).origin })
  const other = await context.newPage()
  await login(other, role)
  return other
}

test.describe('Khóa 1–1', () => {
  test('hội viên chọn ca và tạo đơn → lễ tân thu tiền mặt → khóa được kích hoạt', async ({ page }) => {
    await login(page, 'MEMBER')
    await page.goto('/member/private-courses')
    await page.getByRole('heading', { name: SEED.privateCourse, exact: true }).click()
    await page.getByRole('button', { name: 'Chọn HLV' }).click()
    await dialog(page, 'Chọn huấn luyện viên').getByRole('radio', { name: new RegExp(ACCOUNTS.COACH.name) }).click()
    const weekday = DAY_NAMES[new Date(vnDay(2)).getUTCDay()]
    await page.getByRole('button', { name: `${weekday} 07:00–08:30` }).click()
    await page.getByRole('button', { name: 'Kiểm tra lịch trống' }).click()
    await expect(page.getByText('4/4')).toBeVisible()
    await expect(page.getByText('07:00 – 08:00').first()).toBeVisible()
    await page.getByRole('button', { name: 'Đăng ký & thanh toán' }).click()
    const pay = dialog(page, 'Thanh toán đơn hàng')
    await expect(pay).toContainText('2.000.000')
    const orderNumber = (await pay.textContent())!.match(/ORD-PC-\d+-\d+/)![0]

    const staff = await otherUser(page, 'RECEPTIONIST')
    await staff.goto('/staff/cashier')
    const order = staff.getByRole('row').filter({ hasText: orderNumber })
    await expect(order).toContainText(ACCOUNTS.MEMBER.name)
    await order.getByRole('button', { name: 'Thu tiền' }).click()
    await staff.getByRole('button', { name: 'Xác nhận đã thu' }).click()
    await expect(order).toHaveCount(0)
    await staff.context().close()

    await page.goto('/member/private-courses?tab=mine')
    const card = page.locator('.enroll-card').filter({ hasText: SEED.privateCourse })
    await expect(card).toContainText('Đang hoạt động')
    await expect(card).toContainText('07:00–08:00')
  })

  test('HLV ghi nhận buổi đã dạy → học viên xác nhận → trừ một buổi', async ({ page }) => {
    await login(page, 'COACH')
    await page.goto('/coach/private')
    await page.locator('.enroll-card').filter({ hasText: SEED.teachingCourse }).click()
    await page.getByRole('button', { name: 'Ghi nhận', exact: true }).click()
    await page.getByRole('button', { name: 'Ghi nhận buổi học' }).click()
    await page.getByRole('tab', { name: 'Lịch sử ghi nhận1' }).click()
    await expect(page.getByText('Chờ hội viên xác nhận').or(page.getByText('Chờ xác nhận')).first()).toBeVisible()

    const member = await otherUser(page, 'TRAINEE')
    await member.goto('/member/private-courses')
    await member.getByRole('link', { name: 'Xem ngay' }).click()
    await expect(member.getByText(/Đã học 0\/4/)).toBeVisible()
    await member.getByRole('button', { name: 'Đã học' }).click()
    await expect(member.getByText(/Đã học 1\/4/)).toBeVisible()
    await member.context().close()
  })
})

test('HLV xin nghỉ → quản lý duyệt → không xếp bù được vào phòng đang có lịch 1–1 → xếp bù giờ khác', async ({ page }) => {
  await login(page, 'COACH')
  await page.goto('/coach/absences')
  await page.getByRole('button', { name: 'Gửi yêu cầu' }).first().click()
  const request = dialog(page, 'Xin nghỉ dạy')
  const option = request.locator('option').filter({ hasText: SEED.teachingClass })
  await request.getByRole('combobox', { name: 'Buổi', exact: false }).last().selectOption(await option.getAttribute('value'))
  await request.getByLabel(/Lý do/).fill('Bị ốm')
  await request.getByRole('button', { name: 'Gửi yêu cầu' }).click()
  await expect(request).toBeHidden()

  const manager = await otherUser(page, 'CENTER_MANAGER')
  await manager.goto('/manager/absences')
  const row = manager.getByRole('row').filter({ hasText: SEED.teachingClass })
  await row.getByRole('button', { name: 'Duyệt' }).click()
  await dialog(manager, 'Duyệt báo nghỉ?').getByRole('button', { name: 'Duyệt' }).click()
  await expect(dialog(manager, 'Duyệt báo nghỉ?')).toBeHidden()
  await manager.getByLabel('Trạng thái').selectOption('')
  await row.getByRole('button', { name: 'Xếp bù' }).click()

  const makeup = dialog(manager, 'Xếp buổi bù')
  await expect(makeup.getByLabel('Bắt đầu')).toHaveValue(`${vnDay(10)}T09:00`)
  await makeup.getByLabel('Phòng').selectOption({ label: SEED.privateRoom })
  await makeup.getByLabel('Bắt đầu').fill(`${vnDay(10)}T13:00`)
  await makeup.getByRole('button', { name: 'Tạo buổi bù' }).click()
  await expect(manager.getByText('Phòng hoặc hội viên có lịch lớp nhóm/khóa 1–1 trùng.')).toBeVisible()
  await makeup.getByLabel('Bắt đầu').fill(`${vnDay(10)}T15:00`)
  await makeup.getByRole('button', { name: 'Tạo buổi bù' }).click()
  await expect(makeup).toBeHidden()
  await expect(row).toContainText('Bù 15:00')
  await manager.context().close()
})

test('quản lý tắt rồi bật lại phụ cấp định kỳ của nhân sự', async ({ page }) => {
  await login(page, 'CENTER_MANAGER')
  const openItems = async () => {
    await page.goto('/manager/staff')
    await page.getByRole('row').filter({ hasText: ACCOUNTS.COACH.email }).getByRole('button', { name: 'Lương' }).click()
    await page.getByRole('button', { name: /^Phụ cấp & khấu trừ/ }).or(page.getByRole('tab', { name: /^Phụ cấp & khấu trừ/ })).click()
  }
  const toggle = (name: string) => page.getByRole('switch', { name: `${name} khoản ${SEED.allowance}` })
  await openItems()
  await toggle('Tắt').click({ force: true })
  await expect(page.getByText('Đã tắt')).toBeVisible()
  await openItems() // tải lại trang: trạng thái đã lưu thật
  await expect(page.getByText('300.000')).toBeVisible()
  await toggle('Bật').click({ force: true })
  await expect(toggle('Tắt')).toBeChecked()
})

test('HLV điểm danh buổi đang diễn ra, tải lại vẫn còn', async ({ page }) => {
  await login(page, 'COACH')
  const openSession = async () => {
    await page.goto('/coach/schedule')
    await page.locator('.tg-col.is-today .tg-event-main').filter({ hasText: SEED.teachingClass }).click()
  }
  await openSession()
  const modal = page.getByRole('dialog')
  await modal.getByRole('radiogroup', { name: `Điểm danh ${EXTRA.TRAINEE.name}` }).getByRole('radio', { name: 'Có mặt' }).click()
  await modal.getByRole('button', { name: 'Lưu điểm danh' }).click()
  await expect(modal).toBeHidden()
  await openSession()
  await expect(modal.getByRole('radio', { name: 'Có mặt' })).toBeChecked()
})

test.describe('Lễ tân', () => {
  test('bán gói hội viên thu tiền mặt rồi check-in cho hội viên', async ({ page }) => {
    await login(page, 'RECEPTIONIST')
    const checkIn = async () => {
      await page.goto('/staff/check-in')
      await page.getByRole('button', { name: 'Check-in', exact: true }).first().click()
      await page.getByRole('dialog').getByLabel(/Mã hội viên/).fill(EXTRA.TRAINEE.code)
      await page.getByRole('dialog').getByLabel(/Mã hội viên/).press('Enter')
    }
    await checkIn()
    await expect(page.getByText('Không thể check-in')).toBeVisible() // chưa có gói

    await page.goto('/staff/members')
    await page.getByRole('row').filter({ hasText: EXTRA.TRAINEE.code }).getByRole('button', { name: 'Bán gói' }).click()
    await page.getByRole('radio', { name: new RegExp(SEED.plan) }).click()
    await page.getByRole('button', { name: /^Tạo đơn/ }).click()
    await page.getByRole('button', { name: /Thu tiền/ }).click()
    await expect(page.getByRole('dialog')).toBeHidden()

    await checkIn()
    await expect(page.getByRole('dialog')).toContainText('Check-in lúc')
    await page.goto('/staff/check-in')
    await expect(page.getByRole('row').filter({ hasText: EXTRA.TRAINEE.name })).toHaveCount(1)
  })

  test('chấm công: vào ca rồi kết thúc ca', async ({ page }) => {
    await login(page, 'RECEPTIONIST')
    await page.goto('/staff/shifts')
    await page.getByRole('button', { name: 'Vào ca' }).first().click()
    await expect(page.getByText(/Đã vào ca lúc/)).toBeVisible()
    await page.getByRole('button', { name: 'Kết thúc ca' }).first().click()
    await expect(page.getByText('Hoàn thành').first()).toBeVisible()
  })
})
