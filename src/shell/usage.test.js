import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import catalog from '../flow/diagnostics/catalog.json' with { type: 'json' }
import { HELP_PAGES } from './help/pages.js'
import { ROUTE } from './routes.js'
import {
  COUNTING_STATE,
  COUNT_ENDPOINT,
  EVENTS,
  PROBLEMS_INDEX_COUNT_PATH,
  USAGE_SEND_FAILED,
  buildCount,
  countUrl,
  countingState,
  createProblemTracker,
  problemCountPath,
  problemEvent,
  toCountPath,
} from './usage.js'

const home = { name: ROUTE.HOME }
const project = (id) => ({ name: ROUTE.PROJECT, id })
const helpIndex = { name: ROUTE.HELP }
const helpRoute = (slug) => ({ name: ROUTE.HELP, slug })

describe('toCountPath', () => {
  test('the home route counts as "/"', () => {
    expect(toCountPath(home)).toBe('/')
  })

  test.each(['../help/glossary', 'Acme%20Corp', 'a/b%2Fc name', 'Acme Corp', 'a%2Fb'])(
    'a project route with ID %j counts as "/projects/:id"',
    (id) => {
      expect(toCountPath(project(id))).toBe('/projects/:id')
    },
  )

  test('a project path holds no part of the ID in any case or encoding', () => {
    const id = 'Acme Corp 7f3a'
    const path = toCountPath(project(id))
    const spellings = [id, id.toLowerCase(), encodeURIComponent(id), encodeURI(id)]
    spellings.forEach((spelling) => expect(path).not.toContain(spelling))
  })

  test.each(HELP_PAGES.map(({ slug }) => [slug]))(
    'the help page %j counts with its real slug',
    (slug) => {
      expect(toCountPath(helpRoute(slug))).toBe(`/help/${slug}`)
    },
  )

  test('the help index counts as "/help" with no trailing slash', () => {
    expect(toCountPath(helpIndex)).toBe('/help')
  })

  test.each(['not-a-page', 'Glossary', 'Problems', 'glossary/extra', ''])(
    'a help route with slug %j outside the registry counts as the help index',
    (slug) => {
      expect(toCountPath(helpRoute(slug))).toBe('/help')
    },
  )
})

describe('problem paths', () => {
  const problemRoute = (code) => ({ name: ROUTE.HELP, slug: 'problems', ...(code && { code }) })

  test('the problems page route counts as "/help/problems"', () => {
    expect(toCountPath(problemRoute(), catalog)).toBe('/help/problems')
  })

  test('a problem page route counts its catalog code', () => {
    expect(toCountPath(problemRoute('CONN_LOOP'), catalog)).toBe('/help/problems/CONN_LOOP')
  })

  test('a problem page route whose code is not in the catalog counts as the problems index', () => {
    expect(toCountPath(problemRoute('Acme Corp map'), catalog)).toBe('/help/problems')
  })

  test('the problems index counts as "/help/problems" with no trailing slash', () => {
    expect(PROBLEMS_INDEX_COUNT_PATH).toBe('/help/problems')
  })

  test('a problem code counts as "/help/problems/<CODE>" with the code case kept', () => {
    expect(problemCountPath('CONN_LOOP', catalog)).toBe('/help/problems/CONN_LOOP')
  })

  test.each(['NOT_A_CODE', 'conn_loop', 'Acme Corp map'])(
    'a code that is not in the catalog (%s) counts as the problems index',
    (code) => {
      expect(problemCountPath(code, catalog)).toBe('/help/problems')
    },
  )
})

describe('a missing catalog', () => {
  test('makes no problem event and builds no problem count, without throwing', () => {
    expect(problemEvent('CONN_LOOP', null)).toBeNull()
    expect(buildCount({ event: 'problem-CONN_LOOP' }, null)).toBeNull()
  })
})

const SHIPPED_EVENT_NAMES = [
  'project-created',
  'project-imported',
  'project-exported',
  'skill-install-clicked',
  'diagnostics-copied',
]
const RESERVED_EVENT_NAMES = [
  'map-saved',
  'version-saved',
  'monte-carlo-run',
  'github-import',
  'event-import',
  'scorecard-viewed',
  'ai-stress-test-run',
  'report-exported',
  'autosave-enabled',
]
const fixtureCatalog = { CONN_LOOP: {}, USAGE_SEND_FAILED: {} }

describe('EVENTS', () => {
  test('holds the five shipped names and the nine reserved names, and nothing else', () => {
    expect(Object.values(EVENTS).toSorted()).toEqual(
      [...SHIPPED_EVENT_NAMES, ...RESERVED_EVENT_NAMES].toSorted(),
    )
  })

  test('does not hold "help-opened"', () => {
    expect(Object.values(EVENTS)).not.toContain('help-opened')
  })

  test('is frozen, so a call site cannot add a name', () => {
    expect(Object.isFrozen(EVENTS)).toBe(true)
  })
})

