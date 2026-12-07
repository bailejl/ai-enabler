import { positiveIntegerOr } from './positive-integer.js'

// Worker caps keep parallel worktrees from saturating the machine. Each can be overridden.
export const TEST_WORKERS = 4
export const E2E_WORKERS = 2

// A positive integer string wins; anything else uses the fallback.
export const workerCap = positiveIntegerOr

// AIE_TEST_WORKERS caps Vitest (unit tests); AIE_E2E_WORKERS caps Playwright.
export const testWorkers = (env) => workerCap(env.AIE_TEST_WORKERS, TEST_WORKERS)

export const e2eWorkers = (env) => workerCap(env.AIE_E2E_WORKERS, E2E_WORKERS)
