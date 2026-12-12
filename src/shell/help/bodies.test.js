import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { HELP_BODIES } from './bodies.jsx'
import { CATALOG_CODES } from '../../flow/diagnostics/problem.js'
import { HELP_PAGES, HELP_SLUG } from './pages.js'

describe('the help bodies', () => {
  test('every registry slug has a body', () => {
    HELP_PAGES.forEach(({ slug }) => expect(typeof HELP_BODIES[slug]).toBe('function'))
  })

  test('every body key is a registry slug', () => {
    const slugs = HELP_PAGES.map(({ slug }) => slug)
    Object.keys(HELP_BODIES).forEach((key) => expect(slugs).toContain(key))
  })

  test.each(HELP_PAGES)('$slug links only to registry pages and shows no h1', ({ slug }) => {
    const markup = renderToStaticMarkup(createElement(HELP_BODIES[slug], { announce: () => {} }))
    const slugs = HELP_PAGES.map((entry) => entry.slug)
    const codePages = CATALOG_CODES.map((code) => `${HELP_SLUG.PROBLEMS}/${code}`)
    const linked = [...markup.matchAll(/href="#\/help\/([^"]*)"/g)].map(([, target]) => target)
    linked.forEach((target) => expect([...slugs, ...codePages]).toContain(target))
    expect(markup).not.toContain('<h1')
  })
})
