import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect } from './fixtures.js'
import { scan } from './axe.js'
import { HELP_PAGES, HELP_SLUG, helpPage } from '../src/shell/help/pages.js'
import { skillByName } from '../src/shell/help/skills.js'
import { helpHeading, openHelp, openStarterWithWritesRefused } from './help.js'
import { STARTER_STEP_COUNT, confirmDialog, openStarterView } from './views.js'
import { cardByTitle, cards } from './canvas.js'

const WORKS_WITH = 'Works with'
const NARROW_VIEWPORT = { width: 320, height: 640 }
const PLUGIN_DIR = path.join(import.meta.dirname, '..', 'plugin')
const SKILL_NAME_PATTERN = /aie-[a-z-]+/g
const PLUGIN_INSTALL_NAME = 'aie@ai-enabler'

const titleOf = (slug) => helpPage(slug).title
const sectionOf = (page) => page.getByRole('region', { name: WORKS_WITH })
const chipsOf = (page) => page.getByRole('banner').getByRole('group', { name: WORKS_WITH })
const chipOf = (page, skill) =>
  chipsOf(page).getByRole('link', { name: `${WORKS_WITH} ${skill}: help`, exact: true })

const PAGES_WITH_SKILLS = [
  ['The map', HELP_SLUG.MAP, ['aie-guide', 'aie-review']],
  ['Metrics', HELP_SLUG.METRICS, ['aie-review']],
  ['Import and export', HELP_SLUG.IMPORT_EXPORT, ['aie-guide']],
]
const PAGES_WITHOUT_SKILLS = HELP_PAGES.filter(({ skills }) => skills.length === 0).map(
  ({ slug }) => slug,
)

for (const [title, slug, skills] of PAGES_WITH_SKILLS) {
  test(`${title} help page says which skills work with it`, async ({ page }) => {
    await openHelp(page, slug)
    const section = sectionOf(page)
    await expect(section.getByRole('heading', { level: 2, name: WORKS_WITH })).toBeVisible()
    await expect(section.getByRole('listitem')).toHaveCount(skills.length)
    for (const name of skills) {
      const item = section.getByRole('listitem').filter({ hasText: name })
      await expect(item).toContainText(skillByName(name).purpose)
    }
    const install = section.getByRole('link', { name: 'install steps' })
    await expect(install).toHaveAttribute('href', '#/help/ai-tools')
    await install.click()
    await expect(helpHeading(page, titleOf(HELP_SLUG.AI_TOOLS))).toBeFocused()
  })
}

for (const slug of PAGES_WITHOUT_SKILLS) {
  test(`${titleOf(slug)} help page has no Works with section`, async ({ page }) => {
    await openHelp(page, slug)
    await expect(sectionOf(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: WORKS_WITH })).toHaveCount(0)
  })
}

test('the project header has a Works with group with a link per skill to the map help', async ({
  page,
}) => {
  await openStarterView(page)
  const mapSkills = helpPage(HELP_SLUG.MAP).skills
  await expect(chipsOf(page).getByRole('link')).toHaveCount(mapSkills.length)
  for (const skill of mapSkills) {
    await expect(chipOf(page, skill)).toHaveText(skill)
    await expect(chipOf(page, skill)).toHaveAttribute('href', '#/help/map')
  }
})

test('the Works with group follows Export in the header', async ({ page }) => {
  await openStarterView(page)
  const exportBox = await page
    .getByRole('button', { name: 'Export project (JSON)', exact: true })
    .boundingBox()
  const groupBox = await chipsOf(page).boundingBox()
  const isAfterExport =
    groupBox.y > exportBox.y + exportBox.height || groupBox.x >= exportBox.x + exportBox.width
  expect(isAfterExport).toBe(true)
})

test('following a header chip opens the map help with focus on its heading', async ({ page }) => {
  await openStarterView(page)
  await chipOf(page, 'aie-review').click()
  await expect(helpHeading(page, titleOf(HELP_SLUG.MAP))).toBeFocused()
  await expect(page).toHaveURL(/#\/help\/map$/)
})

test('a header chip after a failed save asks first, and Stay keeps the project', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_WRITE_FAILED'])
  await openStarterWithWritesRefused(page, async () => {
    await cardByTitle(page, 'Idea').click()
    await page.keyboard.press('Backspace')
  })
  await chipOf(page, 'aie-guide').click()
  await expect(confirmDialog(page)).toHaveAccessibleName('Leave without saving?')
  await confirmDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(confirmDialog(page)).toHaveCount(0)
  await expect(helpHeading(page, titleOf(HELP_SLUG.MAP))).toHaveCount(0)
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT - 1)
})

