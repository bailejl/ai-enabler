import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'
import { e2ePorts } from './scripts/e2e-ports.js'
import { PAGES_BASE } from './scripts/pages-base.js'
import { e2eWorkers } from './scripts/worker-cap.js'

// Ports derive from this checkout's path, so parallel git worktrees never share a server.
const { devPort, previewPort, reuseDevServer } = e2ePorts({
  env: process.env,
  root: fileURLToPath(new URL('.', import.meta.url)),
})
const devURL = `http://localhost:${devPort}`
// The production build is previewed on its own port, under the GitHub Pages base path.
const previewURL = `http://localhost:${previewPort}`
const PAGES_SPEC = 'pages.spec.js'

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: 0,
  // Capped (scripts/worker-cap.js): each e2e run also starts a dev server and a preview build. AIE_E2E_WORKERS overrides
  workers: e2eWorkers(process.env),
  use: {
    headless: true,
    reducedMotion: 'reduce',
    baseURL: devURL,
  },
  webServer: [
    {
      command: 'npm run dev',
      url: devURL,
      env: { PORT: String(devPort) },
      reuseExistingServer: reuseDevServer,
    },
    {
      command: 'npm run build && npm run preview',
      url: `${previewURL}${PAGES_BASE}`,
      env: { PORT: String(previewPort) },
      // Never reuse: a running preview may serve a stale build.
      reuseExistingServer: false,
      // The command runs a full production build before serving.
      timeout: 120000,
    },
  ],
  projects: [
    {
      name: 'chromium',
      testIgnore: PAGES_SPEC,
      use: { browserName: 'chromium' },
    },
    {
      name: 'pages',
      testMatch: PAGES_SPEC,
      use: { browserName: 'chromium', baseURL: previewURL },
    },
  ],
})
