import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const BE_DIR = fileURLToPath(new URL('../../BE', import.meta.url))

// Áp migration + nạp dữ liệu E2E vào database test trước khi chạy
export default function globalSetup() {
  const url = process.env.TEST_DATABASE_URL!
  const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url, PRODUCTION_DATABASE_URL: process.env.DATABASE_URL }
  execSync('npx prisma migrate deploy', { cwd: BE_DIR, env, stdio: 'pipe' })
  execSync('npx tsx tests/support/seed-fe-e2e.ts', { cwd: BE_DIR, env, stdio: 'inherit' })
}
