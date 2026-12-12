import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { COUNTING_STATE } from '../usage.js'
import PrivacyPage, { GOATCOUNTER_PRIVACY_URL } from './PrivacyPage.jsx'

const render = (current) =>
  renderToStaticMarkup(
    <PrivacyPage
      announce={() => {}}
      preference={{
        read: () => current,
        write: () => ({ saved: true }),
        subscribe: () => () => {},
      }}
    />,
  )
const ON = { state: COUNTING_STATE.ON, saved: true, optedOut: false }
const markup = render(ON)
// The markup escapes apostrophes, so expected text is escaped the same way.
const escaped = (text) => text.replaceAll("'", '&#x27;')

describe('PrivacyPage', () => {
  test('has the four section headings and no h1', () => {
    const headings = [...markup.matchAll(/<h2>([^<]*)<\/h2>/g)].map(([, text]) => text)
    expect(headings).toEqual([
      'What is counted',
      'What is never sent',
      'What GoatCounter sees',
      'Your choice',
    ])
    expect(markup).not.toContain('<h1')
  })

  test.each([
    'Pages, features and problem codes are counted through GoatCounter.',
    "A problem's code counts once per page load.",
    'Map contents, names, IDs, and problem messages and details are never sent.',
    'GoatCounter sees what any web request carries: your IP address and browser type.',
    'The counts themselves hold no name or ID.',
  ])('says: %s', (sentence) => {
    expect(markup).toContain(escaped(sentence))
  })

  test('links GoatCounter privacy page in a new tab, marked as such', () => {
    expect(GOATCOUNTER_PRIVACY_URL).toBe('https://www.goatcounter.com/help/privacy')
    expect(markup).toMatch(
      /<a href="https:\/\/www\.goatcounter\.com\/help\/privacy" target="_blank" rel="noopener noreferrer">[^<]*\(opens in a new tab\)<\/a>/,
    )
  })

  test('links Report a problem for the list of codes', () => {
    expect(markup).toContain('<a href="#/help/report-a-problem">Report a problem</a>')
  })

  test('has one native checkbox, labelled, checked while counting is on', () => {
    expect(markup.match(/<input/g)).toHaveLength(1)
    expect(markup).toMatch(
      /<label><input type="checkbox"[^>]*checked=""[^>]*\/>\s*Count the pages, features and problem codes I use<\/label>/,
    )
    expect(markup).not.toContain('disabled')
  })

  test('the status paragraph follows the checkbox and describes it', () => {
    const [, describedBy] = markup.match(/<input[^>]*aria-describedby="([^"]+)"/)
    expect(markup).toMatch(
      new RegExp(`</label></p><p id="${describedBy}">Counting is on in this browser\\.</p>`),
    )
  })

  test.each([
    [
      'opted out',
      { state: COUNTING_STATE.OPTED_OUT, saved: true },
      false,
      false,
      'Counting is off in this browser.',
    ],
    [
      'browser off',
      { state: COUNTING_STATE.BROWSER_OFF, saved: true },
      false,
      true,
      "Your browser's Global Privacy Control or Do Not Track setting turned counting off.",
    ],
    [
      'site off, stored on',
      { state: COUNTING_STATE.SITE_OFF, saved: true, optedOut: false },
      true,
      false,
      'Counting is not active on this copy of the app. Counting is on in this browser.',
    ],
    [
      'site off, stored off',
      { state: COUNTING_STATE.SITE_OFF, saved: true, optedOut: true },
      false,
      false,
      'Counting is not active on this copy of the app. Counting is off in this browser.',
    ],
    [
      'not saved',
      { state: COUNTING_STATE.ON, saved: false },
      true,
      false,
      'it resets when you reload.',
    ],
  ])('%s: checked %s, disabled %s, says "%s"', (_name, current, checked, disabled, text) => {
    const page = render(current)
    expect(/<input[^>]*checked=""/.test(page)).toBe(checked)
    expect(/<input[^>]*disabled=""/.test(page)).toBe(disabled)
    expect(page).toContain(escaped(text))
  })

  test('with no browser page to read, renders as not active', () => {
    const page = renderToStaticMarkup(<PrivacyPage announce={() => {}} />)
    expect(page).toContain('Counting is not active on this copy of the app.')
  })
})
