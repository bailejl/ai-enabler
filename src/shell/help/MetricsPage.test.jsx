import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { STATUS_LABELS, toMetricTiles } from '../../flow/metrics.js'
import { glossary } from '../glossary.js'
import MetricsPage from './MetricsPage.jsx'

// The markup escapes text, so the expected strings are escaped the same way.
const escaped = (text) => text.replaceAll('&', '&amp;').replaceAll("'", '&#x27;')

const tileLabels = toMetricTiles([]).map(({ label }) => label)
const ratings = Object.values(STATUS_LABELS)
const definitionOf = (term) => glossary.find((entry) => entry.term === term).definition

// Each term the page lists, paired with the definition shown after it.
const TERM_PAIR = /<dt>([^<]*)<\/dt><dd>([^<]*)<\/dd>/g
const shownPairs = () =>
  [...renderToStaticMarkup(<MetricsPage />).matchAll(TERM_PAIR)].map(([, term, definition]) => ({
    term,
    definition,
  }))

describe('MetricsPage', () => {
  test('lists every metrics tile, then every rating, each as a term with a definition', () => {
    const terms = shownPairs().map(({ term }) => term)
    expect(terms).toEqual([...tileLabels, ...ratings].map(escaped))
  })

  test('no term has an empty definition', () => {
    const empty = shownPairs().filter(({ definition }) => definition.trim() === '')
    expect(empty).toEqual([])
  })

  test.each([...ratings, 'Flow efficiency'])('"%s" shows its glossary definition', (term) => {
    expect(shownPairs()).toContainEqual({
      term: escaped(term),
      definition: escaped(definitionOf(term)),
    })
  })

  test.each([
    ['Total lead time', 'Sum of the LT of all steps'],
    ['Total process time', 'Sum of the PT of all steps'],
    ['Steps', 'Number of steps on the map'],
  ])('the tile "%s", which has no glossary entry, reads "%s"', (term, definition) => {
    expect(shownPairs()).toContainEqual({ term, definition })
  })
})
