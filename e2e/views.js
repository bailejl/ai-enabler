import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect } from '@playwright/test'
import { CURRENT_SCHEMA_VERSION } from '../src/flow/schema/version.js'
import { STEP_TYPE } from '../src/flow/step.js'
import { DEV_COMMAND_EVENT, DEV_COMMAND_READY_ATTRIBUTE } from '../src/shell/devCommand.js'
import { cards } from './canvas.js'
import { seedProjects } from './store.js'
import { serializeProjectFile, withContentHash } from '../src/flow/projectFile.js'

const FIXTURES_DIR = path.join(import.meta.dirname, 'fixtures')

export const STARTER_STEP_COUNT = 6
export const EMPTY_MAP_MESSAGE = 'This map has no steps yet. Import a project file to fill it.'

export const fixturePath = (name) => path.join(FIXTURES_DIR, name)
export const readFixture = (name) => JSON.parse(readFileSync(fixturePath(name), 'utf8'))

export const EXPORT_BUTTON_NAME = 'Export project (JSON)'

// The project view's Help navigation: each link's name, which is also its page's heading, and where
// it goes.
export const HELP_MENU_LINKS = [
  { link: 'Help', hash: '#/help' },
  { link: 'The map', hash: '#/help/map' },
  { link: 'VSM primer', hash: '#/help/vsm-primer' },
  { link: 'Glossary', hash: '#/help/glossary' },
  { link: 'AI tools and skills', hash: '#/help/ai-tools' },
  { link: 'Report a problem', hash: '#/help/report-a-problem' },
]

export const metricRegion = (page) => page.getByRole('region', { name: 'Metrics' })
export const importStatus = (page) => page.getByRole('region', { name: 'Import status' })
export const confirmDialog = (page) => page.getByRole('dialog')

// The six starter steps as a saved project, seeded into the browser store for tests that start
// from a full map.
export const STARTER_FIXTURE = 'starter.ai-enabler.json'
export const STARTER_ID = 'starter'
export const STARTER_MODIFIED_AT = '2026-11-22T10:00:00.000Z'

/** The record that seeds `fixture` as a saved project: `{ id, name, modifiedAt, text }`. */
export const fixtureRecord = (fixture, modifiedAt = STARTER_MODIFIED_AT) => {
  const text = readFileSync(fixturePath(fixture), 'utf8')
  const { id, name } = JSON.parse(text).project
  return { id, name, modifiedAt, text }
}

/** A project file without its contentHash. */
export const withoutHash = (file) =>
  Object.fromEntries(Object.entries(file).filter(([key]) => key !== 'contentHash'))

/**
 * The starter fixture saved as project `id` (and `name`, if given), its hash recomputed so it reads
 * as unedited. With a `type` it is a current-schema file and index entry of that type; without,
 * it is the file as saved before project types, with no type anywhere.
 */
export const starterRecordAs = async (
  id,
  { name, modifiedAt = STARTER_MODIFIED_AT, type } = {},
) => {
  const file = JSON.parse(fixtureRecord(STARTER_FIXTURE).text)
  const rest = withoutHash(file)
  const project = { id, name: name ?? rest.project.name, ...(type && { type }) }
  const schemaVersion = type ? CURRENT_SCHEMA_VERSION : rest.schemaVersion
  const moved = await withContentHash({ ...rest, schemaVersion, project })
  return {
    id,
    name: moved.project.name,
    modifiedAt,
    ...(type && { type }),
    text: serializeProjectFile(moved),
  }
}

/**
 * Seeds the starter project, under `id`, and opens its link. `base` is the app's path: `/` on the
 * dev server, the Pages base on the preview.
 */
export const openStarterProject = async (page, { base = '/', id = STARTER_ID } = {}) => {
  await page.goto(`${base}#/`)
  await seedProjects(page, [
    id === STARTER_ID ? fixtureRecord(STARTER_FIXTURE) : await starterRecordAs(id),
  ])
  await page.goto(`${base}#/projects/${encodeURIComponent(id)}`)
}

