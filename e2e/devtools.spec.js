import { test, expect } from './fixtures.js'
import { COPY_LABEL } from '../src/flow/diagnostics/copyDiagnostics.js'
import { HELP_SLUG } from '../src/shell/help/pages.js'
import { PACKAGE_VERSION } from './console.js'
import { helpHeading, helpPagesNav, openHelp } from './help.js'
import { asUpload, chooseFile, importStatus, openStarterProject } from './views.js'

// Runs in the "chromium" project, against the dev server, where `window.aie` exists.

test.describe('window.aie in a dev build', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  test('holds the app version and the text Copy diagnostics gives, and is frozen', async ({
    page,
    diagnostics,
  }) => {
    diagnostics.expect(['FILE_NOT_JSON'])
    await openStarterProject(page)
    await chooseFile(page, asUpload('this is not json'))
    await expect(importStatus(page)).toContainText('This file is not valid JSON.')
    // A hash change, so the page load and its one record stay.
    await openHelp(page, HELP_SLUG.REPORT_A_PROBLEM)
    await page.getByRole('button', { name: COPY_LABEL, exact: true }).click()
    await expect(page.locator('.report__status')).toHaveText('Copied 1 diagnostic')

    const copied = await page.evaluate(() => navigator.clipboard.readText())
    const aie = await page.evaluate(() => ({
      version: window.aie.version,
      diagnostics: window.aie.diagnostics(),
      isFrozen: Object.isFrozen(window.aie),
    }))

    expect(aie.version).toBe(PACKAGE_VERSION)
    expect(aie.diagnostics).toBe(copied)
    expect(aie.diagnostics.split('\n')).toHaveLength(2)
    expect(aie.isFrozen).toBe(true)
  })

  test('assigning to window.aie, or a member of it, throws', async ({ page }) => {
    await openStarterProject(page)

    const thrown = await page.evaluate(() => {
      'use strict'
      const attempt = (assign) => {
        try {
          assign()
          return null
        } catch (error) {
          return error.name
        }
      }
      return [
        attempt(() => (window.aie = {})),
        attempt(() => (window.aie.version = 'other')),
        attempt(() => (window.aie.diagnostics = () => '')),
      ]
    })

    expect(thrown).toEqual(['TypeError', 'TypeError', 'TypeError'])
  })
})

const DEVTOOLS_COMMAND = 'claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest'
const DEVTOOLS_COPY_LABEL = 'Copy Chrome DevTools command'

test.describe('the DevTools help page', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  test('shows the command with a Copy button that copies it', async ({ page }) => {
    await openHelp(page, HELP_SLUG.DEVTOOLS)
    await expect(helpHeading(page, 'DevTools access')).toBeVisible()
    await expect(page.locator('code', { hasText: DEVTOOLS_COMMAND })).toHaveText(DEVTOOLS_COMMAND)
    await page.getByRole('button', { name: DEVTOOLS_COPY_LABEL, exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Copied' })).toHaveCount(1)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(DEVTOOLS_COMMAND)
  })

  test('says what the agent needs and how to filter the records', async ({ page }) => {
    await openHelp(page, HELP_SLUG.DEVTOOLS)
    const body = page.getByRole('main')
    await expect(body).toContainText('You need Chrome.')
    await expect(body).toContainText("The app's tab must stay open")
    await expect(body).toContainText('Records are cleared when the tab reloads.')
    await expect(body).toContainText('The published app writes these records too.')
    await expect(body).toContainText('never map content')
    const steps = body.locator('ol')
    await expect(steps.locator('li').first()).toHaveText(
      'Open the app in Chrome and reproduce the problem.',
    )
    await expect(steps.locator('code', { hasText: '"source":"aie"' })).toBeVisible()
    await expect(steps.locator('code', { hasText: 'get_repair_guide' })).toBeVisible()
    await expect(body).toContainText('window.aie')
    await expect(body).toContainText('published app has no window.aie')
  })

  test('links to the problems index and to AI tools and skills', async ({ page }) => {
    await openHelp(page, HELP_SLUG.DEVTOOLS)
    const body = page.getByRole('main')
    await expect(body.getByRole('link', { name: 'Problems' })).toHaveAttribute(
      'href',
      '#/help/problems',
    )
    const aiTools = body.getByRole('link', { name: 'AI tools and skills' })
    await expect(aiTools).toHaveAttribute('href', '#/help/ai-tools')
    await aiTools.click()
    await expect(helpHeading(page, 'AI tools and skills')).toBeFocused()
  })
})

test("the help index and the pages list show DevTools after Problems, then Privacy, then What's new", async ({
  page,
}) => {
  const order = ['Problems', 'DevTools access', 'Privacy', "What's new"]
  await openHelp(page)
  const index = page.getByRole('main').getByRole('link')
  expect((await index.allTextContents()).filter((title) => order.includes(title))).toEqual(order)
  await openHelp(page, HELP_SLUG.DEVTOOLS)
  const nav = await helpPagesNav(page).getByRole('link').allTextContents()
  const at = order.map((title) => nav.indexOf(title))
  expect(at).toEqual(order.map((_, offset) => at[0] + offset))
  expect(at[0]).toBeGreaterThan(-1)
})
