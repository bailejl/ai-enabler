// Helpers for the help section's e2e specs. The registry loops read `src/shell/help/pages.js`, so
// a page is covered by every loop as soon as it is registered.

import { expect, test } from './fixtures.js'
import { HELP_PAGES } from '../src/shell/help/pages.js'

// What merged before this branch (the Step 1.1 record in plans/help-frame.md), so tests never
// read git state. Both are on main.
export const HAS_PROBLEMS_PANEL = true
export const HAS_REPAIR_GUIDES = true

export const helpPagesNav = (page) => page.getByRole('navigation', { name: 'Help pages' })
export const helpHeading = (page, name) => page.getByRole('heading', { level: 1, name })
const helpHash = (slug) => (slug ? `#/help/${slug}` : '#/help')

/** Opens the help index, or the page `slug`, and waits for its heading. */
export const openHelp = async (page, slug) => {
  await page.goto(`/${helpHash(slug)}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

/**
 * Registers one test per registry page, named `<name>: <title>`. `run` gets the test's page and
 * the registry entry.
 */
export const forEachHelpPage = (name, run) => {
  HELP_PAGES.forEach((entry) => {
    test(`${name}: ${entry.title}`, ({ page }) => run(page, entry))
  })
}

/** Opens help page `slug` and checks its body shows every phrase. */
export const pagePhrases = async (page, slug, phrases) => {
  await openHelp(page, slug)
  for (const phrase of phrases) await expect(page.getByRole('main')).toContainText(phrase)
}
