import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { CATALOG_CODES } from '../../flow/diagnostics/problem.js'
import ProblemsBody from './ProblemsBody.jsx'
import { PROBLEM_GROUPS, groupProblems, problemHeading } from './problems.js'
import { escaped } from './testHelpers.js'

const hrefOf = (code) => `href="#/help/problems/${code}"`

describe('ProblemsBody without a code', () => {
  const markup = renderToStaticMarkup(<ProblemsBody />)

  test('shows one h2 per group, in the fixed order', () => {
    const h2s = [...markup.matchAll(/<h2>(.*?)<\/h2>/g)].map(([, text]) => text)
    expect(h2s).toEqual(PROBLEM_GROUPS.map(({ name }) => name))
  })

  test('lists one link per catalog code, in catalog order within each group', () => {
    const links = [...markup.matchAll(/<a href="#\/help\/problems\/([A-Z_0-9]+)">/g)].map(
      ([, code]) => code,
    )
    expect(links).toEqual(groupProblems(CATALOG_CODES).flatMap(({ codes }) => codes))
    expect(links).toHaveLength(CATALOG_CODES.length)
  })

  test('each link reads "<CODE>: <title>"', () => {
    CATALOG_CODES.forEach((code) =>
      expect(markup).toContain(`<a ${hrefOf(code)}>${escaped(problemHeading(code))}</a>`),
    )
  })

  test('shows no h1 and no code page content', () => {
    expect(markup).not.toContain('<h1')
    expect(markup).not.toContain('What happened')
  })
})

describe('ProblemsBody with a code', () => {
  const markup = renderToStaticMarkup(<ProblemsBody code="CONN_LOOP" />)

  test('shows that code page', () => {
    expect(markup).toContain('<h2>What happened</h2>')
    expect(markup).toContain('<h2>For AI tools</h2>')
  })

  test('shows no index group headings', () => {
    expect(markup).not.toContain('<h2>Connection</h2>')
  })
})
