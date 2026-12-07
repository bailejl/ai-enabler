import { test, expect } from './fixtures.js'
import {
  LOCAL_SERVER_COMMAND,
  MARKETPLACE_COMMAND,
  PLUGIN_INSTALL_COMMAND,
} from '../src/shell/help/commands.js'
import { HELP_PAGES, HELP_SLUG } from '../src/shell/help/pages.js'
import { SKILLS } from '../src/shell/help/skills.js'
import { expectPagePhrases, openHelp } from './help.js'
import { seedProjects } from './store.js'
import { STARTER_FIXTURE, fixtureRecord } from './views.js'

// The key phrases of each feature page: one row of the plan's Slice 3 Examples table each. A row
// names a page by its title and two phrases the page must show. The Projects rows on saving and on
// the homepage actions are checked by their own tests below.
const FEATURE_PHRASES = [
  ['The map', 'Drag a step', 'minimap'],
  ['Connect and delete', "Connections can't form a loop", 'Backspace or Delete'],
  ['Metrics', 'Flow efficiency', 'Total PT ÷ total LT'],
  ['Import and export', 'asks before replacing a map', 'changed outside AI Enabler'],
  ['Links', 'survive a refresh', 'opens only in the browser that holds it'],
  ['When something goes wrong', 'Something went wrong', 'no map or project content'],
  ['Projects', 'Project type', "can't change later"],
  ['Projects', 'Duplicate as office', 'Duplicate as software'],
]

const slugOf = (title) => HELP_PAGES.find((entry) => entry.title === title).slug

// One page load per feature page, with every row for that page checked on it.
const phrasesByTitle = Map.groupBy(FEATURE_PHRASES, ([title]) => title)

test('each feature help page shows its key phrases', async ({ page }) => {
  for (const [title, rows] of phrasesByTitle) {
    await test.step(title, () =>
      expectPagePhrases(
        page,
        slugOf(title),
        rows.flatMap(([, first, second]) => [first, second]),
      ),
    )
  }
})

// AC12: R4's problems panel is on main, so the page covers it.
test('Troubleshooting covers the problems panel', async ({ page }) => {
  await expectPagePhrases(page, slugOf('When something goes wrong'), [
    'Problems are listed with what to do about each',
  ])
})

test('Projects help says how saving works', async ({ page }) => {
  await openHelp(page, HELP_SLUG.PROJECTS)
  const body = page.getByRole('main')
  await expect(body).toContainText(
    'Projects save automatically in this browser after every change.',
  )
  await expect(body).toContainText(
    'With one project open in two tabs, a tab that falls behind asks you to reload before it saves again.',
  )
  await expect(body).toContainText(
    "Clearing this site's data deletes its projects. Export to keep a copy.",
  )
})

test('the Projects page names the actions the homepage shows', async ({ page }) => {
  const record = fixtureRecord(STARTER_FIXTURE)
  await page.goto('/#/')
  await seedProjects(page, [record])
  await page.reload()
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
  await expectPagePhrases(page, HELP_SLUG.PROJECTS, [
    'New project',
    'Import project',
    'Sort by',
    'Last modified',
    'More actions',
    ...actions,
  ])
})

const COPIED_TEXT = 'Copied'
const FAILED_TEXT = 'Copy failed. Select the command and copy it.'

const copyButton = (page, name) => page.getByRole('button', { name, exact: true })
// The command's block: its `code`, its Copy button and the outcome beside it.
const copyBlock = (page, name) => page.locator('.copy').filter({ has: copyButton(page, name) })
// The view's live region, found by the text it holds.
const announced = (page, text) => page.getByRole('status').filter({ hasText: text })
const selectedText = (page) => page.evaluate(() => window.getSelection().toString())

test.describe('Copy buttons', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

  const COPY_CASES = [
    ['Copy marketplace command', MARKETPLACE_COMMAND],
    ['Copy plugin install command', PLUGIN_INSTALL_COMMAND],
    ['Copy local server command', LOCAL_SERVER_COMMAND],
  ]

  for (const [button, command] of COPY_CASES) {
    test(`${button} copies exactly "${command}"`, async ({ page }) => {
      await openHelp(page, HELP_SLUG.AI_TOOLS)
      await expect(page.locator('code', { hasText: command })).toHaveText(command)
      await copyButton(page, button).click()
      await expect(copyBlock(page, button)).toContainText(COPIED_TEXT)
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(command)
      await expect(copyBlock(page, button)).not.toContainText('Copy failed')
      await expect(announced(page, COPIED_TEXT)).toHaveCount(1)
    })
  }
})

