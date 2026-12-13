import { test, expect } from './fixtures.js'
import { contrastRatio } from '../src/shell/contrast.js'
import { tokens } from '../src/shell/tokens.js'
import { HELP_PAGES, HELP_SLUG, helpPage } from '../src/shell/help/pages.js'
import { scan } from './axe.js'
import { cardByTitle, edgeBetween, selectEdge } from './canvas.js'
import { forEachHelpPage, helpPagesNav, openHelp } from './help.js'
import {
  expectEveryLinkAndButtonInPageOrder,
  expectNoHorizontalScroll,
  focusTop,
  MIN_FOCUS_OUTLINE_PX,
} from './shellChecks.js'
import {
  asUpload,
  chooseFile,
  confirmDialog,
  deleteAllSteps,
  EMPTY_MAP_MESSAGE,
  fixturePath,
  HELP_MENU_LINKS,
  importAndConfirm,
  importStatus,
  metricRegion,
  openBadgesView,
  openStarterView,
  replaceQuestion,
  starterRecordAs,
  waitForMapHeadingFocus,
} from './views.js'
import { seedProjects } from './store.js'

const MULTI_SELECT_KEY = 'ControlOrMeta'
const MIN_NON_TEXT_CONTRAST = 3
const MIN_FOCUS_STROKE_PX = 3
const MAX_TAB_PRESSES = 40
const MAX_DIALOG_TAB_PRESSES = 6
const NARROW_VIEWPORT = { width: 320, height: 640 }
const STACKING_BREAKPOINT_WIDTH = 640
const LONG_PROJECT_NAME_LENGTH = 100
const IMPORT_BUTTON_NAME = 'Import project (JSON)'
const EXPORT_BUTTON_NAME = 'Export project (JSON)'

const HELP_MENU_LINK_NAMES = HELP_MENU_LINKS.map(({ link }) => link)

const namedButton = (page, name) => page.getByRole('button', { name, exact: true })

const expectNoViolations = async (page) => expect(await scan(page)).toEqual([])

test('the default view has no axe violations', async ({ page }) => {
  await openStarterView(page)
  await expectNoViolations(page)
})

test('an import error has no axe violations', async ({ page, diagnostics }) => {
  diagnostics.expect(['FILE_NOT_JSON'])
  await openStarterView(page)
  await chooseFile(page, asUpload('this is not json'))
  await expect(importStatus(page)).toContainText('This file is not valid JSON.')
  await expectNoViolations(page)
})

test('the import confirmation open has no axe violations', async ({ page }) => {
  await openStarterView(page)
  await chooseFile(page, fixturePath('different-name.json'))
  await expect(confirmDialog(page)).toBeVisible()
  await expectNoViolations(page)
})

test('the empty map has no axe violations', async ({ page }) => {
  await openStarterView(page)
  await deleteAllSteps(page)
  await expect(page.locator('.canvas__empty')).toHaveText(EMPTY_MAP_MESSAGE)
  await expectNoViolations(page)
})

test('an imported map with On target and Needs attention tiles has no axe violations', async ({
  page,
}) => {
  await openStarterView(page)
  await importAndConfirm(
    page,
    fixturePath('on-target-and-needs-attention.json'),
    replaceQuestion('Status Check'),
  )
  await expect(metricRegion(page).getByText('On target').first()).toBeVisible()
  await expect(metricRegion(page).getByText('Needs attention').first()).toBeVisible()
  await expectNoViolations(page)
})

test('an imported map with queue and batch badges and a Watch tile has no axe violations', async ({
  page,
}) => {
  await openBadgesView(page)
  await expect(cardByTitle(page, 'Badged').locator('.badge')).toHaveCount(2)
  await expect(metricRegion(page).getByText('Watch').first()).toBeVisible()
  await expectNoViolations(page)
})

test('a selected step and a selected connection have no axe violations', async ({ page }) => {
  await openStarterView(page)
  await cardByTitle(page, 'Plan').click()
  await selectEdge(page, 'build', 'test', MULTI_SELECT_KEY)
  await expect(cardByTitle(page, 'Plan')).toHaveClass(/selected/)
  await expect(edgeBetween(page, 'build', 'test')).toHaveClass(/selected/)
  await expectNoViolations(page)
})

