// The person's usage-counting choice, kept in the browser: whether counting is on, and why not.
// The one stored key is the opt-out. Storage is read on every call, so a choice made in one tab
// stops counts in every tab at once. The Privacy page imports this module, not the sender.

import {
  FORCE_SITE_GLOBAL,
  OPT_OUT_KEY,
  USAGE_ENABLED,
  countingState,
  isOptOutChange,
} from './usage.js'

export { FORCE_SITE_GLOBAL, OPT_OUT_KEY }
const OPTED_OUT_VALUE = '1'

// The page's storage, or null when the browser will not hand it over: reading `localStorage`
// itself throws in some browsers (cookies blocked).
export const browserStorage = () => {
  try {
    return globalThis.localStorage
  } catch {
    return null
  }
}

/**
 * Creates the preference functions. `isDev` gates the e2e force flag: a production build never
 * honors it. `globals` is where the flag is read, and where another tab's `storage` events
 * arrive. The in-memory choice lives inside one instance: it holds the last choice this page load
 * could not save.
 */
export const createUsagePreference = ({
  isDev = import.meta.env.DEV,
  globals = globalThis,
} = {}) => {
  // The last choice storage refused, or null. It stands for the rest of the page load, until a
  // write succeeds, or until another tab changes the stored choice, which then wins.
  let unsavedOptOut = null
  globals.addEventListener?.('storage', (event) => {
    if (isOptOutChange(event)) unsavedOptOut = null
  })

  const readStored = (storage) => {
    if (unsavedOptOut !== null) return { optedOut: unsavedOptOut, saved: false }
    try {
      return { optedOut: storage.getItem(OPT_OUT_KEY) === OPTED_OUT_VALUE, saved: true }
    } catch {
      return { optedOut: false, saved: false }
    }
  }

  /** Whether the person opted out. Absent or unreadable storage reads as not opted out. */
  const readOptOut = (storage) => readStored(storage).optedOut

  /** Stores the choice. Answers `{ saved }`; a refused write keeps the choice in memory. */
  const writeOptOut = (storage, optedOut) => {
    try {
      if (optedOut) storage.setItem(OPT_OUT_KEY, OPTED_OUT_VALUE)
      else storage.removeItem(OPT_OUT_KEY)
      unsavedOptOut = null
      return { saved: true }
    } catch {
      unsavedOptOut = optedOut
      return { saved: false }
    }
  }

  /**
   * Whether counting is on, as `{ state, saved, optedOut }`: the state from `countingState`,
   * whether the choice is in storage, and the choice itself, which a page off the production site
   * still shows. `forceSite` is the raw force flag; it only counts in a dev build.
   * `enabled` is the kill switch.
   */
  const readCountingPreference = ({
    location = globalThis.location,
    navigator = globalThis.navigator,
    storage = browserStorage(),
    forceSite = globals[FORCE_SITE_GLOBAL],
    enabled = USAGE_ENABLED,
  } = {}) => {
    const { optedOut, saved } = readStored(storage)
    const state = countingState({
      origin: location.origin,
      pathname: location.pathname,
      gpc: navigator.globalPrivacyControl,
      dnt: navigator.doNotTrack,
      optedOut,
      forceSite: isDev && forceSite === true,
      enabled,
    })
    return { state, saved, optedOut }
  }

  return { readOptOut, writeOptOut, readCountingPreference }
}

export const { readOptOut, writeOptOut, readCountingPreference } = createUsagePreference()
