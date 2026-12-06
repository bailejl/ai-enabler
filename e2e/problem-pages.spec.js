import { test, expect } from './fixtures.js'
import { CATALOG_CODES, catalogEntry } from '../src/flow/diagnostics/problem.js'
import { HELP_PAGES, HELP_SLUG } from '../src/shell/help/pages.js'
import { groupProblems, problemHeading } from '../src/shell/help/problems.js'
import { scan } from './axe.js'
import { helpHeading, helpPagesNav, openHelp } from './help.js'
import { expectHash } from './views.js'

const PROBLEMS_TITLE = 'Problems'
const PROBLEMS_HASH = '#/help/problems'
const MIN_FOCUS_OUTLINE_PX = 2
const NARROW_VIEWPORT = { width: 320, height: 640 }
const TAB_STOP_SELECTOR = 'a[href], button:not([disabled])'
const AI_HEADINGS = ['What it means', 'Repair with the tools', 'Ask the user first']
const CODE_H2S = ['What happened', 'What to do', 'For AI tools']

// Each code with its heading as written in the plan, not rebuilt from the catalog.
const OUTLINE_CODES = [
  ['CONN_LOOP', 'CONN_LOOP: Connections form a loop'],
  ['FILE_NOT_JSON', 'FILE_NOT_JSON: File is not JSON'],
  ['APP_CLIPBOARD_BLOCKED', 'APP_CLIPBOARD_BLOCKED: Diagnostics could not be copied'],
]
const ALL_PROBLEMS = 'All problems'
const SKIP_TO_PAGE = 'Skip to page'
const longestHeadingCode = CATALOG_CODES.reduce((longest, code) =>
  problemHeading(code).length > problemHeading(longest).length ? code : longest,
)

const codeHash = (code) => `${PROBLEMS_HASH}/${code}`
const main = (page) => page.getByRole('main')
const openProblems = (page, code) => page.goto(`/${code ? codeHash(code) : PROBLEMS_HASH}`)
const setHash = (page, hash) =>
  page.evaluate((next) => {
    window.location.hash = next
  }, hash)
const historyLength = (page) => page.evaluate(() => window.history.length)
const navLink = (page, name) => helpPagesNav(page).getByRole('link', { name, exact: true })
const mainLink = (page, name) => main(page).getByRole('link', { name, exact: true })

test.describe('the problems index', () => {
  test('lists every code under its group heading, in order, each a link with its title', async ({
    page,
  }) => {
    await openHelp(page, HELP_SLUG.PROBLEMS)
    await expect(helpHeading(page, PROBLEMS_TITLE)).toBeFocused()
    await expect(page).toHaveTitle('Problems · Help · AI Enabler')
    const groups = groupProblems(CATALOG_CODES)
    await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(
      groups.map(({ name }) => name),
    )
    const sections = main(page).locator('section')
    for (const [at, { codes }] of groups.entries()) {
      const links = sections.nth(at).getByRole('link')
      await expect(links).toHaveText(codes.map(problemHeading))
      await expect(links).toHaveCount(codes.length)
      for (const [position, code] of codes.entries()) {
        await expect(links.nth(position)).toHaveAttribute('href', codeHash(code))
      }
    }
    await expect(main(page).getByRole('link')).toHaveCount(CATALOG_CODES.length)
  })

  test('opens a code page from its link', async ({ page }) => {
    await openProblems(page)
    await mainLink(page, problemHeading('CONN_LOOP')).click()
    await expectHash(page, codeHash('CONN_LOOP'))
    await expect(helpHeading(page, problemHeading('CONN_LOOP'))).toBeFocused()
  })
})

