import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: '/topium-manipulator-studio/',
  plugins: [react()],
  build: { assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.{ts,tsx}'] },
})