test('the create dialog with its project type group has no axe violations', async ({ page }) => {
  await page.goto('/#/')
  await page.getByRole('button', { name: 'New project' }).click()
  const group = page.getByRole('dialog', { name: 'New project' }).getByRole('group')
  await expect(group).toHaveAccessibleName('Project type')
  await expectNoViolations(page)
})

const toRgbString = (hex) => {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return `rgb(${red}, ${green}, ${blue})`
}

// Each stop names the surface token behind its ring, and the identity React Flow or the DOM
// gives it when focused. Card, edge and control rings are drawn outside the element, on the
// canvas (the controls panel has no fill of its own); the dialog buttons sit on the dialog card.
const focusStops = [
  {
    name: 'the Import button',
    identity: IMPORT_BUTTON_NAME,
    surface: 'headerBackground',
    find: (page) => namedButton(page, IMPORT_BUTTON_NAME),
  },
  {
    name: 'the Export button',
    identity: EXPORT_BUTTON_NAME,
    surface: 'headerBackground',
    find: (page) => namedButton(page, EXPORT_BUTTON_NAME),
  },
  ...HELP_MENU_LINK_NAMES.map((name) => ({
    name: `the ${name} help menu link`,
    identity: name,
    surface: 'menuBackground',
    find: (page) =>
      page.getByRole('navigation', { name: 'Help' }).getByRole('link', { name, exact: true }),
  })),
  {
    name: 'the Plan card',
    identity: 'Plan',
    surface: 'pageBackground',
    find: (page) => cardByTitle(page, 'Plan'),
  },
  {
    name: 'the build to test connection',
    identity: 'Edge from build to test',
    surface: 'pageBackground',
    find: (page) => edgeBetween(page, 'build', 'test'),
  },
  ...['Zoom In', 'Zoom Out', 'Fit View', 'Toggle Interactivity'].map((label) => ({
    name: `the ${label} control`,
    identity: label,
    surface: 'pageBackground',
    find: (page) => namedButton(page, label),
  })),
  ...['Replace map', 'Cancel'].map((label) => ({
    name: `the ${label} dialog button`,
    identity: label,
    surface: 'cardBackground',
    opensDialog: true,
    find: (page) => confirmDialog(page).getByRole('button', { name: label }),
  })),
]

const mainPageStops = focusStops.filter((stop) => !stop.opensDialog)
const dialogStops = focusStops.filter((stop) => stop.opensDialog)

const openConfirmation = async (page) => {
  await chooseFile(page, fixturePath('different-name.json'))
  await expect(confirmDialog(page)).toBeVisible()
}

// What the focused element is called: its accessible name (cards are named by step title), else its React Flow node id, else its text.
const activeIdentity = (page) =>
  page.evaluate(() => {
    const element = document.activeElement
    return element.getAttribute('aria-label') ?? element.dataset.id ?? element.textContent.trim()
  })

const tabIdentities = async (page, presses) => {
  const identities = []
  for (let press = 0; press < presses; press += 1) {
    await page.keyboard.press('Tab')
    identities.push(await activeIdentity(page))
  }
  return identities
}

const isActive = (locator) => locator.evaluate((element) => element === document.activeElement)

// Tabs from wherever focus is until the locator holds it, so :focus-visible matches as it does for a user.
const focusByKeyboard = async (page, locator) => {
  for (let press = 0; press < MAX_TAB_PRESSES && !(await isActive(locator)); press += 1) {
    await page.keyboard.press('Tab')
  }
  await expect(locator).toBeFocused()
}

const readOutline = (locator) =>
  locator.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      isFocusVisible: element.matches(':focus-visible'),
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      color: style.outlineColor,
    }
  })

// The ring is drawn outside the element, so the surface behind it is the nearest ancestor with a fill.
const readSurfaceBehind = (locator) =>
  locator.evaluate((element) => {
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const { backgroundColor } = getComputedStyle(ancestor)
      if (backgroundColor !== 'rgba(0, 0, 0, 0)') return backgroundColor
    }
    return null
  })

