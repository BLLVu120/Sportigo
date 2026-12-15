import { expect, type Page } from '@playwright/test'

// Trùng với BE/tests/support/seed-fe-e2e.ts
export const PASSWORD = 'E2ePass@123'
export const ACCOUNTS = {
  MEMBER: { email: 'member.e2e@test.local', home: '/member', name: 'Hội viên E2E' },
  COACH: { email: 'coach.e2e@test.local', home: '/coach', name: 'HLV E2E' },
  RECEPTIONIST: { email: 'reception.e2e@test.local', home: '/staff', name: 'Lễ tân E2E' },
  CENTER_MANAGER: { email: 'manager.e2e@test.local', home: '/manager', name: 'Quản lý E2E' },
} as const
/** Tài khoản phụ: học viên đã có lớp và khóa 1–1 đang học */
export const EXTRA = {
  TRAINEE: { email: 'trainee.e2e@test.local', home: '/member', name: 'Học viên E2E', code: 'TRN-E2E' },
} as const
export const SEED = { className: 'Lớp bơi E2E', sportName: 'Bơi lội E2E', teachingClass: 'Lớp đang dạy E2E', privateCourse: 'Khóa 1–1 E2E', teachingCourse: 'Khóa kèm đang dạy E2E', privateRoom: 'Phòng kèm E2E', plan: 'Gói 1 tháng E2E', allowance: 'Phụ cấp xăng xe E2E' }

export async function login(page: Page, role: keyof typeof ACCOUNTS | keyof typeof EXTRA) {
  const account = { ...ACCOUNTS, ...EXTRA }[role]
  await page.goto('/login')
  await page.getByLabel(/Email hoặc số điện thoại/).fill(account.email)
  await page.getByLabel('Mật khẩu', { exact: false }).first().fill(PASSWORD)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`${account.home}(/|$|\\?)`))
}
