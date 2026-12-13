import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  retries: 0,
  timeout: 20000,
  use: {
    baseURL: 'http://127.0.0.1:4173/topium-manipulator-studio/',
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.CHROMIUM_PATH, args: ['--disable-gpu'] },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/topium-manipulator-studio/',
    reuseExistingServer: false,
  },
})
