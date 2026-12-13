// Shared locators and actions for the homepage tests: the project cards, their menus and the
// homepage's announcer and storage problems.

export const projectsRegion = (page) => page.getByRole('region', { name: 'Projects' })
// The cards, not the items of an open card menu.
export const cardItems = (page) => projectsRegion(page).locator('.projects__list > li')
export const cardLink = (page, name) =>
  page.getByRole('link', { name: `Open ${name}`, exact: true })
export const cardFor = (page, name) => cardItems(page).filter({ has: cardLink(page, name) })
export const menuButton = (page, name) =>
  page.getByRole('button', { name: `More actions for ${name}`, exact: true })
export const announcer = (page) => page.locator('[aria-live="polite"]')
export const storageProblems = (page) => page.getByRole('region', { name: 'Storage problems' })

// Opens the card's menu and chooses `action`.
export const chooseAction = async (page, name, action) => {
  await menuButton(page, name).click()
  await cardFor(page, name).getByRole('button', { name: action, exact: true }).click()
}

// Renames the card's project `from` to `to` through its Rename dialog.
export const renameProject = async (page, from, to) => {
  await chooseAction(page, from, 'Rename')
  const dialog = page.getByRole('dialog', { name: 'Rename project' })
  await dialog.getByLabel('Project name').fill(to)
  await dialog.getByRole('button', { name: 'Save' }).click()
}

// The confirm dialog for deleting the card's project `name`.
export const deleteDialog = (page, name) =>
  page.getByRole('dialog', { name: `Delete ${name}? This can't be undone.` })

// Deletes the card's project `name` and confirms.
export const deleteProject = async (page, name) => {
  await chooseAction(page, name, 'Delete')
  await deleteDialog(page, name).getByRole('button', { name: 'Delete' }).click()
}

export const newProjectButton = (page) => page.getByRole('button', { name: 'New project' })
export const createDialog = (page) => page.getByRole('dialog', { name: 'New project' })
export const createButton = (page) => createDialog(page).getByRole('button', { name: 'Create' })
export const importProjectButton = (page) => page.getByRole('button', { name: 'Import project' })
// An opened project's URL; the group is the project's ID.
export const OPENED_PROJECT = /#\/projects\/([0-9a-f-]{36})$/

// Opens the New project dialog on the homepage and fills the name and (when given) the type.
export const fillCreateDialog = async (page, name, type) => {
  await page.goto('/#/')
  await newProjectButton(page).click()
  await createDialog(page).getByLabel('Project name').fill(name)
  if (type) await createDialog(page).getByRole('radio', { name: type, exact: true }).check()
}

// Creates a project named `name` from the homepage and answers its ID once it is open.
export const createProject = async (page, name) => {
  await fillCreateDialog(page, name)
  await createButton(page).click()
  await page.waitForURL(OPENED_PROJECT)
  return OPENED_PROJECT.exec(page.url())[1]
}

// Chooses `file` through the control that `openChooser` presses to open the file chooser.
export const chooseFileFrom = async (page, openChooser, file) => {
  const chooser = page.waitForEvent('filechooser')
  await openChooser()
  await (await chooser).setFiles(file)
}