test.describe('Problems in the help index and nav', () => {
  test('the About group lists Problems with its summary', async ({ page }) => {
    await openHelp(page)
    const { summary } = HELP_PAGES.find(({ slug }) => slug === HELP_SLUG.PROBLEMS)
    const about = main(page)
      .locator('section')
      .filter({ has: page.getByRole('heading', { level: 2, name: 'About', exact: true }) })
    const link = (scope) => scope.getByRole('link', { name: PROBLEMS_TITLE, exact: true })
    await expect(link(about)).toHaveAttribute('href', PROBLEMS_HASH)
    await expect(about.getByRole('listitem').filter({ has: link(page) })).toHaveText(
      `${PROBLEMS_TITLE} ${summary}`,
    )
  })

  test('the nav lists Problems after Report a problem', async ({ page }) => {
    await openHelp(page)
    const names = await helpPagesNav(page).getByRole('link').allTextContents()
    expect(names.indexOf(PROBLEMS_TITLE)).toBe(names.indexOf('Report a problem') + 1)
  })
})

test.describe('a problem page', () => {
  for (const [code, headingText] of OUTLINE_CODES) {
    test(`${code} has its heading, focus, tab title and outline`, async ({ page }) => {
      const { summary, fix } = catalogEntry(code)
      await openProblems(page, code)
      await expect(helpHeading(page, headingText)).toBeFocused()
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(page).toHaveTitle(`${code} · Help · AI Enabler`)
      await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(CODE_H2S)
      await expect(main(page).getByRole('heading', { level: 3 })).toHaveText(AI_HEADINGS)
      await expect(main(page)).toContainText(summary)
      await expect(main(page)).toContainText(fix)
      await expect(mainLink(page, ALL_PROBLEMS)).toHaveAttribute('href', PROBLEMS_HASH)
    })
  }

  test('"All problems" returns to the index', async ({ page }) => {
    await openProblems(page, 'CONN_LOOP')
    await mainLink(page, ALL_PROBLEMS).click()
    await expectHash(page, PROBLEMS_HASH)
    await expect(helpHeading(page, PROBLEMS_TITLE)).toBeFocused()
  })

  test('moving to another code updates the heading, the tab title and the focus', async ({
    page,
  }) => {
    await openProblems(page, 'CONN_LOOP')
    await expect(helpHeading(page, problemHeading('CONN_LOOP'))).toBeFocused()
    await setHash(page, codeHash('CONN_SELF'))
    await expect(helpHeading(page, problemHeading('CONN_SELF'))).toBeFocused()
    await expect(page).toHaveTitle('CONN_SELF · Help · AI Enabler')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  })

  test('the nav marks Problems "page" on the index and "true" on a code page', async ({ page }) => {
    await openProblems(page)
    await expect(navLink(page, PROBLEMS_TITLE)).toHaveAttribute('aria-current', 'page')
    await openProblems(page, 'CONN_LOOP')
    await expect(navLink(page, PROBLEMS_TITLE)).toHaveAttribute('aria-current', 'true')
    await expect(helpPagesNav(page).locator('[aria-current="page"]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: SKIP_TO_PAGE, exact: true })).toHaveAttribute(
      'href',
      codeHash('CONN_LOOP'),
    )
  })

  test('"Skip to page" moves focus to the body and keeps the code address', async ({ page }) => {
    await openProblems(page, 'CONN_LOOP')
    await page.getByRole('link', { name: SKIP_TO_PAGE, exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(main(page)).toBeFocused()
    await expectHash(page, codeHash('CONN_LOOP'))
  })
})

const UNKNOWN_HASHES = [
  ['#/help/problems/X', PROBLEMS_HASH],
  ['#/help/problems/NOPE', PROBLEMS_HASH],
  ['#/help/problems/conn_loop', PROBLEMS_HASH],
  ['#/help/problems/__proto__', PROBLEMS_HASH],
  ['#/help/problems/%20', PROBLEMS_HASH],
  ['#/help/problems/CONN_LOOP/x', PROBLEMS_HASH],
  ['#/help/problems/', PROBLEMS_HASH],
  ['#/help/problems/CONN_LOOP/', codeHash('CONN_LOOP')],
  ['#/help/map/CONN_LOOP', '#/help'],
  // A code segment that cannot be decoded is not a page: it goes to the help index, by design.
  ['#/help/problems/%E0', '#/help'],
]

test.describe('an unknown problem address', () => {
  for (const [hash, target] of UNKNOWN_HASHES) {
    test(`${hash} becomes ${target} with no new history entry`, async ({ page }) => {
      await page.goto('/#/')
      await expect(page.getByRole('heading', { level: 1, name: 'AI Enabler' })).toBeVisible()
      const before = await historyLength(page)
      await setHash(page, hash)
      await expectHash(page, target)
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
      // Setting the hash adds the one entry; the rewrite must not add another.
      expect(await historyLength(page)).toBe(before + 1)
    })
  }
})

const readFocus = (page) =>
  page.evaluate((selector) => {
    const stops = [...document.querySelectorAll(selector)].filter(
      (stop) => stop.getClientRects().length > 0,
    )
    const focused = document.activeElement
    return {
      count: stops.length,
      index: stops.indexOf(focused),
      name: focused.getAttribute('aria-label') ?? focused.textContent.trim(),
      outline: parseFloat(getComputedStyle(focused).outlineWidth),
      outlineStyle: getComputedStyle(focused).outlineStyle,
      isFocusVisible: focused.matches(':focus-visible'),
    }
  }, TAB_STOP_SELECTOR)

// Tabs through every link and button from the top of the page, and returns where each press left
// focus.
const tabThroughStops = async (page) => {
  await page.evaluate(() => {
    document.body.tabIndex = -1
    document.body.focus()
    document.body.removeAttribute('tabindex')
  })
  const { count } = await readFocus(page)
  const reached = []
  for (let press = 0; press < count; press += 1) {
    await page.keyboard.press('Tab')
    reached.push(await readFocus(page))
  }
  return { stopCount: count, reached }
}

const expectShellChecks = async (page, outside) => {
  expect(await scan(page)).toEqual([])
  const { stopCount, reached } = await tabThroughStops(page)
  expect(stopCount).toBeGreaterThan(0)
  expect(reached.map(({ index }) => index)).toEqual([...Array(stopCount).keys()])
  expect(
    reached
      .filter(
        ({ isFocusVisible, outline, outlineStyle }) =>
          !isFocusVisible || outlineStyle !== 'solid' || outline < MIN_FOCUS_OUTLINE_PX,
      )
      .map(({ name }) => name),
  ).toEqual([])
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
  expect(outside).toEqual([])
}

test.describe('the problem pages meet the shell checks at 320 px', () => {
  test.use({ viewport: NARROW_VIEWPORT })

  const PAGES = [
    {
      name: 'the index',
      open: async (page) => {
        await navLink(page, PROBLEMS_TITLE).click()
        return {
          heading: PROBLEMS_TITLE,
          ready: (p) => main(p).getByRole('heading', { level: 2 }).first(),
        }
      },
    },
    {
      name: `the code with the longest heading (${longestHeadingCode})`,
      open: async (page) => {
        await navLink(page, PROBLEMS_TITLE).click()
        await mainLink(page, problemHeading(longestHeadingCode)).click()
        return {
          heading: problemHeading(longestHeadingCode),
          ready: (p) => main(p).getByRole('heading', { level: 3, name: 'Ask the user first' }),
        }
      },
    },
  ]

  for (const { name, open } of PAGES) {
    test(name, async ({ page, baseURL }) => {
      const origin = new URL(baseURL).origin
      const outside = []
      await page.route(
        (url) => url.protocol.startsWith('http') && url.origin !== origin,
        (route) => {
          outside.push(route.request().url())
          return route.abort()
        },
      )
      await openHelp(page)
      const { heading, ready } = await open(page)
      await expect(helpHeading(page, heading)).toBeFocused()
      await expect(ready(page)).toBeVisible()
      await expectShellChecks(page, outside)
    })
  }
})
