import { test, expect } from './fixtures.js'
import { COPY_LABEL } from '../src/flow/diagnostics/copyDiagnostics.js'
import { HELP_SLUG } from '../src/shell/help/pages.js'
import { PACKAGE_VERSION } from './console.js'
import { openHelp } from './help.js'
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
