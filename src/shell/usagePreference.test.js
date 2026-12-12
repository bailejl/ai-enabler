import { describe, expect, test, vi } from 'vitest'
import { COUNTING_STATE, FORCE_SITE_GLOBAL, OPT_OUT_KEY } from './usage.js'
import { browserStorage, createUsagePreference } from './usagePreference.js'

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

const readWith = (preference, overrides = {}) =>
  preference.readCountingPreference({
    location: PRODUCTION,
    navigator: QUIET_BROWSER,
    storage: memoryStorage(),
    ...overrides,
  })

// The counting state and whether the choice is saved, without the choice itself.
const stateAndSaved = (preference, overrides = {}) => {
  const { state, saved } = readWith(preference, overrides)
  return { state, saved }
}

// A window stand-in that delivers `storage` events, as another tab's write does.
const eventWindow = () => {
  const listeners = new Set()
  return {
    addEventListener: (type, listener) => {
      if (type === 'storage') listeners.add(listener)
    },
    removeEventListener: (type, listener) => {
      if (type === 'storage') listeners.delete(listener)
    },
    otherTabChanged: (key) => listeners.forEach((listener) => listener({ key })),
  }
}

// A preference that follows another tab's changes, as the page's own instance does.
const followingPreference = () => {
  const globals = eventWindow()
  const preference = createUsagePreference({ globals })
  preference.followOtherTabs()
  return { globals, preference }
}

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
    expect(stateAndSaved(reader, { storage })).toEqual({
      state: COUNTING_STATE.OPTED_OUT,
      saved: true,
    })

    expect(writer.writeOptOut(storage, false)).toEqual({ saved: true })
    expect(reader.readOptOut(storage)).toBe(false)
    expect(stateAndSaved(reader, { storage })).toEqual({ state: COUNTING_STATE.ON, saved: true })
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
    expect(stateAndSaved(preference, { storage })).toEqual({
      state: COUNTING_STATE.ON,
      saved: false,
    })
  })

  test('no storage at all reads as on, not saved', () => {
    const preference = createUsagePreference()
    expect(stateAndSaved(preference, { storage: null })).toEqual({
      state: COUNTING_STATE.ON,
      saved: false,
    })
  })

  test('a refused write keeps the choice for the page load and answers not saved', () => {
    const preference = createUsagePreference()
    const storage = memoryStorage({ failWrites: true })
    expect(preference.writeOptOut(storage, true)).toEqual({ saved: false })
    expect(preference.readOptOut(storage)).toBe(true)
    expect(stateAndSaved(preference, { storage })).toEqual({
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
    expect(stateAndSaved(preference, { storage })).toEqual({
      state: COUNTING_STATE.ON,
      saved: false,
    })
  })

  test('a later successful write replaces the held choice', () => {
    const preference = createUsagePreference()
    expect(preference.writeOptOut(memoryStorage({ failWrites: true }), true)).toEqual({
      saved: false,
    })
    const working = memoryStorage()
    expect(preference.writeOptOut(working, false)).toEqual({ saved: true })
    expect(stateAndSaved(preference, { storage: working })).toEqual({
      state: COUNTING_STATE.ON,
      saved: true,
    })
  })

  test('a held choice gives way when another tab saves the opt-out key', () => {
    const { globals, preference } = followingPreference()
    const storage = memoryStorage({ failWrites: true })
    preference.writeOptOut(storage, false)
    // The other tab's write succeeded; this tab now reads storage again.
    storage.getItem = () => '1'
    globals.otherTabChanged(OPT_OUT_KEY)
    expect(preference.readOptOut(storage)).toBe(true)
    expect(stateAndSaved(preference, { storage })).toEqual({
      state: COUNTING_STATE.OPTED_OUT,
      saved: true,
    })
  })

  test('a held opt-out gives way when another tab saves counting back on', () => {
    const { globals, preference } = followingPreference()
    const storage = memoryStorage({ failWrites: true })
    preference.writeOptOut(storage, true)
    // The latest saved choice wins: the other tab removed the opt-out key.
    globals.otherTabChanged(OPT_OUT_KEY)
    expect(preference.readOptOut(storage)).toBe(false)
  })

  test.each([
    ['clears all storage', null],
    ['changes some other key', 'aie.something.else'],
  ])('a held opt-out stands when another tab %s', (_name, key) => {
    const { globals, preference } = followingPreference()
    const storage = memoryStorage({ failWrites: true })
    preference.writeOptOut(storage, true)
    globals.otherTabChanged(key)
    expect(preference.readOptOut(storage)).toBe(true)
  })

  test('a held choice belongs to one instance, so a new page load starts clean', () => {
    createUsagePreference().writeOptOut(memoryStorage({ failWrites: true }), true)
    expect(createUsagePreference().readOptOut(memoryStorage())).toBe(false)
  })
})

