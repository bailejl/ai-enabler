import { test, expect } from './fixtures.js'
import { scan } from './axe.js'
import { cards } from './canvas.js'
import { helpHeading, openHelp } from './help.js'
import { expectHash, openStarterProject, STARTER_STEP_COUNT } from './views.js'

const PROJECT_NAME = 'Untitled Project'
const LONG_PROJECT_NAME_LENGTH = 100

const expectStarterViewAccessible = async (page) => {
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
  expect(await scan(page)).toEqual([])
}

test('the header shows the mark, the brand, a divider, and the project name', async ({ page }) => {
  await openStarterProject(page)
  const header = page.getByRole('banner')
  await expect(header.locator('svg.header__mark')).toBeVisible()
  await expect(header.getByText('AI Enabler', { exact: true })).toBeVisible()
  await expect(header.getByRole('separator')).toBeVisible()
  const projectName = header.getByText(PROJECT_NAME, { exact: true })
  await expect(projectName).toBeVisible()
  await expect(projectName).toHaveAttribute('title', PROJECT_NAME)
})

test('the document title names the project and the app', async ({ page }) => {
  await openStarterProject(page)
  await expect(page).toHaveTitle('Untitled Project · AI Enabler')
})

test('the page has banner, Help navigation, and Value stream map landmarks', async ({ page }) => {
  await openStarterProject(page)
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Help' })).toBeAttached()
  await expect(page.getByRole('main', { name: 'Value stream map' })).toBeVisible()
})

test('a long project name truncates without hiding the brand', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 })
  await openStarterProject(page)
  const projectName = page.locator('.header__project')
  await projectName.evaluate((element, length) => {
    element.textContent = 'W'.repeat(length)
  }, LONG_PROJECT_NAME_LENGTH)
  const isTruncated = await projectName.evaluate((e) => e.scrollWidth > e.clientWidth)
  expect(isTruncated).toBe(true)
  await expect(page.getByText('AI Enabler', { exact: true })).toBeVisible()
})

test('the default view has no accessibility violations', async ({ page }) => {
  await openStarterProject(page)
  await expectStarterViewAccessible(page)
})

const REQUIRED_TERMS = [
  ['Step', 'A stage of the value stream, shown as a card on the canvas'],
  ['PT (process time)', 'Actual work time spent on an item at a step'],
  [
    'LT (lead time)',
    'Elapsed time an item spends at a step, from arrival to departure, including waiting',
  ],
  [
    '%C&A (percent complete and accurate)',
    "Share of a step's output that needs no rework downstream",
  ],
  ['Queue', 'Number of items waiting at a step'],
  ['Batch size', 'Number of items a step processes together'],
  ['Flow efficiency', 'Total PT ÷ total LT'],
  [
    'First pass yield',
    "Product of all steps' %C&A: the share of items that pass the whole stream without rework",
  ],
  ['Total queue', 'Sum of the queues of all steps'],
  ['Avg process time', 'Total PT ÷ number of steps'],
  ['Working day (d)', '8 hours, used for all duration display'],
  ['Project', 'A named value stream map with an internal id'],
  ['On target', 'The metric meets its goal. No action is needed'],
  ['Watch', 'The metric is below its goal but not yet a problem'],
  ['Needs attention', 'The metric is far from its goal and needs action'],
]

const helpNav = (page) => page.getByRole('navigation', { name: 'Help' })

const MENU_LINKS = [
  { link: 'Help', heading: 'Help', hash: '#/help' },
  { link: 'The map', heading: 'The map', hash: '#/help/map' },
  { link: 'VSM primer', heading: 'VSM primer', hash: '#/help/vsm-primer' },
  { link: 'Glossary', heading: 'Glossary', hash: '#/help/glossary' },
  { link: 'AI tools and skills', heading: 'AI tools and skills', hash: '#/help/ai-tools' },
]

test('the help menu has exactly five links and no collapsible sections', async ({ page }) => {
  await openStarterProject(page)
  const nav = helpNav(page)
  await expect(nav.getByRole('link')).toHaveText(MENU_LINKS.map(({ link }) => link))
  await expect(nav.locator('button, details, summary')).toHaveCount(0)
})

for (const { link, heading, hash } of MENU_LINKS) {
  test(`the help menu link ${link} opens its help page with focus on its heading`, async ({
    page,
  }) => {
    await openStarterProject(page)
    await helpNav(page).getByRole('link', { name: link, exact: true }).click()
    await expect(helpHeading(page, heading)).toBeFocused()
    await expectHash(page, hash)
  })
}

test.describe('the glossary page', () => {
  test.beforeEach(async ({ page }) => {
    await openHelp(page, 'glossary')
  })

  test('has exactly the required entries', async ({ page }) => {
    await expect(page.locator('dt')).toHaveCount(REQUIRED_TERMS.length)
  })

  for (const [term, definition] of REQUIRED_TERMS) {
    test(`defines ${term}`, async ({ page }) => {
      const entry = page.locator('dl > div').filter({ has: page.getByText(term, { exact: true }) })
      await expect(entry.locator('dd')).toBeVisible()
      await expect(entry.locator('dd')).toHaveText(definition)
    })
  }
})
