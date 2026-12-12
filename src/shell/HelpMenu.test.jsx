import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import HelpMenu from './HelpMenu.jsx'

describe('HelpMenu', () => {
  const markup = renderToStaticMarkup(<HelpMenu />)
  const links = [...markup.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([, href, text]) => [
    text,
    href,
  ])

  test('is a navigation landmark named Help', () => {
    expect(markup).toMatch(/^<nav aria-label="Help"/)
  })

  test('links the index and six help pages, in order', () => {
    expect(links).toEqual([
      ['Help', '#/help'],
      ['The map', '#/help/map'],
      ['VSM primer', '#/help/vsm-primer'],
      ['Glossary', '#/help/glossary'],
      ['AI tools and skills', '#/help/ai-tools'],
      ['Report a problem', '#/help/report-a-problem'],
      ['Privacy', '#/help/privacy'],
    ])
  })

  test('keeps its links an explicit list, so list semantics survive the wrapping style', () => {
    expect(markup).toContain('<ul class="menu__links" role="list">')
  })

  test('has no collapsible sections', () => {
    expect(markup).not.toMatch(/<details|<summary/)
  })
})
