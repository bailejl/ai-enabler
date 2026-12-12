import { positiveIntegerOr } from './positive-integer.js'

// Worker caps keep parallel worktrees from saturating the machine. Each can be overridden.
export const DEFAULT_TEST_WORKERS = 4
export const DEFAULT_E2E_WORKERS = 2
export const TEST_WORKERS_ENV = 'AIE_TEST_WORKERS'
export const E2E_WORKERS_ENV = 'AIE_E2E_WORKERS'

// A positive integer string wins; anything else uses the default.
// AIE_TEST_WORKERS caps Vitest (unit tests); AIE_E2E_WORKERS caps Playwright.
export const testWorkers = (env) => positiveIntegerOr(env[TEST_WORKERS_ENV], DEFAULT_TEST_WORKERS)

export const e2eWorkers = (env) => positiveIntegerOr(env[E2E_WORKERS_ENV], DEFAULT_E2E_WORKERS)
