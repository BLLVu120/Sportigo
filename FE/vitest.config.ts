import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      include: ['tests/**/*.{test,spec}.{ts,tsx}'],
      setupFiles: ['tests/setup.ts'],
      // npm run test:coverage → báo cáo text trên terminal và HTML trong coverage/
      coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], exclude: ['src/**/*.d.ts', 'src/pages/dev/**'], reporter: ['text', 'html'] },
      // Test chạy theo múi giờ trung tâm
      env: { TZ: 'Asia/Ho_Chi_Minh' },
    },
  }),
)
