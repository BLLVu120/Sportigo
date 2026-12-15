/// <reference types="node" />
import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// E2E chạy trên database TEST riêng (TEST_DATABASE_URL trong BE/.env), không đụng database chính.
// BE chạy cổng 3100, FE cổng 5174 để không trùng với `npm run dev` đang mở.
// note: tính đường dẫn theo vị trí file config (extension VS Code chạy với thư mục làm việc khác)
const beEnvFile = fileURLToPath(new URL('../BE/.env', import.meta.url))
if (existsSync(beEnvFile)) process.loadEnvFile(beEnvFile)
const testDatabaseUrl = process.env.TEST_DATABASE_URL
if (!testDatabaseUrl) throw new Error('Thiếu TEST_DATABASE_URL trong BE/.env để chạy E2E')

const API_PORT = 3100
const WEB_PORT = 5174

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: 'chrome',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
  webServer: [
    {
      command: 'npx tsx src/server.ts',
      cwd: fileURLToPath(new URL('../BE', import.meta.url)),
      port: API_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        PORT: String(API_PORT),
        NODE_ENV: 'test',
        DATABASE_URL: testDatabaseUrl,
        DIRECT_URL: testDatabaseUrl,
        CORS_ORIGIN: `http://localhost:${WEB_PORT},http://127.0.0.1:${WEB_PORT}`,
        APP_URL: `http://localhost:${WEB_PORT}`,
        // VNPay sandbox (khóa lấy từ BE/.env) trả trình duyệt về đúng BE của E2E
        VNPAY_RETURN_URL: `http://localhost:${API_PORT}/api/payments/vnpay/return`,
        // Không gửi email thật trong E2E: trỏ webhook về địa chỉ cục bộ không tồn tại
        GMAIL_WEBHOOK_URL: 'http://127.0.0.1:9/e2e-no-email',
        GMAIL_WEBHOOK_SECRET: 'e2e-placeholder-secret-not-used-anywhere-000',
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      port: WEB_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { VITE_API_URL: `http://localhost:${API_PORT}/api` },
    },
  ],
})
