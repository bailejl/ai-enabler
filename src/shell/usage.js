// What a usage count holds and when counting is on. Pure: no React, no `window`, no network.
// The sender (usageSender.js) and the Privacy page build on this module. Nothing here may carry
// a project name, ID, step text or problem message: a count is a fixed path or a fixed name.

import { ROUTE } from './routes.js'
import { helpPage } from './help/pages.js'

const HOME_PATH = '/'
const PROJECT_PATH = '/projects/:id'
const HELP_PATH = '/help'
const HELP_PAGE_PREFIX = `${HELP_PATH}/`
// D3 PR B owns the problems route object; these two paths are isolated here for it to map to.
export const PROBLEMS_INDEX_COUNT_PATH = `${HELP_PATH}/problems`
const PROBLEM_PAGE_PREFIX = `${PROBLEMS_INDEX_COUNT_PATH}/`

/**
 * The path counted for a route. A project route is always `/projects/:id`, whatever its ID.
 * A help route counts its registry slug; any other slug counts as the help index.
 */
export const toCountPath = (route) => {
  if (route.name === ROUTE.PROJECT) return PROJECT_PATH
  if (route.name === ROUTE.HELP) {
    return helpPage(route.slug) ? `${HELP_PAGE_PREFIX}${route.slug}` : HELP_PATH
  }
  return HOME_PATH
}

/** The path counted for one problem page: the catalog code, nothing else. */
export const problemCountPath = (code) => `${PROBLEM_PAGE_PREFIX}${code}`
