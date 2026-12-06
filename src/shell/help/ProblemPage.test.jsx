import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { CATALOG_CODES, catalogEntry } from '../../flow/diagnostics/problem.js'
import ProblemPage, { GuideSections } from './ProblemPage.jsx'

// The markup escapes text, so expected strings are escaped the same way.
const escaped = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#x27;')

const H3_COUNT = 3
const PLACEHOLDER = /\{\w+\}/
const withoutCodeElements = (markup) => markup.replace(/<code>.*?<\/code>/g, '')
const asText = (markup) => markup.replace(/<[^>]*>/g, ' ')

// The markup between each h3 and the next one, in order.
const underEachH3 = (markup) => markup.split('<h3>').slice(1)

const GUIDE_FIXTURE = (meaning, repair) =>
  [
    '# FIXTURE: Title',
    '',
    '## What it means',
    '',
    meaning,
    '',
    '## Repair with the tools',
    '',
    repair,
    '',
    '## Ask the user first',
    '',
  ].join('\n')

describe('ProblemPage for every catalog code', () => {
  test.each(CATALOG_CODES)('%s shows its catalog summary and fix under their headings', (code) => {
    const { summary, fix } = catalogEntry(code)
    const markup = renderToStaticMarkup(<ProblemPage code={code} />)
    expect(markup).toContain(`<h2>What happened</h2><p>${escaped(summary)}</p>`)
    expect(markup).toContain(`<h2>What to do</h2><p>${escaped(fix)}</p>`)
  })

  test.each(CATALOG_CODES)('%s has the three guide sections, each with text', (code) => {
    const markup = renderToStaticMarkup(<ProblemPage code={code} />)
    const sections = underEachH3(markup)
    expect(sections.map((section) => section.split('</h3>')[0])).toEqual([
      'What it means',
      'Repair with the tools',
      'Ask the user first',
    ])
    expect(sections.filter((section) => /<p>|<li>/.test(section))).toHaveLength(H3_COUNT)
  })

  test.each(CATALOG_CODES)('%s has no h1 and no placeholder outside code elements', (code) => {
    const markup = renderToStaticMarkup(<ProblemPage code={code} />)
    expect(markup).not.toContain('<h1')
    expect(asText(withoutCodeElements(markup))).not.toMatch(PLACEHOLDER)
  })

  test.each(CATALOG_CODES)('%s lists its h2s in order and links back to the index', (code) => {
    const markup = renderToStaticMarkup(<ProblemPage code={code} />)
    const h2s = [...markup.matchAll(/<h2>(.*?)<\/h2>/g)].map(([, text]) => text)
    expect(h2s).toEqual(['What happened', 'What to do', 'For AI tools'])
    expect(markup).toContain('<a href="#/help/problems">All problems</a>')
  })
})

describe('GuideSections', () => {
  test('renders a paragraph, an ordered list and inline code as elements', () => {
    const markup = renderToStaticMarkup(
      <GuideSections
        text={GUIDE_FIXTURE('Call `inline code` now.', '1. First step.\n2. Second step.')}
      />,
    )
    expect(markup.match(/<h3>/g)).toHaveLength(H3_COUNT)
    expect(markup.match(/<p>/g)).toHaveLength(1)
    expect(markup.match(/<ol>/g)).toHaveLength(1)
    expect(markup.match(/<li>/g)).toHaveLength(2)
    expect(markup).toContain('<code>inline code</code>')
    expect(markup).not.toContain('`')
  })

  test('shows HTML in a guide as text and makes no element from it', () => {
    const markup = renderToStaticMarkup(
      <GuideSections text={GUIDE_FIXTURE('Look at <img src=x> here.', '1. Step.')} />,
    )
    expect(markup).toContain('&lt;img src=x&gt;')
    expect(markup).not.toContain('<img')
  })
})