describe('subscribe', () => {
  test.each([
    ['saves the opt-out key', OPT_OUT_KEY],
    ['clears all storage', null],
  ])('calls the listener when another tab %s', (_name, key) => {
    const globals = eventWindow()
    const listener = vi.fn()
    createUsagePreference({ globals }).subscribe(listener)
    globals.otherTabChanged(key)
    expect(listener).toHaveBeenCalledOnce()
  })

  test('ignores another tab changing some other key', () => {
    const globals = eventWindow()
    const listener = vi.fn()
    createUsagePreference({ globals }).subscribe(listener)
    globals.otherTabChanged('aie.something.else')
    expect(listener).not.toHaveBeenCalled()
  })

  test('the listener reads the new choice, not the held one', () => {
    const globals = eventWindow()
    const preference = createUsagePreference({ globals })
    const storage = memoryStorage({ failWrites: true })
    preference.writeOptOut(storage, false)
    storage.getItem = () => '1'
    const seen = []
    preference.subscribe(() => seen.push(preference.readOptOut(storage)))
    globals.otherTabChanged(OPT_OUT_KEY)
    expect(seen).toEqual([true])
  })

  test('stops calling the listener once unsubscribed', () => {
    const globals = eventWindow()
    const listener = vi.fn()
    const unsubscribe = createUsagePreference({ globals }).subscribe(listener)
    unsubscribe()
    globals.otherTabChanged(OPT_OUT_KEY)
    expect(listener).not.toHaveBeenCalled()
  })

  test('followOtherTabs adds one storage listener', () => {
    const globals = { addEventListener: vi.fn() }
    createUsagePreference({ globals }).followOtherTabs()
    expect(globals.addEventListener).toHaveBeenCalledExactlyOnceWith(
      'storage',
      expect.any(Function),
    )
  })

  test('creating a preference adds no listener until something subscribes', () => {
    const globals = { addEventListener: vi.fn() }
    createUsagePreference({ globals })
    expect(globals.addEventListener).not.toHaveBeenCalled()
  })
})

describe('readCountingPreference', () => {
  test('the production site with a quiet browser is on', () => {
    expect(stateAndSaved(createUsagePreference())).toEqual({
      state: COUNTING_STATE.ON,
      saved: true,
    })
  })

  test('answers the stored choice too, even where the site is off', () => {
    const storage = memoryStorage()
    const preference = createUsagePreference()
    preference.writeOptOut(storage, true)
    expect(readWith(preference, { storage, location: LOCALHOST })).toEqual({
      state: COUNTING_STATE.SITE_OFF,
      saved: true,
      optedOut: true,
    })
  })

  test.each([
    ['Global Privacy Control', { globalPrivacyControl: true, doNotTrack: null }],
    ['Do Not Track', { globalPrivacyControl: false, doNotTrack: '1' }],
  ])('%s turns counting off', (_name, navigator) => {
    expect(stateAndSaved(createUsagePreference(), { navigator }).state).toBe(
      COUNTING_STATE.BROWSER_OFF,
    )
  })

  test('a browser that reports no privacy setting counts', () => {
    expect(stateAndSaved(createUsagePreference(), { navigator: {} }).state).toBe(COUNTING_STATE.ON)
  })

  test('the browser setting outranks the stored opt-out', () => {
    const storage = memoryStorage()
    const preference = createUsagePreference()
    preference.writeOptOut(storage, true)
    const navigator = { globalPrivacyControl: true }
    expect(stateAndSaved(preference, { storage, navigator }).state).toBe(COUNTING_STATE.BROWSER_OFF)
  })

  test.each([
    ['localhost', LOCALHOST],
    ['a fork', { origin: 'https://bailejl.github.io', pathname: '/ai-enabler-fork/' }],
  ])('%s is off for this site', (_name, location) => {
    expect(stateAndSaved(createUsagePreference(), { location }).state).toBe(COUNTING_STATE.SITE_OFF)
  })
})

describe('the kill switch', () => {
  test('a disabled switch is site-off on the production origin', () => {
    expect(stateAndSaved(createUsagePreference(), { enabled: false })).toEqual({
      state: COUNTING_STATE.SITE_OFF,
      saved: true,
    })
  })

  test('the switch outranks the e2e force flag', () => {
    const preference = createUsagePreference({
      isDev: true,
      globals: { [FORCE_SITE_GLOBAL]: true },
    })
    expect(stateAndSaved(preference, { location: LOCALHOST, enabled: false }).state).toBe(
      COUNTING_STATE.SITE_OFF,
    )
  })
})

describe('the e2e force flag', () => {
  const forced = { [FORCE_SITE_GLOBAL]: true }

  test('turns the site check on in a dev build', () => {
    const preference = createUsagePreference({ isDev: true, globals: forced })
    expect(stateAndSaved(preference, { location: LOCALHOST })).toEqual({
      state: COUNTING_STATE.ON,
      saved: true,
    })
  })

  test('is ignored in a production build', () => {
    const preference = createUsagePreference({ isDev: false, globals: forced })
    expect(stateAndSaved(preference, { location: LOCALHOST }).state).toBe(COUNTING_STATE.SITE_OFF)
  })

  test.each([['true'], [1], [undefined]])('only the boolean true counts: %s', (value) => {
    const preference = createUsagePreference({
      isDev: true,
      globals: { [FORCE_SITE_GLOBAL]: value },
    })
    expect(stateAndSaved(preference, { location: LOCALHOST }).state).toBe(COUNTING_STATE.SITE_OFF)
  })

  test('a forced site still obeys the browser setting and the opt-out', () => {
    const storage = memoryStorage()
    const preference = createUsagePreference({ isDev: true, globals: forced })
    preference.writeOptOut(storage, true)
    expect(stateAndSaved(preference, { location: LOCALHOST, storage }).state).toBe(
      COUNTING_STATE.OPTED_OUT,
    )
    expect(
      stateAndSaved(preference, { location: LOCALHOST, navigator: { globalPrivacyControl: true } })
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