test.describe('the keyboard reaches every control', () => {
  test('tabbing the main page visits the header, help menu, a card, a connection and the controls', async ({
    page,
  }) => {
    await openStarterView(page)
    const visited = await tabIdentities(page, MAX_TAB_PRESSES)
    expect(visited).toEqual(expect.arrayContaining(mainPageStops.map((stop) => stop.identity)))
  })

  test('tabbing the help menu visits its six links in order', async ({ page }) => {
    await openStarterView(page)
    await page.getByRole('navigation', { name: 'Help' }).getByRole('link').first().focus()
    const visited = await tabIdentities(page, HELP_MENU_LINK_NAMES.length - 1)
    expect(visited).toEqual(HELP_MENU_LINK_NAMES.slice(1))
  })

  test('tabbing the import confirmation visits both of its buttons', async ({ page }) => {
    await openStarterView(page)
    await openConfirmation(page)
    const visited = await tabIdentities(page, MAX_DIALOG_TAB_PRESSES)
    expect(visited).toEqual(expect.arrayContaining(dialogStops.map((stop) => stop.identity)))
  })
})

// The navy header and footer use their own ring colour: the blue focus ring is too faint there.
const ringTokenFor = (surface) => (surface === 'headerBackground' ? 'headerFocusRing' : 'focusRing')

// Checks the ring on the focused control: solid, 2px or more, in the focus colour for its surface,
// and 3:1 against the surface token behind it.
const expectVisibleFocusRing = async (page, surface, find) => {
  const outline = await readOutline(find(page))
  const surfaceBehind = await readSurfaceBehind(find(page))
  const ring = tokens[ringTokenFor(surface)]

  expect(outline.isFocusVisible).toBe(true)
  expect(outline.style).toBe('solid')
  expect(outline.width).toBeGreaterThanOrEqual(MIN_FOCUS_OUTLINE_PX)
  expect(outline.color).toBe(toRgbString(ring))
  expect(surfaceBehind).toBe(toRgbString(tokens[surface]))
  expect(contrastRatio(ring, tokens[surface])).toBeGreaterThanOrEqual(MIN_NON_TEXT_CONTRAST)
}

// The help section's links and buttons. Each stop names the page it lives on and the surface
// behind its ring: the dark header and footer, or the light page. The menu links are above.
const AI_TOOLS_COPY_LABELS = [
  'Copy marketplace command',
  'Copy plugin install command',
  'Copy local server command',
]
const openAiTools = (page) => openHelp(page, HELP_SLUG.AI_TOOLS)
const helpFocusStops = [
  {
    name: 'the header Help link',
    surface: 'headerBackground',
    route: 'the project route',
    open: openStarterView,
    find: (page) => page.getByRole('banner').getByRole('link', { name: 'Help', exact: true }),
  },
  ...helpPage(HELP_SLUG.MAP).skills.map((skill) => ({
    name: `the ${skill} header chip`,
    surface: 'headerBackground',
    route: 'the project route',
    open: openStarterView,
    find: (page) =>
      page
        .getByRole('banner')
        .getByRole('group', { name: 'Works with' })
        .getByRole('link', { name: `Works with ${skill}: help`, exact: true }),
  })),
  ...["What's new", 'Help'].map((name) => ({
    name: `the footer ${name} link`,
    surface: 'headerBackground',
    route: 'the project route',
    open: openStarterView,
    find: (page) => page.locator('footer').getByRole('link', { name, exact: true }),
  })),
  ...['Skip to page', 'Go to the homepage'].map((name) => ({
    name: `the ${name} link`,
    surface: 'pageBackground',
    route: 'AI tools and skills',
    open: openAiTools,
    find: (page) => page.getByRole('link', { name, exact: true }),
  })),
  ...HELP_PAGES.map(({ title }) => ({
    name: `the ${title} link in the Help pages list`,
    surface: 'pageBackground',
    route: 'AI tools and skills',
    open: openAiTools,
    find: (page) => helpPagesNav(page).getByRole('link', { name: title, exact: true }),
  })),
  ...AI_TOOLS_COPY_LABELS.map((label) => ({
    name: `the ${label} button`,
    surface: 'pageBackground',
    route: 'AI tools and skills',
    open: openAiTools,
    find: (page) => page.getByRole('button', { name: label, exact: true }),
  })),
]

