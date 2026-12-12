import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { COUNTING_STATE } from './usage.js'
import {
  FORCE_SITE_GLOBAL,
  OPT_OUT_KEY,
  browserStorage,
  createUsagePreference,
} from './usagePreference.js'

const PRODUCTION = { origin: 'https://bailejl.github.io', pathname: '/ai-enabler/' }
const LOCALHOST = { origin: 'http://localhost:3000', pathname: '/' }
const QUIET_BROWSER = { globalPrivacyControl: false, doNotTrack: null }

// A storage that remembers each write as [method, key, value], so tests see what was written.
const memoryStorage = ({ failWrites = false, failReads = false } = {}) => {
  const values = new Map()
  const writes = []
  const refuse = () => {
    throw new DOMException('refused', 'SecurityError')
  }
  return {
    writes,
    getItem: (key) => (failReads ? refuse() : (values.get(key) ?? null)),
    setItem: (key, value) => {
      if (failWrites) refuse()
      writes.push(['setItem', key, value])
      values.set(key, String(value))
    },
    removeItem: (key) => {
      if (failWrites) refuse()
      writes.push(['removeItem', key])
      values.delete(key)
    },
  }
}

const statusOf = (preference, overrides = {}) =>
  preference.readUsageStatus({
    location: PRODUCTION,
    navigator: QUIET_BROWSER,
    storage: memoryStorage(),
    ...overrides,
  })

describe('the opt-out', () => {
  test('counting is on until the person opts out', () => {
    const { readOptOut } = createUsagePreference()
    expect(readOptOut(memoryStorage())).toBe(false)
  })

  test('an opt-out survives a fresh read of the same storage and resumes on write', () => {
    const storage = memoryStorage()
    const writer = createUsagePreference()
    expect(writer.writeOptOut(storage, true)).toEqual({ saved: true })

    // Another tab, or the same tab after a reload, holds no memory of the write.
    const reader = createUsagePreference()
    expect(reader.readOptOut(storage)).toBe(true)
    expect(statusOf(reader, { storage })).toEqual({ state: COUNTING_STATE.OPTED_OUT, saved: true })

    expect(writer.writeOptOut(storage, false)).toEqual({ saved: true })
    expect(reader.readOptOut(storage)).toBe(false)
    expect(statusOf(reader, { storage })).toEqual({ state: COUNTING_STATE.ON, saved: true })
  })

  test('only the opt-out key is ever written', () => {
    const storage = memoryStorage()
    const { writeOptOut } = createUsagePreference()
    writeOptOut(storage, true)
    writeOptOut(storage, false)
    expect(storage.writes).toEqual([
      ['setItem', OPT_OUT_KEY, '1'],
      ['removeItem', OPT_OUT_KEY],
    ])
    expect(OPT_OUT_KEY).toBe('aie.usage.optOut')
  })

  test('a storage that throws on read reads as on, not saved', () => {
    const preference = createUsagePreference()
    const storage = memoryStorage({ failReads: true })
    expect(preference.readOptOut(storage)).toBe(false)
    expect(statusOf(preference, { storage })).toEqual({ state: COUNTING_STATE.ON, saved: false })
  })

  test('no storage at all reads as on, not saved', () => {
    const preference = createUsagePreference()
    expect(statusOf(preference, { storage: null })).toEqual({
      state: COUNTING_STATE.ON,
      saved: false,
    })
  })

  test('a refused write keeps the choice for the page load and answers not saved', () => {
    const preference = createUsagePreference()
    const storage = memoryStorage({ failWrites: true })
    expect(preference.writeOptOut(storage, true)).toEqual({ saved: false })
    expect(preference.readOptOut(storage)).toBe(true)
    expect(statusOf(preference, { storage })).toEqual({
      state: COUNTING_STATE.OPTED_OUT,
      saved: false,
    })
  })

  test('a refused turn-back-on also holds for the page load', () => {
    const preference = createUsagePreference()
    const storage = memoryStorage()
    preference.writeOptOut(storage, true)
    storage.setItem = () => {
      throw new DOMException('refused', 'QuotaExceededError')
    }
    storage.removeItem = storage.setItem
    expect(preference.writeOptOut(storage, false)).toEqual({ saved: false })
    expect(statusOf(preference, { storage })).toEqual({ state: COUNTING_STATE.ON, saved: false })
  })

  test('a later successful write replaces the held choice', () => {
    const preference = createUsagePreference()
    expect(preference.writeOptOut(memoryStorage({ failWrites: true }), true)).toEqual({
      saved: false,
    })
    const working = memoryStorage()
    expect(preference.writeOptOut(working, false)).toEqual({ saved: true })
    expect(statusOf(preference, { storage: working })).toEqual({
      state: COUNTING_STATE.ON,
      saved: true,
    })
  })

  test('a held choice belongs to one instance, so a new page load starts clean', () => {
    createUsagePreference().writeOptOut(memoryStorage({ failWrites: true }), true)
    expect(createUsagePreference().readOptOut(memoryStorage())).toBe(false)
  })
})

