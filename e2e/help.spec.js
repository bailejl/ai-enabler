import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect } from './fixtures.js'
import { scan } from './axe.js'
import { PACKAGE_VERSION } from './console.js'
import { glossary } from '../src/shell/glossary.js'
import { parseChangelog } from '../src/shell/help/changelog.js'
import { HELP_GROUPS, HELP_PAGES, HELP_SLUG } from '../src/shell/help/pages.js'
import { cardByTitle, cards, deleteStep } from './canvas.js'
import { recordOutsideRequests } from './shellChecks.js'
import {
  forEachHelpPage,
  helpHeading,
  helpPagesNav,
  openHelp,
  openStarterWithWritesRefused,
} from './help.js'
import { seedProjects } from './store.js'
import { STARTER_STEP_COUNT, confirmDialog, expectHash, openStarterView } from './views.js'

const setHash = (page, hash) =>
  page.evaluate((next) => {
    window.location.hash = next
  }, hash)
const historyLength = (page) => page.evaluate(() => window.history.length)
const homeHeading = (page) => page.getByRole('heading', { level: 1, name: 'AI Enabler' })

test('the help index lists every page by group with its summary', async ({ page }) => {
  await openHelp(page)
  await expect(helpHeading(page, 'Help')).toBeVisible()
  await expect(page).toHaveTitle('Help · AI Enabler')
  const groups = HELP_GROUPS.map((group) => ({
    group,
    pages: HELP_PAGES.filter((entry) => entry.group === group),
  })).filter(({ pages }) => pages.length > 0)
  const sections = page.locator('main section')
  await expect(sections).toHaveCount(groups.length)
  for (const [at, { group, pages }] of groups.entries()) {
    const section = sections.nth(at)
    await expect(section.getByRole('heading', { level: 2 })).toHaveText(group)
    await expect(section.getByRole('listitem')).toHaveText(
      pages.map(({ title, summary }) => `${title} ${summary}`),
    )
    for (const { slug, title } of pages) {
      await expect(section.getByRole('link', { name: title })).toHaveAttribute(
        'href',
        `#/help/${slug}`,
      )
    }
  }
})

forEachHelpPage('a help page loads directly and survives a reload', async (page, entry) => {
  const expectPage = async () => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(helpHeading(page, entry.title)).toBeVisible()
    await expect(page).toHaveTitle(`${entry.title} · Help · AI Enabler`)
    const current = helpPagesNav(page).locator('[aria-current="page"]')
    await expect(current).toHaveCount(1)
    await expect(current).toHaveText(entry.title)
  }
  await openHelp(page, entry.slug)
  await expectPage()
  await page.reload()
  await expectPage()
})

for (const hash of [
  '#/help/nope',
  '#/help/a/b',
  '#/help/Glossary',
  '#/help/glossary//',
  '#/help/%E0',
]) {
  test(`${hash} goes to the help index without a new history entry`, async ({ page }) => {
    await page.goto('/#/')
    await expect(homeHeading(page)).toBeVisible()
    const before = await historyLength(page)
    await setHash(page, hash)
    await expect(helpHeading(page, 'Help')).toBeVisible()
    await expectHash(page, '#/help')
    expect(await historyLength(page)).toBe(before + 1)
    await page.goBack()
    await expect(homeHeading(page)).toBeVisible()
    await expectHash(page, '#/')
  })
}

test('a trailing slash is dropped', async ({ page }) => {
  await page.goto('/#/help/')
  await expect(helpHeading(page, 'Help')).toBeVisible()
  await expectHash(page, '#/help')
  await setHash(page, '#/help/glossary/')
  await expect(helpHeading(page, 'Glossary')).toBeVisible()
  await expectHash(page, '#/help/glossary')
})

test('focus moves to the heading on load, on a link and on going back', async ({ page }) => {
  await openHelp(page, HELP_SLUG.GLOSSARY)
  await expect(helpHeading(page, 'Glossary')).toBeFocused()
  await helpPagesNav(page).getByRole('link', { name: 'Help', exact: true }).click()
  await expect(helpHeading(page, 'Help')).toBeFocused()
  await helpPagesNav(page).getByRole('link', { name: 'Glossary' }).click()
  await expect(helpHeading(page, 'Glossary')).toBeFocused()
  await page.goBack()
  await expect(helpHeading(page, 'Help')).toBeFocused()
})

test('"Skip to page" moves focus to the page body', async ({ page }) => {
  await openHelp(page, HELP_SLUG.GLOSSARY)
  const skip = page.getByRole('link', { name: 'Skip to page' })
  // Focus starts on the heading, below the link, so the link is focused directly.
  await skip.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await expectHash(page, '#/help/glossary')
})

