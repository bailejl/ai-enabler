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
