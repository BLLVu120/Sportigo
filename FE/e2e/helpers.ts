import { expect, type Page } from '@playwright/test'

// Trùng với BE/tests/support/seed-fe-e2e.ts
export const PASSWORD = 'E2ePass@123'
export const ACCOUNTS = {
  MEMBER: { email: 'member.e2e@test.local', home: '/member', name: 'Hội viên E2E' },
  COACH: { email: 'coach.e2e@test.local', home: '/coach', name: 'HLV E2E' },
  RECEPTIONIST: { email: 'reception.e2e@test.local', home: '/staff', name: 'Lễ tân E2E' },
  CENTER_MANAGER: { email: 'manager.e2e@test.local', home: '/manager', name: 'Quản lý E2E' },
} as const
export const SEED = { className: 'Lớp bơi E2E', sportName: 'Bơi lội E2E' }

export async function login(page: Page, role: keyof typeof ACCOUNTS) {
  const account = ACCOUNTS[role]
  await page.goto('/login')
  await page.getByLabel(/Email hoặc số điện thoại/).fill(account.email)
  await page.getByLabel('Mật khẩu', { exact: false }).first().fill(PASSWORD)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`${account.home}(/|$|\\?)`))
}