const FAILING_CLIPBOARDS = [
  [
    'refuses clipboard writes',
    () => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('denied'))
    },
  ],
  [
    'has no clipboard API',
    () => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    },
  ],
]

for (const [clipboardFault, breakClipboard] of FAILING_CLIPBOARDS) {
  test(`a failed copy selects the command when the browser ${clipboardFault}`, async ({ page }) => {
    await page.addInitScript(breakClipboard)
    await openHelp(page, HELP_SLUG.AI_TOOLS)
    expect(await selectedText(page)).toBe('')
    await copyButton(page, 'Copy plugin install command').click()
    await expect(copyBlock(page, 'Copy plugin install command')).toContainText(FAILED_TEXT)
    await expect(copyBlock(page, 'Copy plugin install command')).not.toContainText(COPIED_TEXT)
    await expect(announced(page, FAILED_TEXT)).toHaveCount(1)
    expect(await selectedText(page)).toBe(PLUGIN_INSTALL_COMMAND)
  })
}

test('a slow failed copy never replaces the outcome of a later press that worked', async ({
  page,
}) => {
  // The first write stays pending until the second one has answered, then is rejected, however far
  // apart the two presses are. The flag is set one task after the rejection: every promise job
  // the rejection starts, the app's answer to the first press included, has run by then.
  await page.addInitScript(() => {
    const first = {}
    navigator.clipboard.writeText = () => {
      if (!first.reject) return new Promise((resolve, reject) => Object.assign(first, { reject }))
      setTimeout(() => {
        first.reject(new Error('slow'))
        setTimeout(() => {
          window.slowWriteRejected = true
        })
      })
      return Promise.resolve()
    }
  })
  await openHelp(page, HELP_SLUG.AI_TOOLS)
  const button = copyButton(page, 'Copy plugin install command')
  await button.click()
  await button.click()
  await expect(copyBlock(page, 'Copy plugin install command')).toContainText(COPIED_TEXT)
  await page.waitForFunction(() => window.slowWriteRejected === true)
  // A failed answer selects the command in the same step that sets its outcome, before any render,
  // so an empty selection shows the first press's answer was ignored.
  expect(await selectedText(page)).toBe('')
  await expect(copyBlock(page, 'Copy plugin install command')).toContainText(COPIED_TEXT)
  await expect(announced(page, FAILED_TEXT)).toHaveCount(0)
})

test('AI tools and skills shows each skill, the install steps and the files', async ({ page }) => {
  await expectPagePhrases(page, HELP_SLUG.AI_TOOLS, [
    './projects/',
    'llms.txt',
    'AGENTS.md',
    ...SKILLS.flatMap(({ name, purpose, examplePrompt }) => [name, purpose, examplePrompt]),
  ])
  await expect(page.getByRole('main').getByRole('heading', { level: 3 })).toHaveText(
    SKILLS.map(({ name }) => name),
  )
})

// AC12: D2's repair guides are on main, so the page names the tool.
test('AI tools and skills names the repair guide', async ({ page }) => {
  await expectPagePhrases(page, HELP_SLUG.AI_TOOLS, [
    'get_repair_guide',
    'repair guide for any problem code',
  ])
})

const PRIMER_HEADINGS = [
  'Value stream or process flow',
  'Percent complete and accurate',
  'Units',
  'Ranges',
]

// A primer section: the `section` holding the h2 named `heading`.
const primerSection = (page, heading) =>
  page.getByRole('main').locator('section', {
    has: page.getByRole('heading', { level: 2, name: heading, exact: true }),
  })

test('the VSM primer has its four sections and the one-value line under Ranges', async ({
  page,
}) => {
  await openHelp(page, slugOf('VSM primer'))
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(
    PRIMER_HEADINGS,
  )
  await expect(primerSection(page, 'Ranges')).toContainText(
    'The app takes one value per field today.',
  )
})

test('the VSM primer states the working-time units under Units', async ({ page }) => {
  await openHelp(page, slugOf('VSM primer'))
  const units = primerSection(page, 'Units')
  for (const phrase of ['whole minutes of working time', '8 hours', '5 days', '4 weeks']) {
    await expect(units).toContainText(phrase)
  }
})
