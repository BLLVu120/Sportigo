import { expect, test } from '@playwright/test'
import { SEED } from './helpers'

test.describe('Trang công khai', () => {
  test('landing tải được và có lối vào đăng nhập', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('link', { name: /Đăng nhập/ }).first()).toBeVisible()
    await expect(page.locator('body')).not.toContainText('Đã xảy ra lỗi')
  })

  test('danh sách lớp hiện lớp đang mở và vào được trang chi tiết', async ({ page }) => {
    await page.goto('/classes')
    const card = page.getByText(SEED.className).first()
    await expect(card).toBeVisible()
    await card.click()
    await expect(page).toHaveURL(/\/classes\/\d+/)
    await expect(page.getByRole('heading', { name: SEED.className })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Đăng ký & thanh toán' })).toBeVisible()
  })

  test('khách bấm đăng ký thì được đưa tới trang đăng nhập', async ({ page }) => {
    await page.goto('/classes')
    await page.getByText(SEED.className).first().click()
    await page.getByRole('button', { name: 'Đăng ký & thanh toán' }).click()
    await expect(page).toHaveURL(/\/login/)
  })

  test('đường dẫn không tồn tại hiện trang 404', async ({ page }) => {
    await page.goto('/khong-ton-tai-e2e')
    await expect(page.getByText(/404|Không tìm thấy/).first()).toBeVisible()
  })
})