const SKIP_LINK_NAME = 'Skip to page'

const focusedName = (page) => page.evaluate(() => document.activeElement.textContent.trim())

test.describe('the keyboard reaches every link and button on help routes', () => {
  test('the help index', async ({ page }) => {
    await openHelp(page)
    await expectEveryLinkAndButtonInPageOrder(page)
  })

  forEachHelpPage('a help page', async (page, { slug }) => {
    await openHelp(page, slug)
    await expectEveryLinkAndButtonInPageOrder(page)
  })

  test('AI tools and skills reaches its Copy buttons before the footer', async ({ page }) => {
    await openHelp(page, HELP_SLUG.AI_TOOLS)
    const reached = await expectEveryLinkAndButtonInPageOrder(page)
    const names = reached.map(({ name }) => name)
    const footerAt = names.lastIndexOf("What's new")
    for (const label of AI_TOOLS_COPY_LABELS) {
      expect(names.indexOf(label)).toBeGreaterThan(-1)
      expect(names.indexOf(label)).toBeLessThan(footerAt)
    }
  })

  test('the first Tab stop is Skip to page, and it moves focus to the body', async ({ page }) => {
    await openHelp(page, HELP_SLUG.AI_TOOLS)
    await focusTop(page)
    await page.keyboard.press('Tab')
    expect(await focusedName(page)).toBe(SKIP_LINK_NAME)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
  })
})

test.describe('the keyboard reaches every link and button on the project route', () => {
  test('header, help menu, canvas controls and footer, in page order', async ({ page }) => {
    await openStarterView(page)
    const reached = await expectEveryLinkAndButtonInPageOrder(page)
    const names = reached.map(({ name }) => name)
    expect(names).toEqual(
      expect.arrayContaining([
        IMPORT_BUTTON_NAME,
        EXPORT_BUTTON_NAME,
        'Help',
        'Works with aie-guide: help',
        'Works with aie-review: help',
        "What's new",
      ]),
    )
  })
})

test.describe('every control shows a visible focus indicator', () => {
  for (const { name, surface, opensDialog, find } of focusStops) {
    test(`${name} has a solid 2px+ ring with 3:1 contrast on ${surface}`, async ({ page }) => {
      await openStarterView(page)
      if (opensDialog) await openConfirmation(page)
      await focusByKeyboard(page, find(page))
      await expectVisibleFocusRing(page, surface, find)
    })
  }

  // One page load per route: every help stop on it is focused and checked in turn.
  for (const [open, stops] of Map.groupBy(helpFocusStops, (stop) => stop.open)) {
    test(`the help controls on ${stops[0].route} have a solid 2px+ ring with 3:1 contrast`, async ({
      page,
    }) => {
      await open(page)
      for (const { name, surface, find } of stops) {
        await test.step(`${name} on ${surface}`, async () => {
          await focusTop(page)
          await focusByKeyboard(page, find(page))
          await expectVisibleFocusRing(page, surface, find)
        })
      }
    })
  }

  test('a focused connection also recolors its stroke to the focus ring', async ({ page }) => {
    await openStarterView(page)
    const edge = edgeBetween(page, 'build', 'test')
    await focusByKeyboard(page, edge)

    const path = await edge.locator('.react-flow__edge-path').evaluate((element) => ({
      isFocusVisible: element.closest('.react-flow__edge').matches(':focus-visible'),
      stroke: getComputedStyle(element).stroke,
      width: parseFloat(getComputedStyle(element).strokeWidth),
    }))

    expect(path.isFocusVisible).toBe(true)
    expect(path.stroke).toBe(toRgbString(tokens.focusRing))
    expect(path.width).toBeGreaterThanOrEqual(MIN_FOCUS_STROKE_PX)
  })
})

