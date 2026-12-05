import { test, expect } from './fixtures.js'
import { HELP_PAGES } from '../src/shell/help/pages.js'
import { openHelp, pagePhrases } from './help.js'
import { seedProjects } from './store.js'
import { STARTER_FIXTURE, fixtureRecord } from './views.js'

// The key phrases of each feature page: one row of the plan's Slice 3 Examples table each. A row
// names a page by its title and two phrases the page must show.
const FEATURE_PHRASES = [
  ['Projects', 'saved automatically in this browser', 'the last change wins'],
  ['Projects', "Clearing this site's data deletes its projects", 'Replace from file'],
  ['Projects', 'New project', 'Import project'],
  ['Projects', 'Rename', 'Duplicate'],
  ['Projects', 'Delete', 'Export'],
  ['The map', 'Drag a step', 'minimap'],
  ['Connect and delete', "Connections can't form a loop", 'Backspace or Delete'],
  ['Metrics', 'Flow efficiency', 'Total PT ÷ total LT'],
]

const slugOf = (title) => HELP_PAGES.find((entry) => entry.title === title).slug

for (const [title, first, second] of FEATURE_PHRASES) {
  test(`${title} help page shows "${first}" and "${second}"`, async ({ page }) => {
    await pagePhrases(page, slugOf(title), [first, second])
  })
}

test('Projects help says how saving works', async ({ page }) => {
  await openHelp(page, 'projects')
  const body = page.getByRole('main')
  await expect(body).toContainText(
    'Projects save automatically in this browser after every change.',
  )
  await expect(body).toContainText('With one project open in two tabs, the last change wins.')
  await expect(body).toContainText(
    "Clearing this site's data deletes its projects. Export to keep a copy.",
  )
})

test('the Projects page names the actions the homepage shows', async ({ page }) => {
  const record = fixtureRecord(STARTER_FIXTURE)
  await page.goto('/#/')
  await seedProjects(page, [record])
  await page.goto('/#/')
  await expect(page.getByRole('button', { name: 'New project', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Import project', exact: true })).toBeVisible()
  await expect(page.getByLabel('Sort by')).toBeVisible()
  await expect(page.getByRole('option')).toHaveText(['Last modified', 'Name'])
  await page.getByRole('button', { name: `More actions for ${record.name}` }).click()
  const actions = ['Rename', 'Duplicate', 'Replace from file', 'Export', 'Delete']
  for (const action of actions) {
    await expect(
      page.locator('.projects__list > li').getByRole('button', { name: action, exact: true }),
    ).toBeVisible()
  }
  await pagePhrases(page, 'projects', [
    'New project',
    'Import project',
    'Sort by',
    'Last modified',
    'More actions',
    ...actions,
  ])
})
