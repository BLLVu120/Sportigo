import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      include: ['tests/**/*.{test,spec}.{ts,tsx}'],
      setupFiles: ['tests/setup.ts'],
      // Test chạy theo múi giờ trung tâm
      env: { TZ: 'Asia/Ho_Chi_Minh' },
    },
  }),
)
