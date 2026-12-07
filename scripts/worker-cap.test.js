import { afterEach, describe, expect, test, vi } from 'vitest'
import { e2eWorkers, testWorkers, workerCap } from './worker-cap.js'

describe('workerCap', () => {
  test.each([
    ['1', 1],
    ['2', 2],
    ['16', 16],
  ])('uses the override %s', (value, expected) => {
    expect(workerCap(value, 4)).toBe(expected)
  })

  test.each([
    ['0'],
    ['-3'],
    ['abc'],
    ['2.5'],
    [''],
    [' 2 '],
    ['0x4'],
    ['1e1'],
    ['+3'],
    [undefined],
  ])('falls back for %j', (value) => {
    expect(workerCap(value, 4)).toBe(4)
  })
})

describe('testWorkers and e2eWorkers', () => {
  test('default to 4 and 2', () => {
    expect(testWorkers({})).toBe(4)
    expect(e2eWorkers({})).toBe(2)
  })

  test('read their own env var', () => {
    const env = { AIE_TEST_WORKERS: '2', AIE_E2E_WORKERS: '1' }
    expect(testWorkers(env)).toBe(2)
    expect(e2eWorkers(env)).toBe(1)
  })

  test.each([['0'], ['abc'], ['2.5'], ['']])('fall back to their defaults for %j', (value) => {
    const env = { AIE_TEST_WORKERS: value, AIE_E2E_WORKERS: value }
    expect(testWorkers(env)).toBe(4)
    expect(e2eWorkers(env)).toBe(2)
  })
})

describe('config wiring', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  const loadConfigs = async () => {
    vi.resetModules()
    const vitestConfig = (await import('../vitest.config.js')).default
    const playwrightConfig = (await import('../playwright.config.js')).default
    return { maxWorkers: vitestConfig.test.maxWorkers, workers: playwrightConfig.workers }
  }

  test('uses the default caps', async () => {
    vi.stubEnv('AIE_TEST_WORKERS', '')
    vi.stubEnv('AIE_E2E_WORKERS', '')
    expect(await loadConfigs()).toEqual({ maxWorkers: 4, workers: 2 })
  })

  test('applies the env overrides', async () => {
    vi.stubEnv('AIE_TEST_WORKERS', '3')
    vi.stubEnv('AIE_E2E_WORKERS', '1')
    expect(await loadConfigs()).toEqual({ maxWorkers: 3, workers: 1 })
  })
})
