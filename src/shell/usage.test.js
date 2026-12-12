import { describe, expect, test } from 'vitest'
import { HELP_PAGES } from './help/pages.js'
import { ROUTE } from './routes.js'
import { PROBLEMS_INDEX_COUNT_PATH, problemCountPath, toCountPath } from './usage.js'

const home = { name: ROUTE.HOME }
const project = (id) => ({ name: ROUTE.PROJECT, id })
const helpIndex = { name: ROUTE.HELP }
const helpRoute = (slug) => ({ name: ROUTE.HELP, slug })

describe('toCountPath', () => {
  test('the home route counts as "/"', () => {
    expect(toCountPath(home)).toBe('/')
  })

  test.each(['../help/glossary', 'Acme%20Corp', 'a/b%2Fc name', 'Acme Corp', 'a%2Fb'])(
    'a project route with ID %j counts as "/projects/:id"',
    (id) => {
      expect(toCountPath(project(id))).toBe('/projects/:id')
    },
  )

  test('a project path holds no part of the ID in any case or encoding', () => {
    const id = 'Acme Corp 7f3a'
    const path = toCountPath(project(id))
    const spellings = [id, id.toLowerCase(), encodeURIComponent(id), encodeURI(id)]
    spellings.forEach((spelling) => expect(path).not.toContain(spelling))
  })

  test.each(HELP_PAGES.map(({ slug }) => [slug]))(
    'the help page %j counts with its real slug',
    (slug) => {
      expect(toCountPath(helpRoute(slug))).toBe(`/help/${slug}`)
    },
  )

  test('the help index counts as "/help" with no trailing slash', () => {
    expect(toCountPath(helpIndex)).toBe('/help')
  })

  test.each(['not-a-page', 'Glossary', 'problems', 'glossary/extra', ''])(
    'a help route with slug %j outside the registry counts as the help index',
    (slug) => {
      expect(toCountPath(helpRoute(slug))).toBe('/help')
    },
  )
})

// D3 PR B owns the real problems route object. Until it merges, `toCountPath` has no branch for
// it, so these paths are tested through their own functions; whichever PR merges second maps
// PR B's route to them in `toCountPath`.
describe('problem paths', () => {
  test('the problems index counts as "/help/problems" with no trailing slash', () => {
    expect(PROBLEMS_INDEX_COUNT_PATH).toBe('/help/problems')
  })

  test('a problem code counts as "/help/problems/<CODE>" with the code case kept', () => {
    expect(problemCountPath('CONN_LOOP')).toBe('/help/problems/CONN_LOOP')
  })
})
