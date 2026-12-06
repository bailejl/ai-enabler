import { test, expect } from './fixtures.js'
import { scan } from './axe.js'
import { cards, edges } from './canvas.js'
import {
  asUpload,
  chooseFile,
  expectHash,
  fixtureRecord,
  importStatus,
  openStarterView,
  readFixture,
  sendEdit,
} from './views.js'
import { seedProjects } from './store.js'
import { helpHeading } from './help.js'
import { problemHeading } from '../src/shell/help/problems.js'

// Runs in the "chromium" project, against the dev server, where the dev command event exists.

const THREE_STEPS = 3
const TWO_CONNECTIONS = 2

const editPanel = (page) => page.getByRole('region', { name: 'Edit problems' })
const helpLink = (panel, code) => panel.getByRole('link', { name: `Help for ${code}` })

// A valid map file whose connections are a self-connection and the same connection twice.
const selfAndDuplicateFile = () => ({
  ...readFixture('same-name.json'),
  edges: [
    { id: 'intake->intake', source: 'intake', target: 'intake' },
    { id: 'intake->review', source: 'intake', target: 'review' },
    { id: 'again', source: 'intake', target: 'review' },
  ],
})

test('a rejected import links every problem, in order, to its page', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['CONN_SELF', 'CONN_DUPLICATE'])
  await openStarterView(page)

  await chooseFile(page, asUpload(selfAndDuplicateFile()))

  const panel = importStatus(page)
  await expect(panel.getByRole('listitem')).toHaveCount(2)
  const links = panel.getByRole('link')
  await expect(links).toHaveCount(2)
  await expect(links.nth(0)).toHaveAccessibleName('Help for CONN_SELF')
  await expect(links.nth(1)).toHaveAccessibleName('Help for CONN_DUPLICATE')
  await helpLink(panel, 'CONN_SELF').click()
  await expectHash(page, '#/help/problems/CONN_SELF')
})

test('a rejected edit links its problem, and Back returns to the project without the list', async ({
  page,
  diagnostics,
}) => {
  diagnostics.expect(['CONN_LOOP'])
  const record = fixtureRecord('same-name.json')
  await page.goto('/#/')
  await seedProjects(page, [record])
  await page.goto(`/#/projects/${encodeURIComponent(record.id)}`)
  await expect(cards(page)).toHaveCount(THREE_STEPS)
  await expect(edges(page)).toHaveCount(TWO_CONNECTIONS)
  await sendEdit(page, [{ name: 'connect', args: { sourceId: 'ship', targetId: 'intake' } }])
  await expect(editPanel(page)).toBeVisible()

  await helpLink(editPanel(page), 'CONN_LOOP').click()
  await expectHash(page, '#/help/problems/CONN_LOOP')
  // Back from the page itself: before it shows, the project is still mounted and keeps its list.
  await expect(helpHeading(page, problemHeading('CONN_LOOP'))).toBeFocused()
  await page.goBack()

  await expect(cards(page)).toHaveCount(THREE_STEPS)
  await expect(edges(page)).toHaveCount(TWO_CONNECTIONS)
  await expect(editPanel(page)).toHaveCount(0)
})

test('the panel with its help links has no axe violations', async ({ page, diagnostics }) => {
  diagnostics.expect(['CONN_SELF', 'CONN_DUPLICATE'])
  await openStarterView(page)
  await chooseFile(page, asUpload(selfAndDuplicateFile()))
  await expect(helpLink(importStatus(page), 'CONN_DUPLICATE')).toBeVisible()

  expect(await scan(page)).toEqual([])
})
