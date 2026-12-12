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

// The list scrolls, so it clips anything drawn outside its padding box. Each Help link's focus
// ring (its box grown by the ring width plus offset) must fit inside the list's visible area, for
// the first and the last link. This fixture's two items do not overflow, so the scroll is a no-op.
const ringOverflow = (list, which) =>
  list.evaluate((element, at) => {
    const root = getComputedStyle(document.documentElement)
    const ring =
      parseFloat(root.getPropertyValue('--focus-ring-width')) +
      parseFloat(root.getPropertyValue('--focus-ring-offset'))
    element.scrollTop = at === 'first' ? 0 : element.scrollHeight
    const links = [...element.querySelectorAll('a')]
    const link = (at === 'first' ? links[0] : links.at(-1)).getBoundingClientRect()
    const box = element.getBoundingClientRect()
    const top = box.top + element.clientTop
    const left = box.left + element.clientLeft
    return {
      top: Math.max(0, top - (link.top - ring)),
      right: Math.max(0, link.right + ring - (left + element.clientWidth)),
      bottom: Math.max(0, link.bottom + ring - (top + element.clientHeight)),
    }
  }, which)

test('the list leaves room for the Help links focus ring', async ({ page, diagnostics }) => {
  diagnostics.expect(['CONN_SELF', 'CONN_DUPLICATE'])
  await openStarterView(page)
  await chooseFile(page, asUpload(selfAndDuplicateFile()))
  const list = importStatus(page).getByRole('list')
  await expect(list.getByRole('link')).toHaveCount(2)

  const none = { top: 0, right: 0, bottom: 0 }
  expect(await ringOverflow(list, 'first')).toEqual(none)
  expect(await ringOverflow(list, 'last')).toEqual(none)
})