test('the index and every page work with no request outside the origin', async ({
  page,
  baseURL,
}) => {
  const outsideRequests = await recordOutsideRequests(page, baseURL)
  for (const slug of [undefined, ...HELP_PAGES.map((entry) => entry.slug)]) {
    await openHelp(page, slug)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  expect(outsideRequests).toEqual([])
})

test('the index has no accessibility violations', async ({ page }) => {
  await openHelp(page)
  expect(await scan(page)).toEqual([])
})

forEachHelpPage('a help page has no accessibility violations', async (page, entry) => {
  await openHelp(page, entry.slug)
  expect(await scan(page)).toEqual([])
})

test('the glossary page lists every term with its definition', async ({ page }) => {
  await openHelp(page, HELP_SLUG.GLOSSARY)
  await expect(page.locator('dt')).toHaveText(glossary.map(({ term }) => term))
  await expect(page.locator('dd')).toHaveText(glossary.map(({ definition }) => definition))
})

test('a help page links home', async ({ page }) => {
  await openHelp(page, HELP_SLUG.GLOSSARY)
  await page.getByRole('link', { name: 'Go to the homepage' }).click()
  await expect(homeHeading(page)).toBeVisible()
  await expectHash(page, '#/')
})

// The project view's header, which is the only header; help and the homepage have none.
const headerHelpLink = (page) =>
  page.getByRole('banner').getByRole('link', { name: 'Help', exact: true })

test('the project header has a Help link to the help index', async ({ page }) => {
  await openStarterView(page)
  await expect(headerHelpLink(page)).toHaveAttribute('href', '#/help')
})

test('help from a project has a way home and no project header', async ({ page }) => {
  await openStarterView(page)
  await headerHelpLink(page).click()
  await expect(helpHeading(page, 'Help')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Go to the homepage' })).toBeVisible()
  await expect(page.getByRole('banner')).toHaveCount(0)
  await expect(page.getByText('Untitled Project')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Import|Export/ })).toHaveCount(0)
})

test('focus moves to the heading from a project, to a page and back', async ({ page }) => {
  await openStarterView(page)
  await headerHelpLink(page).click()
  await expect(helpHeading(page, 'Help')).toBeFocused()
  await helpPagesNav(page).getByRole('link', { name: 'Glossary' }).click()
  await expect(helpHeading(page, 'Glossary')).toBeFocused()
  await page.goBack()
  await expect(helpHeading(page, 'Help')).toBeFocused()
})

test('opening help from a project loses no change', async ({ page }) => {
  await openStarterView(page)
  await deleteStep(page, 'Idea')
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
  await headerHelpLink(page).click()
  await expect(helpHeading(page, 'Help')).toBeVisible()
  await page.goBack()
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
  await expect(cardByTitle(page, 'Idea')).toHaveCount(0)
})

// Opens the starter project with file writes refused, then deletes Idea and waits for the failed
// save to show.
const deleteStepWithWritesRefused = (page) =>
  openStarterWithWritesRefused(page, async () => {
    await deleteStep(page, 'Idea')
    await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
  })

test('help after a failed save asks first, and Stay keeps the change', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await deleteStepWithWritesRefused(page)
  await headerHelpLink(page).click()
  await expect(confirmDialog(page)).toHaveAccessibleName('Leave without saving?')
  await confirmDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(confirmDialog(page)).toHaveCount(0)
  await expect(helpHeading(page, 'Help')).toHaveCount(0)
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
  await expect(cardByTitle(page, 'Idea')).toHaveCount(0)
})

test("the Storage problem's Help link asks first after a failed save, and Stay keeps the change", async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await deleteStepWithWritesRefused(page)
  const hash = new URL(page.url()).hash
  await page.getByRole('link', { name: 'Help for STORE_WRITE_FAILED' }).click()
  await expect(confirmDialog(page)).toHaveAccessibleName('Leave without saving?')
  await confirmDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(confirmDialog(page)).toHaveCount(0)
  expect(new URL(page.url()).hash).toBe(hash)
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
  await expect(cardByTitle(page, 'Idea')).toHaveCount(0)
})

test('Leave after a failed save opens help and discards the change', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await deleteStepWithWritesRefused(page)
  await headerHelpLink(page).click()
  await confirmDialog(page).getByRole('button', { name: 'Leave' }).click()
  await expect(helpHeading(page, 'Help')).toBeVisible()
  await page.goBack()
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
  await expect(cardByTitle(page, 'Idea')).toHaveCount(1)
})

// The version footer.
const footerOf = (page) => page.locator('footer')
const brokenRecord = {
  id: 'broken',
  name: 'Broken',
  modifiedAt: '2026-11-22T10:00:00.000Z',
  text: JSON.stringify({
    schemaVersion: '0.1.0',
    exportedAt: '2026-11-22T10:00:00.000Z',
    project: { id: 'broken', name: 'Broken' },
    nodes: [{ id: 's1', type: 'step', data: { label: 'Plan' } }],
    edges: [],
  }),
}
const FOOTER_ROUTES = [
  ['the homepage', [], (page) => page.goto('/#/')],
  ['a project', [], openStarterView],
  ['a missing project', ['STORE_PROJECT_NOT_FOUND'], (page) => page.goto('/#/projects/nope')],
  [
    "a project that can't be opened",
    ['STORE_FILE_INVALID', 'STEP_POSITION_MISSING'],
    async (page) => {
      await page.goto('/#/')
      await seedProjects(page, [brokenRecord])
      await page.goto('/#/projects/broken')
    },
  ],
  ['the help index', [], (page) => openHelp(page)],
]