describe('buildCount', () => {
  test.each(Object.values(EVENTS))(
    'the event %j builds a count with its name as path and title',
    (name) => {
      expect(buildCount({ event: name })).toEqual({ p: name, t: name, e: true })
    },
  )

  test('a page path builds a count with the path as title and no event flag', () => {
    expect(buildCount({ path: '/help/glossary' })).toEqual({
      p: '/help/glossary',
      t: '/help/glossary',
    })
  })

  test.each(['Acme Corp map', 'help-opened', 'PROJECT-CREATED', '', undefined, null, 42, {}])(
    'the unknown event name %j builds no count',
    (name) => {
      expect(buildCount({ event: name })).toBeNull()
    },
  )

  test('a call with neither path nor event builds no count', () => {
    expect(buildCount({})).toBeNull()
  })

  test('a problem event builds a count when the catalog holds its code', () => {
    expect(buildCount({ event: 'problem-CONN_LOOP' }, fixtureCatalog)).toEqual({
      p: 'problem-CONN_LOOP',
      t: 'problem-CONN_LOOP',
      e: true,
    })
  })

  test.each(['problem-NOT_A_CODE', 'problem-', 'problem-USAGE_SEND_FAILED', 'problem-conn_loop'])(
    'the problem event %j builds no count even with a catalog',
    (name) => {
      expect(buildCount({ event: name }, fixtureCatalog)).toBeNull()
    },
  )

  test('a problem event builds no count when no catalog is given', () => {
    expect(buildCount({ event: 'problem-CONN_LOOP' })).toBeNull()
  })
})

describe('countUrl', () => {
  test('an event URL carries only the name, the same text as title, and the event flag', () => {
    const url = new URL(countUrl(buildCount({ event: 'project-exported' })))
    expect(`${url.origin}${url.pathname}`).toBe(COUNT_ENDPOINT)
    expect([...url.searchParams.entries()]).toEqual([
      ['p', 'project-exported'],
      ['t', 'project-exported'],
      ['e', 'true'],
    ])
  })

  test('a page URL carries only the path and the same text as title', () => {
    const url = new URL(countUrl(buildCount({ path: '/projects/:id' })))
    expect([...url.searchParams.entries()]).toEqual([
      ['p', '/projects/:id'],
      ['t', '/projects/:id'],
    ])
  })

  test('a field outside p, t and e is not carried', () => {
    const url = new URL(countUrl({ p: '/', t: '/', r: 'https://referrer.example', s: '1920' }))
    expect([...url.searchParams.keys()]).toEqual(['p', 't'])
  })
})

describe('problemEvent', () => {
  test('a catalog code becomes its problem event name', () => {
    expect(problemEvent('CONN_LOOP', fixtureCatalog)).toBe('problem-CONN_LOOP')
  })

  test('every code in the bundled catalog but the failed-send code has a problem event', () => {
    const codes = Object.keys(catalog).filter((code) => code !== USAGE_SEND_FAILED)
    expect(codes.length).toBeGreaterThan(0)
    codes.forEach((code) => expect(problemEvent(code, catalog)).toBe(`problem-${code}`))
  })

  test.each(['NOT_A_CODE', 'conn_loop', '', 'toString', '__proto__', 'constructor', undefined])(
    'the code %j outside the catalog makes no problem event',
    (code) => {
      expect(problemEvent(code, fixtureCatalog)).toBeNull()
    },
  )

  test('the failed-send code makes no problem event, even when the catalog holds it', () => {
    expect(problemEvent(USAGE_SEND_FAILED, fixtureCatalog)).toBeNull()
  })
})

// A call site that passes a reserved name would count a feature that has not shipped. The scan
// reads each app source file and looks at the arguments of every `countEvent(` call.
const SRC_DIR = new URL('../', import.meta.url)
const SOURCE_FILE = /\.jsx?$/
const TEST_FILE = /\.test\.jsx?$/
const COUNT_EVENT_CALL = /countEvent\(([^)]*)\)/g

const reservedKeys = Object.entries(EVENTS)
  .filter(([, name]) => RESERVED_EVENT_NAMES.includes(name))
  .map(([key]) => key)

const reservedCallsIn = (source) =>
  [...source.matchAll(COUNT_EVENT_CALL)]
    .map(([, args]) => args)
    .filter(
      (args) =>
        RESERVED_EVENT_NAMES.some((name) => args.includes(name)) ||
        reservedKeys.some((key) => args.includes(`EVENTS.${key}`)),
    )

describe('reserved events', () => {
  test.each([
    ["countEvent('map-saved')"],
    ['countEvent(EVENTS.MAP_SAVED)'],
    ['countEvent(\n  EVENTS.AUTOSAVE_ENABLED,\n)'],
  ])('the scan finds a reserved call in %j', (source) => {
    expect(reservedCallsIn(source)).toHaveLength(1)
  })

  test('the scan finds no reserved call in a shipped event call', () => {
    expect(reservedCallsIn('countEvent(EVENTS.PROJECT_CREATED)')).toEqual([])
  })

  test('no app source file calls countEvent with a reserved name', () => {
    const files = readdirSync(SRC_DIR, { recursive: true }).filter(
      (file) => SOURCE_FILE.test(file) && !TEST_FILE.test(file),
    )
    expect(files.length).toBeGreaterThan(0)
    const offenders = files.filter(
      (file) => reservedCallsIn(readFileSync(new URL(file, SRC_DIR), 'utf8')).length > 0,
    )
    expect(offenders).toEqual([])
  })
})

