import { expect, test } from '@playwright/test'
import { login, SEED } from './helpers'

test('hội viên đặt lớp nhóm: chọn lớp → xác nhận → mở dialog thanh toán → thấy trong Lớp của tôi', async ({ page }) => {
  await login(page, 'MEMBER')
  await page.goto('/member/browse')
  await page.getByText(SEED.className).first().click()
  await expect(page).toHaveURL(/\/member\/browse\/\d+/)

  await page.getByRole('button', { name: 'Đăng ký & thanh toán' }).click()
  const confirm = page.getByRole('dialog', { name: 'Xác nhận đăng ký lớp' })
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: 'Tạo đơn & thanh toán' }).click()

  const checkout = page.getByRole('dialog', { name: 'Thanh toán đơn hàng' })
  await expect(checkout).toBeVisible()
  await expect(checkout).toContainText(/Mã đơn/)

  await page.goto('/member/classes')
  await expect(page.getByText(SEED.className).first()).toBeVisible()
})