test('there are no chips on the homepage or the help index', async ({ page }) => {
  await page.goto('/#/')
  await expect(page.getByRole('heading', { level: 1, name: 'AI Enabler' })).toBeVisible()
  await expect(page.getByRole('group', { name: WORKS_WITH })).toHaveCount(0)
  await openHelp(page)
  await expect(page.getByRole('group', { name: WORKS_WITH })).toHaveCount(0)
})

test('the project route with chips and footer has no axe violations', async ({ page }) => {
  await openStarterView(page)
  await expect(chipsOf(page)).toBeVisible()
  await expect(page.getByRole('contentinfo')).toBeVisible()
  expect(await scan(page)).toEqual([])
})

// About 15% wider text than the default font, more than the gap between macOS and Linux fonts.
const WIDER_TEXT = '0.15em'

const expectHeaderInViewport = async (page) => {
  // On a short screen opening the project focuses the map, which can scroll the header away.
  await page.getByRole('banner').scrollIntoViewIfNeeded()
  for (const skill of helpPage(HELP_SLUG.MAP).skills) {
    await expect(chipOf(page, skill)).toBeInViewport({ ratio: 1 })
  }
  const header = page.getByRole('banner')
  const actions = [
    header.getByRole('link', { name: 'Help', exact: true }),
    header.getByRole('button', { name: 'Import project (JSON)', exact: true }),
    header.getByRole('button', { name: 'Export project (JSON)', exact: true }),
  ]
  for (const action of actions) {
    await expect(action).toBeInViewport({ ratio: 1 })
  }
  const overflow = await page.evaluate(() => {
    const header = document.querySelector('header')
    return {
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      header: header.scrollWidth - header.clientWidth,
    }
  })
  expect(overflow).toEqual({ page: 0, header: 0 })
}

// 320 is the narrowest supported width; 640 is the first with the menu beside the map; 800 is the
// first where the header's actions can share the name's row; 1024 is a common desktop width.
for (const width of [NARROW_VIEWPORT.width, 640, 800, 1024]) {
  test.describe(`the header chips at ${width} pixels`, () => {
    test.use({ viewport: { ...NARROW_VIEWPORT, width } })

    test('wrap inside the viewport with no horizontal scroll', async ({ page }) => {
      await openStarterView(page)
      await expectHeaderInViewport(page)
    })

    // CI's Linux fonts run wider than macOS ones, so the layout must not rely on exact text widths.
    test('still fit when every header text is wider', async ({ page }) => {
      await openStarterView(page)
      await page.addStyleTag({ content: `header * { letter-spacing: ${WIDER_TEXT} }` })
      await expectHeaderInViewport(page)
    })
  })
}

const SKILL_FOLDERS = readdirSync(path.join(PLUGIN_DIR, 'skills'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
const MCP_SERVERS = Object.keys(
  JSON.parse(readFileSync(path.join(PLUGIN_DIR, '.mcp.json'), 'utf8')).mcpServers,
)

// Every `aie-*` name each help page shows, as rendered, keyed by slug.
// Pages open one at a time, in registry order.
const namesByPage = (page) =>
  HELP_PAGES.reduce(async (soFar, { slug }) => {
    const done = await soFar
    await openHelp(page, slug)
    const text = (await page.locator('body').innerText()).replaceAll(PLUGIN_INSTALL_NAME, '')
    return { ...done, [slug]: [...new Set(text.match(SKILL_NAME_PATTERN) ?? [])] }
  }, Promise.resolve({}))

test.describe('skill names on the help pages', () => {
  // The help pages are walked once, in one browser page, for both checks.
  const walked = { names: {} }
  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    walked.names = await namesByPage(page)
    await page.close()
  })

  test('every skill a help page names is a plugin skill folder or MCP server', () => {
    const allowed = new Set([...SKILL_FOLDERS, ...MCP_SERVERS])
    const unknownByPage = Object.fromEntries(
      Object.entries(walked.names).map(([slug, names]) => [
        slug,
        names.filter((name) => !allowed.has(name)),
      ]),
    )
    expect(Object.values(unknownByPage).flat()).toEqual([])
  })

  test('every plugin skill folder is named on some help page', () => {
    const named = new Set(Object.values(walked.names).flat())
    expect(SKILL_FOLDERS.length).toBeGreaterThan(0)
    expect(SKILL_FOLDERS.filter((folder) => !named.has(folder))).toEqual([])
  })
})
