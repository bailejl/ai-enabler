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

  test('the terms ui-shell asks for are there', () => {
    ;['PT', 'LT', '%C&amp;A', 'Queue', 'Flow efficiency'].forEach((term) =>
      expect(markup).toContain(term),
    )
  })
})
