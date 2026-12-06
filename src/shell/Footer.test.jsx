import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import Footer from './Footer.jsx'
import { APP_VERSION } from './version.js'

describe('Footer', () => {
  const markup = renderToStaticMarkup(<Footer />)

  test('is a footer element naming the app and its version', () => {
    expect(markup).toMatch(/^<footer[ >]/)
    expect(markup).toContain(`<span>AI Enabler ${APP_VERSION}</span>`)
  })

  test("links What's new to its help page and Help to the help index", () => {
    expect(markup).toContain('<a href="#/help/whats-new">What&#x27;s new</a>')
    expect(markup).toContain('<a href="#/help">Help</a>')
  })
})
