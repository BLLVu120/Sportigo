import { expect, test } from '@playwright/test'
import { ACCOUNTS, login, PASSWORD } from './helpers'

test.describe('Đăng nhập & phân quyền', () => {
  test('sai mật khẩu thì báo lỗi và ở lại trang đăng nhập', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/Email hoặc số điện thoại/).fill(ACCOUNTS.MEMBER.email)
    await page.getByLabel('Mật khẩu', { exact: false }).first().fill('SaiMatKhau@1')
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page.getByRole('alert').first()).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
  })

  test('chưa đăng nhập vào trang hội viên thì bị chuyển về đăng nhập', async ({ page }) => {
    await page.goto('/member')
    await expect(page).toHaveURL(/\/login/)
  })

  for (const role of Object.keys(ACCOUNTS) as (keyof typeof ACCOUNTS)[]) {
    test(`${role} đăng nhập vào đúng trang chủ, không lỗi tải dữ liệu`, async ({ page }) => {
      await login(page, role)
      await expect(page.getByText(ACCOUNTS[role].name).first()).toBeVisible()
      await expect(page.getByText('Không tải được dữ liệu')).toHaveCount(0)
      await expect(page.getByText('Trang này gặp sự cố hiển thị')).toHaveCount(0)
    })
  }

  test('hội viên mở trang quản lý thì bị đưa về trang của mình', async ({ page }) => {
    await login(page, 'MEMBER')
    await page.goto('/manager/sports')
    await expect(page).toHaveURL(/\/member/)
  })

  test('tải lại trang vẫn giữ phiên, đăng xuất thì mất phiên', async ({ page }) => {
    await login(page, 'COACH')
    await page.reload()
    await expect(page).toHaveURL(/\/coach/)
    await expect(page.getByText(ACCOUNTS.COACH.name).first()).toBeVisible()

    await page.locator('.user-chip').click()
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click()
    await expect(page).toHaveURL(/\/login/)
    await page.goto('/coach')
    await expect(page).toHaveURL(/\/login/)
  })

  test('đăng nhập bằng số điện thoại', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/Email hoặc số điện thoại/).fill('0900000004')
    await page.getByLabel('Mật khẩu', { exact: false }).first().fill(PASSWORD)
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
    await expect(page).toHaveURL(/\/member/)
  })
})