describe('readUsageStatus', () => {
  test('the production site with a quiet browser is on', () => {
    expect(statusOf(createUsagePreference())).toEqual({ state: COUNTING_STATE.ON, saved: true })
  })

  test.each([
    ['Global Privacy Control', { globalPrivacyControl: true, doNotTrack: null }],
    ['Do Not Track', { globalPrivacyControl: false, doNotTrack: '1' }],
  ])('%s turns counting off', (_name, navigator) => {
    expect(statusOf(createUsagePreference(), { navigator }).state).toBe(COUNTING_STATE.BROWSER_OFF)
  })

  test('a browser that reports no privacy setting counts', () => {
    expect(statusOf(createUsagePreference(), { navigator: {} }).state).toBe(COUNTING_STATE.ON)
  })

  test('the browser setting outranks the stored opt-out', () => {
    const storage = memoryStorage()
    const preference = createUsagePreference()
    preference.writeOptOut(storage, true)
    const navigator = { globalPrivacyControl: true }
    expect(statusOf(preference, { storage, navigator }).state).toBe(COUNTING_STATE.BROWSER_OFF)
  })

  test.each([
    ['localhost', LOCALHOST],
    ['a fork', { origin: 'https://bailejl.github.io', pathname: '/ai-enabler-fork/' }],
  ])('%s is off for this site', (_name, location) => {
    expect(statusOf(createUsagePreference(), { location }).state).toBe(COUNTING_STATE.SITE_OFF)
  })
})

describe('the kill switch', () => {
  test('a disabled switch is site-off on the production origin', () => {
    expect(statusOf(createUsagePreference(), { enabled: false })).toEqual({
      state: COUNTING_STATE.SITE_OFF,
      saved: true,
    })
  })

  test('the switch outranks the e2e force flag', () => {
    const preference = createUsagePreference({
      isDev: true,
      globals: { [FORCE_SITE_GLOBAL]: true },
    })
    expect(statusOf(preference, { location: LOCALHOST, enabled: false }).state).toBe(
      COUNTING_STATE.SITE_OFF,
    )
  })
})

describe('the e2e force flag', () => {
  const forced = { [FORCE_SITE_GLOBAL]: true }

  test('e2e/usage.js writes out the same global name', () => {
    // e2e/usage.js cannot import it: the module reads import.meta.env, which Node lacks.
    const e2eHelper = readFileSync(new URL('../../e2e/usage.js', import.meta.url), 'utf8')
    expect(e2eHelper).toContain(`'${FORCE_SITE_GLOBAL}'`)
  })

  test('turns the site check on in a dev build', () => {
    const preference = createUsagePreference({ isDev: true, globals: forced })
    expect(statusOf(preference, { location: LOCALHOST })).toEqual({
      state: COUNTING_STATE.ON,
      saved: true,
    })
  })

  test('is ignored in a production build', () => {
    const preference = createUsagePreference({ isDev: false, globals: forced })
    expect(statusOf(preference, { location: LOCALHOST }).state).toBe(COUNTING_STATE.SITE_OFF)
  })

  test.each([['true'], [1], [undefined]])('only the boolean true counts: %s', (value) => {
    const preference = createUsagePreference({
      isDev: true,
      globals: { [FORCE_SITE_GLOBAL]: value },
    })
    expect(statusOf(preference, { location: LOCALHOST }).state).toBe(COUNTING_STATE.SITE_OFF)
  })

  test('a forced site still obeys the browser setting and the opt-out', () => {
    const storage = memoryStorage()
    const preference = createUsagePreference({ isDev: true, globals: forced })
    preference.writeOptOut(storage, true)
    expect(statusOf(preference, { location: LOCALHOST, storage }).state).toBe(
      COUNTING_STATE.OPTED_OUT,
    )
    expect(
      statusOf(preference, { location: LOCALHOST, navigator: { globalPrivacyControl: true } })
        .state,
    ).toBe(COUNTING_STATE.BROWSER_OFF)
  })
})

describe('browserStorage', () => {
  test('answers null when reading localStorage throws', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
    try {
      expect(browserStorage()).toBeNull()
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
      else delete globalThis.localStorage
    }
  })
})
