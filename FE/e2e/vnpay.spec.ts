import { expect, test, type Page } from '@playwright/test'
import { login, SEED } from './helpers'

// Đi qua cổng VNPay sandbox thật (cần internet và VNPAY_TMN_CODE / VNPAY_HASH_SECRET trong BE/.env).
// Thẻ dưới đây là thẻ thử nghiệm VNPay công bố cho sandbox, không phải thẻ thật.
const CARD = { number: '9704198526191432198', holder: 'NGUYEN VAN A', date: '07/15', otp: '123456' }

/** Trên trang VNPay: chọn ngân hàng NCB, tới màn hình nhập thẻ */
async function openCardForm(page: Page) {
  await page.waitForURL(/sandbox\.vnpayment\.vn/)
  await page.getByText('Thẻ nội địa và tài khoản ngân hàng').click()
  await page.locator('#NCB').click()
  await expect(page.locator('#card_number_mask')).toBeVisible()
}
async function payByCard(page: Page) {
  await openCardForm(page)
  await page.locator('#card_number_mask').fill(CARD.number)
  await page.locator('#cardHolder').fill(CARD.holder)
  await page.locator('#cardDate').fill(CARD.date)
  await page.locator('#btnContinue').click()
  await page.locator('#btnAgree').click()
  await page.locator('#otpvalue').fill(CARD.otp)
  await page.locator('#btnConfirm').click()
  await page.waitForURL(/\/member\/payments\/result/)
}
async function topUp(page: Page) {
  await page.goto('/member/wallet')
  await page.getByRole('button', { name: 'Nạp tiền', exact: true }).click()
  await page.getByRole('dialog', { name: 'Nạp tiền vào ví' }).getByRole('button').last().click()
}

test.describe('VNPay sandbox', () => {
  test.skip(!process.env.VNPAY_TMN_CODE || !process.env.VNPAY_HASH_SECRET, 'Chưa cấu hình VNPay sandbox trong BE/.env')
  test.describe.configure({ timeout: 120_000 })
  test.use({ navigationTimeout: 45_000, actionTimeout: 30_000 })

  test('nạp ví thành công: số dư được cộng đúng một lần', async ({ page }) => {
    await login(page, 'MEMBER')
    await topUp(page)
    await payByCard(page)
    await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible()
    await page.reload() // mở lại trang kết quả không cộng tiền lần nữa
    await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible()
    await page.goto('/member')
    await expect(page.locator('.stat').filter({ hasText: 'Số dư ví' })).toContainText(/(?<!\d)200\.000/)
  })

  test('trả tiền lớp nhóm: đăng ký được xác nhận', async ({ page }) => {
    await login(page, 'TRAINEE')
    await page.goto('/member/browse')
    await page.getByText(SEED.className).first().click()
    await page.getByRole('button', { name: 'Đăng ký & thanh toán' }).click()
    await page.getByRole('button', { name: 'Tạo đơn & thanh toán' }).click()
    const pay = page.getByRole('dialog', { name: 'Thanh toán đơn hàng' })
    await pay.getByRole('radio', { name: /VNPay/ }).click()
    await pay.getByRole('button', { name: 'Thanh toán', exact: true }).click()
    await payByCard(page)
    await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible()
    await expect(page.getByText(SEED.className)).toBeVisible()
    await page.goto('/member/classes')
    await expect(page.locator('.reg-card').filter({ hasText: SEED.className })).toContainText('Đã xác nhận')
  })

  test('hủy trên cổng VNPay: báo chưa hoàn tất, ví không đổi', async ({ page }) => {
    await login(page, 'TRAINEE')
    await topUp(page)
    await openCardForm(page)
    await page.getByText('Hủy thanh toán', { exact: true }).first().click()
    const confirm = page.getByText(/^(Xác nhận hủy|Đồng ý|Xác nhận)$/).first()
    await Promise.race([confirm.click().catch(() => {}), page.waitForURL(/\/member\/payments\/result/)])
    await page.waitForURL(/\/member\/payments\/result/)
    await expect(page.getByRole('heading', { name: 'Thanh toán chưa hoàn tất' })).toBeVisible()
    await expect(page.getByText('Mã phản hồi VNPay: 24')).toBeVisible()
    await page.goto('/member')
    await expect(page.locator('.stat').filter({ hasText: 'Số dư ví' })).toContainText(/(?<!\d)0\s*₫/)
  })
})
