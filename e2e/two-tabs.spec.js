// Two tabs of the app on one browser store: a tab that falls behind is told and does not
// undo the other tab's delete or rename. The test's `page` is the homepage tab; the second tab is
// opened in the same browser context, so both share IndexedDB and BroadcastChannel.

import { test, expect } from './fixtures.js'
import { problem } from '../src/flow/diagnostics/problem.js'
import { cards, deleteStep } from './canvas.js'
import { announcer, cardLink, deleteProject, renameProject } from './home.js'
import { readIndex, seedProjects, waitForStored } from './store.js'
import {
  EXPORT_BUTTON_NAME,
  STARTER_STEP_COUNT,
  fixturePath,
  importAndConfirm,
  replaceQuestion,
  starterRecordAs,
} from './views.js'

const CHANGED = problem('STORE_CHANGED_ELSEWHERE').message
const DELETED = problem('STORE_DELETED_ELSEWHERE').message

// Seeds "Checkout" as p1 and opens the homepage in `page`.
const openHomeWithCheckout = async (page) => {
  await page.goto('/#/projects/none')
  await seedProjects(page, [await starterRecordAs('p1', { name: 'Checkout' })])
  await page.goto('/#/')
  await expect(cardLink(page, 'Checkout')).toBeVisible()
}

// A second tab with "Checkout" open on its map.
const openEditorTab = async (context) => {
  const editor = await context.newPage()
  await editor.goto('/#/projects/p1')
  await expect(cards(editor)).toHaveCount(STARTER_STEP_COUNT)
  return editor
}

const notice = (page, text) => page.getByRole('status').filter({ hasText: text })

test('the homepage follows a rename made in another tab', async ({
  page,
  context,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_PROJECT_NOT_FOUND'])
  await openHomeWithCheckout(page)
  const other = await context.newPage()
  await other.goto('/#/')
  await renameProject(other, 'Checkout', 'Payments')
  await expect(cardLink(page, 'Payments')).toBeVisible()
  await expect(cardLink(page, 'Checkout')).toHaveCount(0)
})

test('an open project deleted in another tab says so, is not brought back, and still exports', async ({
  page,
  context,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_PROJECT_NOT_FOUND'])
  await openHomeWithCheckout(page)
  const editor = await openEditorTab(context)
  await deleteProject(page, 'Checkout')
  await expect(notice(editor, DELETED)).toBeVisible()
  await deleteStep(editor, 'Idea')
  await expect(announcer(editor)).toHaveText(`Not saved. ${DELETED}`)
  expect(await readIndex(page)).toEqual([])
  const download = editor.waitForEvent('download')
  await editor.getByRole('button', { name: EXPORT_BUTTON_NAME }).click()
  expect((await download).suggestedFilename()).toBe('checkout.ai-enabler.json')
})

test('an open project renamed in another tab says so and does not undo the rename', async ({
  page,
  context,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_PROJECT_NOT_FOUND'])
  await openHomeWithCheckout(page)
  const editor = await openEditorTab(context)
  await renameProject(page, 'Checkout', 'Payments')
  await expect(notice(editor, CHANGED)).toBeVisible()
  await deleteStep(editor, 'Idea')
  await expect(announcer(editor)).toHaveText(`Not saved. ${CHANGED}`)
  expect((await readIndex(page)).map(({ name }) => name)).toEqual(['Payments'])
})

test('a project reopened after another tab changed it saves again', async ({
  page,
  context,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_PROJECT_NOT_FOUND'])
  await openHomeWithCheckout(page)
  const editor = await openEditorTab(context)
  await renameProject(page, 'Checkout', 'Payments')
  await expect(notice(editor, CHANGED)).toBeVisible()
  await editor.reload()
  await expect(editor.getByRole('banner')).toContainText('Payments')
  await expect(notice(editor, CHANGED)).toHaveCount(0)
  await deleteStep(editor, 'Idea')
  await expect(cards(editor)).toHaveCount(STARTER_STEP_COUNT - 1)
  await expect(notice(editor, CHANGED)).toHaveCount(0)
  // The store holds the edit under the other tab's name: the save was not refused.
  await waitForStored(
    page,
    'p1',
    (file) => file.project.name === 'Payments' && file.nodes.length === STARTER_STEP_COUNT - 1,
  )
})

test('an import in a tab behind another tab replaces the stored project', async ({
  page,
  context,
  diagnostics,
}) => {
  diagnostics.expect(['STORE_PROJECT_NOT_FOUND'])
  await openHomeWithCheckout(page)
  const editor = await openEditorTab(context)
  await renameProject(page, 'Checkout', 'Payments')
  await expect(notice(editor, CHANGED)).toBeVisible()
  await importAndConfirm(
    editor,
    fixturePath('different-name.json'),
    replaceQuestion('Checkout Revamp', 'Checkout'),
  )
  await expect(cards(editor)).toHaveCount(3)
  await expect(notice(editor, CHANGED)).toHaveCount(0)
  await expect
    .poll(async () => (await readIndex(page)).map(({ id, name }) => [id, name]))
    .toEqual([['p1', 'Checkout Revamp']])
})
