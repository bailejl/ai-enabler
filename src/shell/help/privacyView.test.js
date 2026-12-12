import { describe, expect, test } from 'vitest'
import { COUNTING_STATE } from '../usage.js'
import { privacyView } from './privacyView.js'

const NOT_SAVED = 'Your browser will not remember a choice here, so it resets when you reload.'
const ON_TEXT = 'Counting is on in this browser.'
const OFF_TEXT = 'Counting is off in this browser.'
const BROWSER_OFF_TEXT =
  "Your browser's Global Privacy Control or Do Not Track setting turned counting off. Change that setting in your browser to allow counting."
const SITE_OFF_TEXT = 'Counting is not active on this copy of the app.'

describe('privacyView', () => {
  test.each([
    [COUNTING_STATE.ON, {}, { checked: true, disabled: false, status: ON_TEXT }],
    [COUNTING_STATE.OPTED_OUT, {}, { checked: false, disabled: false, status: OFF_TEXT }],
    [COUNTING_STATE.BROWSER_OFF, {}, { checked: false, disabled: true, status: BROWSER_OFF_TEXT }],
    [
      COUNTING_STATE.SITE_OFF,
      { optedOut: false },
      { checked: true, disabled: false, status: `${SITE_OFF_TEXT} ${ON_TEXT}` },
    ],
    [
      COUNTING_STATE.SITE_OFF,
      { optedOut: true },
      { checked: false, disabled: false, status: `${SITE_OFF_TEXT} ${OFF_TEXT}` },
    ],
  ])('%s %j saved shows %j', (state, extra, expected) => {
    expect(privacyView({ state, saved: true, ...extra })).toEqual({
      ...expected,
      announce: expected.status,
    })
  })

  test.each([
    [COUNTING_STATE.ON, ON_TEXT],
    [COUNTING_STATE.OPTED_OUT, OFF_TEXT],
    [COUNTING_STATE.BROWSER_OFF, BROWSER_OFF_TEXT],
    [COUNTING_STATE.SITE_OFF, `${SITE_OFF_TEXT} ${ON_TEXT}`],
  ])(
    '%s with saved false adds the not-saved sentence to status and announcement',
    (state, text) => {
      const view = privacyView({ state, saved: false })
      expect(view.status).toBe(`${text} ${NOT_SAVED}`)
      expect(view.announce).toBe(view.status)
    },
  )

  test('only the browser state disables the control', () => {
    const disabled = Object.values(COUNTING_STATE).filter(
      (state) => privacyView({ state, saved: true }).disabled,
    )
    expect(disabled).toEqual([COUNTING_STATE.BROWSER_OFF])
  })

  test('the stored choice shapes the view only when the site is off', () => {
    const view = (state, optedOut) => privacyView({ state, saved: true, optedOut })
    expect(view(COUNTING_STATE.ON, true)).toEqual(view(COUNTING_STATE.ON, false))
    expect(view(COUNTING_STATE.OPTED_OUT, false)).toEqual(view(COUNTING_STATE.OPTED_OUT, true))
    expect(view(COUNTING_STATE.BROWSER_OFF, true)).toEqual(view(COUNTING_STATE.BROWSER_OFF, false))
  })
})
