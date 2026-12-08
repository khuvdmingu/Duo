import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// 알고리즘 시험 (12/9): DB 를 안 건드리는 순수 함수만. 실행: pnpm test
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
})
