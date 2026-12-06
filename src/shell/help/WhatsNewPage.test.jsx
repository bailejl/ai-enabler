import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import WhatsNewPage from './WhatsNewPage.jsx'

const FIXTURE = [
  '# Changelog',
  '',
  '## [Unreleased]',
  '',
  '### Added',
  '',
  '## [0.2.0] - 2026-12-01',
  '',
  '### Added',
  '',
  '- The `rename_project` command.',
  '- Two',
  '  lines.',
  '',
  '### Fixed',
  '',
  '- A fix.',
  '',
  '## [0.1.0] - 2026-11-22',
  '',
  '### Added',
  '',
  '- First release.',
  '',
].join('\n')

describe('WhatsNewPage', () => {
  const markup = renderToStaticMarkup(<WhatsNewPage changelog={FIXTURE} />)
  const headings = [...markup.matchAll(/<h2>(.*?)<\/h2>/g)].map(([, text]) => text)

  test('lists every release heading in file order', () => {
    expect(headings).toEqual(['Unreleased', '0.2.0', '0.1.0'])
  })

  test('an Unreleased release with no entries shows "No changes yet." and no section heading', () => {
    const unreleased = markup.slice(0, markup.indexOf('<h2>0.2.0</h2>'))
    expect(unreleased).toContain('<p>No changes yet.</p>')
    expect(unreleased).not.toContain('<h3>')
    expect(unreleased).not.toContain('Released')
  })

  test('a release with items shows its section headings and bullets, and not "No changes yet."', () => {
    const released = markup.slice(
      markup.indexOf('<h2>0.2.0</h2>'),
      markup.indexOf('<h2>0.1.0</h2>'),
    )
    expect(released).toContain('<h3>Added</h3>')
    expect(released).toContain('<h3>Fixed</h3>')
    expect(released).toContain('<li>Two lines.</li>')
    expect(released).toContain('<li>A fix.</li>')
    expect(released).not.toContain('No changes yet.')
  })

  test("shows a release's date", () => {
    expect(markup).toContain('Released 2026-12-01')
  })

  test('shows an inline code span in a code element', () => {
    expect(markup).toContain('<li>The <code>rename_project</code> command.</li>')
  })

  test('text with no release shows nothing', () => {
    expect(renderToStaticMarkup(<WhatsNewPage changelog="" />)).toBe('')
  })
})
