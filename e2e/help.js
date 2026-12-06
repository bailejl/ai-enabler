// Helpers for the help section's e2e specs. The registry loops read `src/shell/help/pages.js`, so
// a page is covered by every loop as soon as it is registered.

import { expect, test } from './fixtures.js'
import { HELP_PAGES } from '../src/shell/help/pages.js'
import { cards } from './canvas.js'
import { FILES_STORE, abortFileWrites, seedProjects } from './store.js'
import { STARTER_FIXTURE, STARTER_ID, STARTER_STEP_COUNT, fixtureRecord } from './views.js'

export const helpPagesNav = (page) => page.getByRole('navigation', { name: 'Help pages' })
export const helpHeading = (page, name) => page.getByRole('heading', { level: 1, name })
const helpHash = (slug) => (slug ? `#/help/${slug}` : '#/help')

/** Opens the help index, or the page `slug`, and waits for its heading. */
export const openHelp = async (page, slug) => {
  await page.goto(`/${helpHash(slug)}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

/**
 * Registers one test, `<name>: every registry page`, that runs `run` for each registry page as its
 * own step. `run` gets the test's page and the registry entry, and opens the page itself.
 */
// Each page gets the default per-test budget, so a longer registry never runs out of time.
const PER_PAGE_TIMEOUT_MS = 30_000

export const forEachHelpPage = (name, run) => {
  test(`${name}: every registry page`, async ({ page }) => {
    test.setTimeout(HELP_PAGES.length * PER_PAGE_TIMEOUT_MS)
    for (const entry of HELP_PAGES) {
      await test.step(entry.title, () => run(page, entry))
    }
  })
}

/** Opens help page `slug` and checks its body shows every phrase. */
export const expectPagePhrases = async (page, slug, phrases) => {
  await openHelp(page, slug)
  for (const phrase of phrases) await expect(page.getByRole('main')).toContainText(phrase)
}

/**
 * Opens the starter project with file writes refused, runs `change` (an edit the app then fails to
 * save) and waits for the failed save to show.
 */
export const openStarterWithWritesRefused = async (page, change) => {
  await page.addInitScript(abortFileWrites, FILES_STORE)
  await page.goto('/#/')
  await page.evaluate(() => {
    window.allowFileWrites = true
  })
  await seedProjects(page, [fixtureRecord(STARTER_FIXTURE)])
  await page.evaluate(() => {
    window.allowFileWrites = false
  })
  await page.goto(`/#/projects/${STARTER_ID}`)
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
  await change(page)
  await expect(page.getByRole('region', { name: 'Storage problems' })).toBeVisible()
}
