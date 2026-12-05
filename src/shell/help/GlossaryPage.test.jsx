import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { glossary } from '../glossary.js'
import GlossaryPage from './GlossaryPage.jsx'

// The markup escapes text, so the expected strings are escaped the same way.
const escaped = (text) => text.replaceAll('&', '&amp;').replaceAll("'", '&#x27;')

describe('GlossaryPage', () => {
  const markup = renderToStaticMarkup(<GlossaryPage />)

  test.each(glossary)('$term is a dt followed by its definition as a dd', (entry) => {
    expect(markup).toContain(`<dt>${escaped(entry.term)}</dt><dd>${escaped(entry.definition)}</dd>`)
  })

  test('it lists every glossary entry and nothing else', () => {
    expect(markup.match(/<dt>/g)).toHaveLength(glossary.length)
    expect(markup.match(/<dd>/g)).toHaveLength(glossary.length)
  })

  test.each([
    'PT',
    'LT',
    '%C&A',
    'Queue',
    'Batch size',
    'Flow efficiency',
    'First pass yield',
    'Total queue',
    'Avg process time',
  ])('ui-shell AC5 term %s is a dt', (name) => {
    const term = glossary.find((entry) => entry.term === name || entry.term.startsWith(`${name} (`))
    expect(term).toBeDefined()
    expect(markup).toContain(`<dt>${escaped(term.term)}</dt>`)
  })
})
