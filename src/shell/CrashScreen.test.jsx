import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import CrashScreen from './CrashScreen.jsx'
import { APP_RENDER_FAILED } from './crashCodes.js'
import { themeStyle } from './tokens.js'

describe('CrashScreen', () => {
  const markup = renderToStaticMarkup(<CrashScreen />)
  const rootStyle = markup.match(/^<main style="([^"]*)"/)?.[1] ?? ''

  test('sets the design-system font on its own root, since the shell stylesheet may be gone', () => {
    expect(rootStyle).toContain(
      `--font-sans:${themeStyle()['--font-sans'].replaceAll('"', '&quot;')}`,
    )
    expect(rootStyle).toContain('font-family:var(--font-sans)')
  })

  test('says what happened, gives the error code and offers a reload', () => {
    expect(markup).toContain('<h1 tabindex="-1">Something went wrong</h1>')
    expect(markup).toContain('your unsaved map will be lost')
    expect(markup).toContain(`Error code: <code>${APP_RENDER_FAILED}</code>`)
    expect(markup).toMatch(/<button type="button"[^>]*>Reload<\/button>/)
  })
})
