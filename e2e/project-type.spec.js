import { test, expect } from './fixtures.js'
import { cardByTitle, cards } from './canvas.js'
import { readIndex, readStored, seedProjects, preE2Record, waitForStored } from './store.js'
import { openStarterProject } from './views.js'

const FIXED_TYPE_TEXT =
  'Fixed after creation. To switch later, duplicate the project as the other type.'
const NARROW_VIEWPORT = { width: 320, height: 640 }
const LONG_NAME_LENGTH = 200

const newProject = (page) => page.getByRole('button', { name: 'New project' })
const createDialog = (page) => page.getByRole('dialog', { name: 'New project' })
const nameField = (page) => createDialog(page).getByLabel('Project name')
const typeGroup = (page) => createDialog(page).getByRole('group', { name: 'Project type' })
const typeRadio = (page, label) => typeGroup(page).getByRole('radio', { name: label, exact: true })
const header = (page) => page.getByRole('banner')
const typeBadge = (page, label) => header(page).getByText(label, { exact: true })
const projectsRegion = (page) => page.getByRole('region', { name: 'Projects' })
const cardItems = (page) => projectsRegion(page).locator('.projects__list > li')
const cardFor = (page, name) =>
  cardItems(page).filter({ has: page.getByRole('link', { name: `Open ${name}`, exact: true }) })

const openCreateDialog = async (page) => {
  await page.goto('/#/')
  await newProject(page).click()
  await expect(createDialog(page)).toBeVisible()
}

// Creates a project from the dialog, choosing `type` by its label unless it is left alone.
const createProject = async (page, name, type) => {
  await openCreateDialog(page)
  await nameField(page).fill(name)
  if (type) await typeRadio(page, type).check()
  await createDialog(page).getByRole('button', { name: 'Create' }).click()
  await expect(page).toHaveURL(/#\/projects\/[0-9a-f-]{36}$/)
}

const openedProjectId = (page) => decodeURIComponent(page.url().split('/projects/')[1])

test.describe('the create dialog type choice', () => {
  test('preselects Software and says the type is fixed', async ({ page }) => {
    await openCreateDialog(page)
    await expect(typeRadio(page, 'Software')).toBeChecked()
    await expect(typeRadio(page, 'Office')).not.toBeChecked()
    await expect(typeGroup(page)).toHaveAccessibleDescription(FIXED_TYPE_TEXT)
  })

  test('shows its label as visible text and as the group name', async ({ page }) => {
    await openCreateDialog(page)
    await expect(createDialog(page).getByText('Project type', { exact: true })).toBeVisible()
    await expect(typeGroup(page)).toBeVisible()
  })

  test('resets to Software every time the dialog opens', async ({ page }) => {
    await openCreateDialog(page)
    await typeRadio(page, 'Office').check()
    await createDialog(page).getByRole('button', { name: 'Cancel' }).click()
    await newProject(page).click()
    await expect(typeRadio(page, 'Software')).toBeChecked()
  })

  test('keeps the chosen type when a blank name is refused', async ({ page, diagnostics }) => {
    diagnostics.expect(['FILE_PROJECT_NAME_EMPTY'])
    await openCreateDialog(page)
    await typeRadio(page, 'Office').check()
    await nameField(page).fill('  ')
    await createDialog(page).getByRole('button', { name: 'Create' }).click()
    await expect(createDialog(page)).toContainText('The project name (project.name) is empty.')
    await expect(typeRadio(page, 'Office')).toBeChecked()
  })

  test('is not offered when renaming', async ({ page }) => {
    await openStarterProject(page)
    await page.goto('/#/')
    await page.getByRole('button', { name: /^More actions for / }).click()
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    const renameDialog = page.getByRole('dialog', { name: 'Rename project' })
    await expect(renameDialog.getByLabel('Project name')).toBeVisible()
    await expect(renameDialog.getByRole('group', { name: 'Project type' })).toHaveCount(0)
    await expect(renameDialog.getByRole('radio')).toHaveCount(0)
  })

  test('creates an office project when chosen by keyboard', async ({ page }) => {
    await openCreateDialog(page)
    await nameField(page).fill('Invoices')
    await page.keyboard.press('Tab')
    await expect(typeRadio(page, 'Software')).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(typeRadio(page, 'Office')).toBeChecked()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/projects\/[0-9a-f-]{36}$/)
    await waitForStored(page, openedProjectId(page), (file) => file.project.type === 'office')
  })
})

test.describe('the type badge', () => {
  test('a project created without touching the picker shows Software in the header', async ({
    page,
  }) => {
    await createProject(page, 'Checkout')
    await expect(header(page)).toContainText('Checkout')
    await expect(typeBadge(page, 'Software')).toBeVisible()
  })

  test('an office project shows Office in the header', async ({ page }) => {
    await createProject(page, 'Invoices', 'Office')
    await expect(header(page)).toContainText('Invoices')
    await expect(typeBadge(page, 'Office')).toBeVisible()
  })

  test('each card reads its name and its type', async ({ page }) => {
    await createProject(page, 'Checkout')
    await createProject(page, 'Invoices', 'Office')
    await page.goto('/#/')
    await expect(cardFor(page, 'Checkout')).toContainText('Checkout, Software')
    await expect(cardFor(page, 'Invoices')).toContainText('Invoices, Office')
  })

  test('a long name never hides the header badge on a 320-pixel screen', async ({ page }) => {
    await page.setViewportSize(NARROW_VIEWPORT)
    await createProject(page, 'W'.repeat(LONG_NAME_LENGTH), 'Office')
    const badge = typeBadge(page, 'Office')
    await expect(badge).toBeInViewport({ ratio: 1 })
    const isCut = await badge.evaluate((element) => element.scrollWidth > element.clientWidth)
    expect(isCut).toBe(false)
    await expect(
      header(page).getByRole('button', { name: 'Export project (JSON)' }),
    ).toBeInViewport({ ratio: 1 })
  })

  test.describe('a project saved before project types', () => {
    const LEGACY_ID = 'legacy'

    test('shows Software, opens unchanged and is saved at 0.2.0 with its type on the next change', async ({
      page,
    }) => {
      await page.goto('/#/')
      const record = await preE2Record(LEGACY_ID)
      await seedProjects(page, [record])
      await page.reload()
      await expect(cardFor(page, 'Legacy')).toContainText('Legacy, Software')

      await page.getByRole('link', { name: 'Open Legacy' }).click()
      await expect(typeBadge(page, 'Software')).toBeVisible()
      await expect(cards(page)).toHaveCount(2)
      expect(await readStored(page, LEGACY_ID)).toBe(record.text)

      await cardByTitle(page, 'Idea').click()
      await page.keyboard.press('Backspace')
      await expect(cards(page)).toHaveCount(1)
      await waitForStored(page, LEGACY_ID, (file) => file.schemaVersion === '0.2.0')
      expect(JSON.parse(await readStored(page, LEGACY_ID)).project.type).toBe('software')
      const [entry] = await readIndex(page)
      expect(entry.type).toBe('software')
    })
  })
})