for (const [route, codes, open] of FOOTER_ROUTES) {
  test(`${route} shows the version footer with What's new and Help links`, async ({
    page,
    diagnostics,
  }) => {
    diagnostics.expect(codes)
    await open(page)
    const footer = footerOf(page)
    await expect(footer).toHaveCount(1)
    await expect(footer).toContainText(`AI Enabler ${PACKAGE_VERSION}`)
    await expect(footer.getByRole('link', { name: "What's new" })).toHaveAttribute(
      'href',
      '#/help/whats-new',
    )
    await expect(footer.getByRole('link', { name: 'Help' })).toHaveAttribute('href', '#/help')
  })
}

// Layout boxes are fractional, so touching edges may differ by up to one pixel.
const SUBPIXEL_TOLERANCE = 1

test('the project footer sits below the canvas and does not cover it', async ({ page }) => {
  await openStarterView(page)
  const canvas = await page.getByRole('main', { name: 'Value stream map' }).boundingBox()
  const footer = await footerOf(page).boundingBox()
  expect(canvas.y + canvas.height).toBeLessThanOrEqual(footer.y + SUBPIXEL_TOLERANCE)
  expect(footer.y + footer.height).toBeLessThanOrEqual(
    page.viewportSize().height + SUBPIXEL_TOLERANCE,
  )
})

test("the footer's links open What's new and Help from the homepage", async ({ page }) => {
  await page.goto('/#/')
  await footerOf(page).getByRole('link', { name: "What's new" }).click()
  await expect(helpHeading(page, "What's new")).toBeFocused()
  await expectHash(page, '#/help/whats-new')
  await footerOf(page).getByRole('link', { name: 'Help' }).click()
  await expect(helpHeading(page, 'Help')).toBeFocused()
  await expectHash(page, '#/help')
})

const CHANGELOG_PATH = path.join(import.meta.dirname, '..', 'CHANGELOG.md')
// AC11 reads its expectations from CHANGELOG.md itself, so cutting a release never breaks it.
const CHANGELOG_RELEASES = parseChangelog(readFileSync(CHANGELOG_PATH, 'utf8'))

// The release's own `section` on the What's new page, found by its version label.
const releaseSection = (page, version) =>
  page
    .getByRole('main')
    .locator('section.whats-new__release')
    .filter({ has: page.getByRole('heading', { level: 2, name: version, exact: true }) })

test("What's new lists every CHANGELOG.md version, newest first", async ({ page }) => {
  await openStarterView(page)
  await footerOf(page).getByRole('link', { name: "What's new" }).click()
  await expect(helpHeading(page, "What's new")).toBeFocused()
  await expect(page).toHaveTitle("What's new · Help · AI Enabler")
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(
    CHANGELOG_RELEASES.map(({ version }) => version),
  )
})

test("What's new shows each version's sections and items from CHANGELOG.md", async ({ page }) => {
  await openHelp(page, HELP_SLUG.WHATS_NEW)
  for (const { version, sections } of CHANGELOG_RELEASES) {
    await test.step(version, async () => {
      // The page shows only sections with items.
      const shownSections = sections.filter(({ items }) => items.length > 0)
      const section = releaseSection(page, version)
      await expect(section.getByRole('heading', { level: 3 })).toHaveText(
        shownSections.map(({ heading }) => heading),
      )
      // Each bullet reads as its parts joined, a code span's text included.
      await expect(section.getByRole('listitem')).toHaveText(
        shownSections.flatMap(({ items }) =>
          items.map((parts) => parts.map(({ text, code }) => text ?? code).join('')),
        ),
      )
    })
  }
})

// AC21 (Definition of Done): this branch's own changelog entry. Moving it under a release at the
// next release cut means updating this test with it.
test("What's new shows the help section's entry under Unreleased, Added", async ({ page }) => {
  await openHelp(page, HELP_SLUG.WHATS_NEW)
  const added = releaseSection(page, 'Unreleased')
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 3, name: 'Added', exact: true }) })
  await expect(added.getByRole('listitem').filter({ hasText: /help/i })).not.toHaveCount(0)
})

test('the project footer links ask before leaving after a failed save', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await deleteStepWithWritesRefused(page)
  await footerOf(page).getByRole('link', { name: "What's new" }).click()
  await expect(confirmDialog(page)).toHaveAccessibleName('Leave without saving?')
  await confirmDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
  await footerOf(page).getByRole('link', { name: 'Help' }).click()
  await expect(confirmDialog(page)).toHaveAccessibleName('Leave without saving?')
})