// Opening a project focuses the map's heading, which scrolls the header out of view when the
// header is tall or the screen is short. Waits for that focus, then brings the header back.
export const revealHeader = async (page) => {
  await expect(
    page.getByRole('heading', { level: 1, name: 'ai-enabler value stream map' }),
  ).toBeFocused()
  await page.getByRole('banner').scrollIntoViewIfNeeded()
}

export const openStarterView = async (page) => {
  await openStarterProject(page)
  await expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
}

export const chooseFile = (page, file) => page.locator('input[type="file"]').setInputFiles(file)

// A file chosen from memory: JSON text as given, or any other value written as JSON.
export const asUpload = (value) => ({
  name: 'chosen.json',
  mimeType: 'application/json',
  buffer: Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)),
})

// The import question for `incomingName` replacing the open project, the starter by default.
export const replaceQuestion = (incomingName, currentName = 'Untitled Project') =>
  `Replace ${currentName} with ${incomingName}?`

// Chooses the file, checks the dialog asks `question`, confirms, and waits for the dialog to go.
export const importAndConfirm = async (page, file, question) => {
  await chooseFile(page, file)
  await expect(confirmDialog(page)).toHaveAccessibleName(question)
  await confirmDialog(page).getByRole('button', { name: 'Replace map' }).click()
  await expect(confirmDialog(page)).toHaveCount(0)
}

// A step with both a queue and a batch badge joins the fixture's Watch-rated, rounded step.
const BADGED_STEP = {
  id: 'badged',
  type: STEP_TYPE,
  position: { x: 400, y: 100 },
  data: { label: 'Badged', pt: 60, lt: 120, ca: 100, queue: 3, batch: 4 },
}

export const openBadgesView = async (page) => {
  await openStarterView(page)
  const fixture = readFixture('badges-and-rounding.json')
  const nodes = [...fixture.nodes, BADGED_STEP]
  await importAndConfirm(page, asUpload({ ...fixture, nodes }), replaceQuestion('Badge Check'))
}

// Waits for the map to draw first: counting before the project opens would delete nothing.
export const deleteAllSteps = async (page) => {
  await expect(cards(page).first()).toBeVisible()
  for (let remaining = await cards(page).count(); remaining > 0; remaining -= 1) {
    await cards(page).first().click()
    await page.keyboard.press('Backspace')
    await expect(cards(page)).toHaveCount(remaining - 1)
  }
}

// Waits for a dev-only hook's listener, which attaches in an effect after the first paint.
export const waitForDevHook = (page, readyAttribute) =>
  page.locator(`html[${readyAttribute}]`).waitFor({ state: 'attached' })

// Sends `commands` as one canvas edit through the dev-only command event (dev server only).
export const sendEdit = async (page, commands) => {
  await waitForDevHook(page, DEV_COMMAND_READY_ATTRIBUTE)
  await page.evaluate(
    ([eventName, detail]) => window.dispatchEvent(new CustomEvent(eventName, { detail })),
    [DEV_COMMAND_EVENT, { commands }],
  )
}

// The page of the route shown: the project shell, the homepage or a page with no map.
export const appShell = (page) => page.locator('[data-route]')
const currentHash = (page) => page.evaluate(() => window.location.hash)
// Polls, because the app rewrites a non-canonical hash in an effect after the first render.
export const expectHash = (page, hash) => expect.poll(() => currentHash(page)).toBe(hash)
export const expectStarterSteps = (page) => expect(cards(page)).toHaveCount(STARTER_STEP_COUNT)
export const expectRoute = (page, name) =>
  expect(appShell(page)).toHaveAttribute('data-route', name)

export const readDownloadedJson = async (download) => {
  const stream = await download.createReadStream()
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

// Clicks Export and returns the downloaded project file, parsed.
export const exportProjectFile = async (page) => {
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: EXPORT_BUTTON_NAME }).click()
  return readDownloadedJson(await downloadPromise)
}
