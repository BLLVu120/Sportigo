import { expect, test } from '@playwright/test'
import { login, SEED } from './helpers'

test.describe('Quản lý trung tâm', () => {
  test('thêm môn thể thao mới và thấy trong danh sách', async ({ page }) => {
    await login(page, 'CENTER_MANAGER')
    await page.goto('/manager/sports')
    await expect(page.getByText(SEED.sportName).first()).toBeVisible()

    await page.getByRole('button', { name: 'Thêm môn' }).click()
    const dialog = page.getByRole('dialog', { name: 'Thêm môn' })
    await dialog.getByLabel(/Tên môn/).fill('Cầu lông E2E')
    await dialog.getByRole('button', { name: 'Lưu' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Cầu lông E2E').first()).toBeVisible()
  })

  test('các trang quản lý chính mở được không lỗi', async ({ page }) => {
    await login(page, 'CENTER_MANAGER')
    for (const path of ['/manager/classes', '/manager/rooms', '/manager/members', '/manager/payments', '/manager/reports']) {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible()
      await expect(page.getByText('Không tải được dữ liệu')).toHaveCount(0)
      await expect(page.getByText('Trang này gặp sự cố hiển thị')).toHaveCount(0)
    }
  })
})
