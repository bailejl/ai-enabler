// Worker caps keep parallel worktrees from saturating the machine. Each can be overridden.
export const TEST_WORKERS = 4
export const E2E_WORKERS = 2

const POSITIVE_INTEGER = /^[1-9]\d*$/

// A positive integer string wins; anything else ("0", "2.5", "abc", "", " 2 ") uses the fallback.
export const workerCap = (value, fallback) =>
  typeof value === 'string' && POSITIVE_INTEGER.test(value) ? Number(value) : fallback

export const testWorkers = (env) => workerCap(env.AIE_TEST_WORKERS, TEST_WORKERS)

export const e2eWorkers = (env) => workerCap(env.AIE_E2E_WORKERS, E2E_WORKERS)
