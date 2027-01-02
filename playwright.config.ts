import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const baseURL = new URL(process.env.VITE_BASE_PATH || '/', 'http://127.0.0.1:4189').href
export default defineConfig({
  testDir: 'tests',
  testMatch: 'browser.spec.ts',
  workers: 1,
  // Lets --shard split the single spec file by test. One worker still runs them one at a time.
  fullyParallel: true,
  reporter: 'list',
  // Three VR sessions or six clicks at 1920 × 1080 take almost two minutes on a slow CI machine.
  timeout: 180000,
  expect: { timeout: 35000 },
  use: {
    baseURL,
    viewport: { width: 800, height: 540 },
    launchOptions: {
      executablePath:
        process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
    },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4189 --strictPort --bypass-lock',
    url: baseURL,
  },
})
