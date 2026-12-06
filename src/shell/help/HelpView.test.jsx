import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { CATALOG_CODES } from '../../flow/diagnostics/problem.js'
import { toDocumentTitle } from '../documentTitle.js'
import HelpView from './HelpView.jsx'
import { HELP_SLUG, helpPage, helpTitle } from './pages.js'
import { problemHeading } from './problems.js'

const PROBLEMS_CODE = 'CONN_LOOP'

const render = (props) => renderToStaticMarkup(<HelpView {...props} />)

const h1Of = (markup) => /<h1[^>]*>(.*?)<\/h1>/.exec(markup)[1]
const navOf = (markup) => /<nav aria-label="Help pages">(.*?)<\/nav>/.exec(markup)[1]
// The aria-current value on the nav link named `name`, or null when it has none.
const currentOf = (markup, name) => {
  const link = new RegExp(`<a [^>]*>${name}</a>`).exec(navOf(markup))[0]
  return /aria-current="([^"]*)"/.exec(link)?.[1] ?? null
}
const skipHref = (markup) => /<a [^>]*href="([^"]*)"[^>]*>Skip to page<\/a>/.exec(markup)[1]

const escaped = (text) => text.replaceAll("'", '&#x27;')

describe('HelpView on a problem code page', () => {
  test.each(CATALOG_CODES)('%s has the one h1 "<CODE>: <title>"', (code) => {
    const markup = render({ slug: HELP_SLUG.PROBLEMS, code })
    expect(markup.match(/<h1/g)).toHaveLength(1)
    expect(h1Of(markup)).toBe(escaped(problemHeading(code)))
  })

  test.each(CATALOG_CODES)('%s has the tab title "<CODE> · Help · AI Enabler"', (code) => {
    const title = toDocumentTitle(helpTitle(helpPage(HELP_SLUG.PROBLEMS), code))
    expect(title).toBe(`${code} · Help · AI Enabler`)
  })

  test('marks Problems in the nav as aria-current "true" and Skip to page points at the code', () => {
    const markup = render({ slug: HELP_SLUG.PROBLEMS, code: PROBLEMS_CODE })
    expect(currentOf(markup, 'Problems')).toBe('true')
    expect(skipHref(markup)).toBe(`#/help/problems/${PROBLEMS_CODE}`)
  })

  test('shows the code page body under the heading', () => {
    const markup = render({ slug: HELP_SLUG.PROBLEMS, code: PROBLEMS_CODE })
    expect(markup).toContain('<h2>What happened</h2>')
  })
})

describe('HelpView on the problems index', () => {
  const markup = render({ slug: HELP_SLUG.PROBLEMS })

  test('has the h1 "Problems" and marks Problems aria-current "page"', () => {
    expect(h1Of(markup)).toBe('Problems')
    expect(currentOf(markup, 'Problems')).toBe('page')
  })

  test('Skip to page points at the index', () => {
    expect(skipHref(markup)).toBe('#/help/problems')
  })
})

describe('HelpView on other pages', () => {
  test('a registry page marks only itself aria-current "page"', () => {
    const markup = render({ slug: HELP_SLUG.GLOSSARY })
    expect(currentOf(markup, 'Glossary')).toBe('page')
    expect(currentOf(markup, 'Problems')).toBeNull()
  })

  test('the help index has the h1 "Help"', () => {
    expect(h1Of(render({}))).toBe('Help')
  })
})
