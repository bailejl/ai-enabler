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

describe('MetricsPage', () => {
  const markup = renderToStaticMarkup(<MetricsPage />)

  test('the app shows seven metrics tiles', () => {
    expect(tileLabels).toHaveLength(7)
  })

  test.each(tileLabels)('the tile "%s" is named as a dt', (label) => {
    expect(markup).toContain(`<dt>${escaped(label)}</dt>`)
  })

  test.each(ratings)('the rating "%s" is a dt followed by its glossary definition', (rating) => {
    expect(markup).toContain(`<dt>${rating}</dt><dd>${escaped(definitionOf(rating))}</dd>`)
  })

  test('Flow efficiency is explained with its glossary definition', () => {
    expect(markup).toContain(escaped(definitionOf('Flow efficiency')))
  })
})