const PRODUCTION = { origin: 'https://bailejl.github.io', pathname: '/ai-enabler/' }
const LOCALHOST = { origin: 'http://localhost:3000', pathname: '/' }
const stateOf = (overrides) =>
  countingState({ ...PRODUCTION, gpc: false, dnt: null, optedOut: false, ...overrides })

describe('countingState', () => {
  test('counting is on by default on the production deploy', () => {
    expect(stateOf({})).toBe(COUNTING_STATE.ON)
  })

  test.each([
    [true, null, COUNTING_STATE.BROWSER_OFF],
    [false, '1', COUNTING_STATE.BROWSER_OFF],
    [false, '0', COUNTING_STATE.ON],
    [false, null, COUNTING_STATE.ON],
    [false, 'yes', COUNTING_STATE.ON],
    [false, 'unspecified', COUNTING_STATE.ON],
    [undefined, undefined, COUNTING_STATE.ON],
    ['true', null, COUNTING_STATE.ON],
  ])('with Global Privacy Control %j and Do Not Track %j counting is %j', (gpc, dnt, state) => {
    expect(stateOf({ gpc, dnt })).toBe(state)
  })

  test('a stored opt-out turns counting off for the person', () => {
    expect(stateOf({ optedOut: true })).toBe(COUNTING_STATE.OPTED_OUT)
  })

  test('counting resumes when the opt-out is cleared', () => {
    expect(stateOf({ optedOut: false })).toBe(COUNTING_STATE.ON)
  })

  test('the browser setting wins over the opt-out', () => {
    expect(stateOf({ gpc: true, optedOut: true })).toBe(COUNTING_STATE.BROWSER_OFF)
  })

  test('the site wins over the browser setting', () => {
    expect(stateOf({ ...LOCALHOST, gpc: true })).toBe(COUNTING_STATE.SITE_OFF)
  })

  test.each([
    ['http://localhost:3000', '/'],
    ['http://localhost:4173', '/ai-enabler/'],
    ['https://bailejl.github.io', '/other-repo/'],
    ['https://bailejl.github.io', '/ai-enabler-fork/'],
    ['https://bailejl.github.io', '/'],
    ['https://someone.github.io', '/ai-enabler/'],
    ['http://bailejl.github.io', '/ai-enabler/'],
  ])('counting is off for the site at %s%s', (origin, pathname) => {
    expect(stateOf({ origin, pathname })).toBe(COUNTING_STATE.SITE_OFF)
  })

  test('a page under the production path counts', () => {
    expect(stateOf({ pathname: '/ai-enabler/index.html' })).toBe(COUNTING_STATE.ON)
  })

  test('the force flag turns the site check on for localhost', () => {
    expect(stateOf({ ...LOCALHOST, forceSite: true })).toBe(COUNTING_STATE.ON)
  })

  test('the force flag does not override the browser setting', () => {
    expect(stateOf({ ...LOCALHOST, forceSite: true, gpc: true })).toBe(COUNTING_STATE.BROWSER_OFF)
  })

  test('the force flag does not override the opt-out', () => {
    expect(stateOf({ ...LOCALHOST, forceSite: true, optedOut: true })).toBe(
      COUNTING_STATE.OPTED_OUT,
    )
  })

  test('the kill switch turns counting off on the production deploy', () => {
    expect(stateOf({ enabled: false })).toBe(COUNTING_STATE.SITE_OFF)
  })

  test('the kill switch turns counting off even with the force flag', () => {
    expect(stateOf({ ...LOCALHOST, forceSite: true, enabled: false })).toBe(COUNTING_STATE.SITE_OFF)
  })
})

describe('createProblemTracker', () => {
  test('a code not yet marked should be sent', () => {
    expect(createProblemTracker().shouldSend('CONN_LOOP')).toBe(true)
  })

  test('a marked code should not be sent again', () => {
    const tracker = createProblemTracker()
    tracker.markSent('CONN_LOOP')
    expect(tracker.shouldSend('CONN_LOOP')).toBe(false)
  })

  test('marking one code leaves another code to be sent', () => {
    const tracker = createProblemTracker()
    tracker.markSent('CONN_LOOP')
    expect(tracker.shouldSend('FILE_NOT_JSON')).toBe(true)
  })

  test('a code checked but not marked can still be sent later', () => {
    const tracker = createProblemTracker()
    tracker.shouldSend('CONN_LOOP')
    expect(tracker.shouldSend('CONN_LOOP')).toBe(true)
  })

  test('a new tracker, as after a reload, sends a code the old one marked', () => {
    const before = createProblemTracker()
    before.markSent('CONN_LOOP')
    expect(createProblemTracker().shouldSend('CONN_LOOP')).toBe(true)
  })
})