test.describe('the page reflows at 320 pixels', () => {
  test.use({ viewport: NARROW_VIEWPORT })

  test('the page outside the canvas has no horizontal scroll', async ({ page }) => {
    await openStarterView(page)
    await expectNoHorizontalScroll(page)
  })

  for (const name of [IMPORT_BUTTON_NAME, EXPORT_BUTTON_NAME]) {
    test(`${name} is fully inside the viewport`, async ({ page }) => {
      await openStarterView(page)
      await waitForMapHeadingFocus(page)
      await expect(namedButton(page, name)).toBeInViewport({ ratio: 1 })
    })
  }

  test('opening a project leaves the page at its top with the header in view', async ({ page }) => {
    await openStarterView(page)
    await waitForMapHeadingFocus(page)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 })
  })

  test('opening a project from a scrolled homepage starts the page at its top', async ({
    page,
  }) => {
    const names = Array.from({ length: 12 }, (_, index) => `Project ${index + 1}`)
    await page.goto('/#/')
    await seedProjects(
      page,
      await Promise.all(names.map((name, index) => starterRecordAs(`p${index + 1}`, { name }))),
    )
    await page.reload()
    const lastCard = page.getByRole('region', { name: 'Projects' }).getByRole('link').last()
    await lastCard.scrollIntoViewIfNeeded()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    await lastCard.click()
    await waitForMapHeadingFocus(page)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 })
  })

  test('the help menu stacks above the canvas', async ({ page }) => {
    await openStarterView(page)
    const menu = await page.getByRole('navigation', { name: 'Help' }).boundingBox()
    const canvas = await page.getByRole('main').boundingBox()
    expect(menu.y + menu.height).toBeLessThanOrEqual(canvas.y)
  })

  // The project header and its chips are checked at 320, 640, 800 and 1024 pixels in works-with.spec.js.
  test('the help index has no horizontal scroll', async ({ page }) => {
    await openHelp(page)
    await expectNoHorizontalScroll(page)
  })

  forEachHelpPage('a help page has no horizontal scroll', async (page, { slug }) => {
    await openHelp(page, slug)
    await expectNoHorizontalScroll(page)
  })

  test('the Help pages list sits above the body, and Skip to page moves focus to the body', async ({
    page,
  }) => {
    await openHelp(page, HELP_SLUG.AI_TOOLS)
    const list = await helpPagesNav(page).boundingBox()
    const body = await page.getByRole('main').boundingBox()
    expect(list.y + list.height).toBeLessThanOrEqual(body.y)
    await focusTop(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: SKIP_LINK_NAME })).toBeFocused()
    await expect(page.getByRole('link', { name: SKIP_LINK_NAME })).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
  })

  test('the canvas is no wider than the viewport', async ({ page }) => {
    await openStarterView(page)
    const canvas = await page.getByRole('main').boundingBox()
    expect(canvas.width).toBeLessThanOrEqual(NARROW_VIEWPORT.width)
  })

  test('a very long project name keeps Import and Export in view with no horizontal scroll', async ({
    page,
  }) => {
    await openStarterView(page)
    await waitForMapHeadingFocus(page)
    await importAndConfirm(
      page,
      fixturePath('long-name.json'),
      replaceQuestion('A'.repeat(LONG_PROJECT_NAME_LENGTH)),
    )
    await expect(namedButton(page, IMPORT_BUTTON_NAME)).toBeInViewport({ ratio: 1 })
    await expect(namedButton(page, EXPORT_BUTTON_NAME)).toBeInViewport({ ratio: 1 })
    await expectNoHorizontalScroll(page)
  })

  test('the import confirmation keeps both buttons in view with no horizontal scroll', async ({
    page,
  }) => {
    await openStarterView(page)
    await openConfirmation(page)
    for (const label of ['Replace map', 'Cancel']) {
      await expect(confirmDialog(page).getByRole('button', { name: label })).toBeInViewport({
        ratio: 1,
      })
    }
    await expectNoHorizontalScroll(page)
  })
})

test.describe('the page keeps the menu beside the canvas at 640 pixels', () => {
  test.use({ viewport: { width: STACKING_BREAKPOINT_WIDTH, height: NARROW_VIEWPORT.height } })

  test('the help menu sits to the left of the canvas', async ({ page }) => {
    await openStarterView(page)
    const menu = await page.getByRole('navigation', { name: 'Help' }).boundingBox()
    const canvas = await page.getByRole('main').boundingBox()
    expect(menu.x + menu.width).toBeLessThanOrEqual(canvas.x)
  })
})
