// What a usage count holds and when counting is on. Pure: no React, no `window`, no network.
// The sender (usageSender.js) and the Privacy page build on this module. Nothing here may carry
// a project name, ID, step text or problem message: a count is a fixed path or a fixed name.

import { ROUTE } from './routes.js'
import { HELP_SLUG, helpPage } from './help/pages.js'

const HOME_PATH = '/'
const PROJECT_PATH = '/projects/:id'
const HELP_PATH = '/help'
const HELP_PAGE_PREFIX = `${HELP_PATH}/`
export const PROBLEMS_INDEX_COUNT_PATH = `${HELP_PATH}/problems`
const PROBLEM_PAGE_PREFIX = `${PROBLEMS_INDEX_COUNT_PATH}/`

const isCatalogKey = (code, catalog) =>
  typeof catalog === 'object' &&
  catalog !== null &&
  typeof code === 'string' &&
  Object.hasOwn(catalog, code)

/**
 * The path counted for one problem page: the catalog code, nothing else. A code that is not a
 * key of `catalog` counts as the problems index, so typed URL text is never sent.
 */
export const problemCountPath = (code, catalog) =>
  isCatalogKey(code, catalog) ? `${PROBLEM_PAGE_PREFIX}${code}` : PROBLEMS_INDEX_COUNT_PATH

/**
 * The path counted for a route. A project route is always `/projects/:id`, whatever its ID.
 * A help route counts its registry slug; any other slug counts as the help index. A problem
 * page counts its catalog code through `problemCountPath`, so only a key of `catalog` is sent.
 */
export const toCountPath = (route, catalog) => {
  if (route.name === ROUTE.PROJECT) return PROJECT_PATH
  if (route.name !== ROUTE.HELP) return HOME_PATH
  if (route.slug === HELP_SLUG.PROBLEMS && route.code !== undefined) {
    return problemCountPath(route.code, catalog)
  }
  return helpPage(route.slug) ? `${HELP_PAGE_PREFIX}${route.slug}` : HELP_PATH
}

// The GoatCounter site is public by design: the code is a constant, not a secret.
export const COUNT_ENDPOINT = 'https://ai-enabler.goatcounter.com/count'

/** The one storage key usage counting keeps: the person's opt-out. */
export const OPT_OUT_KEY = 'aie.usage.optOut'

/** The window global that e2e runs set to stand in for the production site check. */
export const FORCE_SITE_GLOBAL = '__AIE_USAGE_FORCE_SITE__'

/** Whether a `storage` event may have changed the opt-out: its key, or a clear (key null). */
export const isOptOutChange = (event) => event.key === OPT_OUT_KEY || event.key === null

/** The diagnostics code the sender writes when a send fails. It never counts as a problem. */
export const USAGE_SEND_FAILED = 'USAGE_SEND_FAILED'
const PROBLEM_EVENT_PREFIX = 'problem-'

/**
 * Every event name the app may send: the features that exist, then the names reserved for items
 * that have not shipped. Nothing calls a reserved name yet; its item wires it when it ships.
 */
export const EVENTS = Object.freeze({
  PROJECT_CREATED: 'project-created',
  PROJECT_IMPORTED: 'project-imported',
  PROJECT_EXPORTED: 'project-exported',
  SKILL_INSTALL_CLICKED: 'skill-install-clicked',
  DIAGNOSTICS_COPIED: 'diagnostics-copied',
  MAP_SAVED: 'map-saved',
  VERSION_SAVED: 'version-saved',
  MONTE_CARLO_RUN: 'monte-carlo-run',
  GITHUB_IMPORT: 'github-import',
  EVENT_IMPORT: 'event-import',
  SCORECARD_VIEWED: 'scorecard-viewed',
  AI_STRESS_TEST_RUN: 'ai-stress-test-run',
  REPORT_EXPORTED: 'report-exported',
  AUTOSAVE_ENABLED: 'autosave-enabled',
})

const EVENT_NAMES = new Set(Object.values(EVENTS))

/**
 * The event name for a problem code, or null. Only a key of `catalog` counts, and
 * `USAGE_SEND_FAILED` never does, so a failed send cannot trigger another send.
 */
export const problemEvent = (code, catalog) =>
  code !== USAGE_SEND_FAILED && isCatalogKey(code, catalog)
    ? `${PROBLEM_EVENT_PREFIX}${code}`
    : null

const isProblemEvent = (name, catalog) =>
  typeof name === 'string' &&
  name.startsWith(PROBLEM_EVENT_PREFIX) &&
  problemEvent(name.slice(PROBLEM_EVENT_PREFIX.length), catalog) === name

const isCountableEvent = (name, catalog) => EVENT_NAMES.has(name) || isProblemEvent(name, catalog)

// A count's title is always its path or name, never a second argument.
const named = (name) => ({ p: name, t: name })

/**
 * The exact payload for `{ path }` or `{ event }`, or null for an event that is not allowlisted.
 * A `problem-<CODE>` event is allowlisted only when `catalog` is given and holds the code.
 */
export const buildCount = ({ path, event } = {}, catalog) => {
  if (typeof path === 'string') return named(path)
  return isCountableEvent(event, catalog) ? { ...named(event), e: true } : null
}

/** The GET URL for a count. Carries `p`, `t` and (events) `e`, and nothing else. */
export const countUrl = ({ p, t, e }) => {
  const params = new URLSearchParams({ p, t })
  if (e) params.set('e', 'true')
  return `${COUNT_ENDPOINT}?${params}`
}

// Kill switch: set to false and ship to turn counting off for everyone, whatever the browser says.
export const USAGE_ENABLED = true

const PRODUCTION_ORIGIN = 'https://bailejl.github.io'
const PRODUCTION_PATH_PREFIX = '/ai-enabler/'

/** Why counting is on or off. */
export const COUNTING_STATE = Object.freeze({
  ON: 'on',
  OPTED_OUT: 'opted-out',
  BROWSER_OFF: 'browser-off',
  SITE_OFF: 'site-off',
})

// Only the production deploy counts: other repos on the same origin, forks, the dev server and
// `vite preview` do not.
const isProductionSite = (origin, pathname) =>
  origin === PRODUCTION_ORIGIN && pathname.startsWith(PRODUCTION_PATH_PREFIX)

/**
 * Whether counting is on, and if not, the strongest reason: the site first, then the browser's
 * privacy setting (Global Privacy Control or Do Not Track), then the person's opt-out.
 * `forceSite` stands in for the production check in e2e runs. `enabled` is the kill switch.
 */
export const countingState = ({
  origin,
  pathname,
  gpc,
  dnt,
  optedOut,
  forceSite = false,
  enabled = USAGE_ENABLED,
}) => {
  if (!enabled || !(forceSite || isProductionSite(origin, pathname))) return COUNTING_STATE.SITE_OFF
  if (gpc === true || dnt === '1') return COUNTING_STATE.BROWSER_OFF
  return optedOut ? COUNTING_STATE.OPTED_OUT : COUNTING_STATE.ON
}

/**
 * Remembers which problem codes were counted in this page load. A code is spent only when the
 * caller marks it, after handing its event to the sender with counting on, so a code recorded
 * while counting is off can still count later. A new tracker (a reload) forgets every code.
 */
export const createProblemTracker = () => {
  const sent = new Set()
  return {
    shouldSend: (code) => !sent.has(code),
    markSent: (code) => {
      sent.add(code)
    },
  }
}
