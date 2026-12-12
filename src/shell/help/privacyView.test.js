import { describe, expect, test, vi } from 'vitest'
import { COUNTING_STATE, OPT_OUT_KEY } from '../usage.js'
import { createPrivacyActions, privacyView } from './privacyView.js'

const NOT_SAVED = 'Your browser will not remember a choice here, so it resets when you reload.'
const ON_TEXT = 'Counting is on in this browser.'
const OFF_TEXT = 'Counting is off in this browser.'
const BROWSER_OFF_TEXT =
  "Your browser's Global Privacy Control or Do Not Track setting turned counting off. Change that setting in your browser to allow counting."
const SITE_OFF_TEXT = 'Counting is not active on this copy of the app.'

describe('privacyView', () => {
  test.each([
    [COUNTING_STATE.ON, {}, { checked: true, disabled: false, statusText: ON_TEXT }],
    [COUNTING_STATE.OPTED_OUT, {}, { checked: false, disabled: false, statusText: OFF_TEXT }],
    [
      COUNTING_STATE.BROWSER_OFF,
      {},
      { checked: false, disabled: true, statusText: BROWSER_OFF_TEXT },
    ],
    [
      COUNTING_STATE.SITE_OFF,
      { optedOut: false },
      { checked: true, disabled: false, statusText: `${SITE_OFF_TEXT} ${ON_TEXT}` },
    ],
    [
      COUNTING_STATE.SITE_OFF,
      { optedOut: true },
      { checked: false, disabled: false, statusText: `${SITE_OFF_TEXT} ${OFF_TEXT}` },
    ],
  ])('%s %j saved shows %j', (state, extra, expected) => {
    expect(privacyView({ state, saved: true, ...extra })).toEqual({
      ...expected,
      announce: expected.statusText,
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
      expect(view.statusText).toBe(`${text} ${NOT_SAVED}`)
      expect(view.announce).toBe(view.statusText)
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

describe('createPrivacyActions', () => {
  // A stored choice in memory. `write` stores the opt-out; `read` answers what the page shows;
  // `otherTabWrites` changes it the way another tab would, with no call through `write`.
  const storedChoice = (initial = false) => {
    let optedOut = initial
    return {
      write: vi.fn((value) => {
        optedOut = value
        return { saved: true }
      }),
      read: () => ({
        state: optedOut ? COUNTING_STATE.OPTED_OUT : COUNTING_STATE.ON,
        saved: true,
      }),
      otherTabWrites: (value) => {
        optedOut = value
      },
    }
  }

  const actionsFor = (preference) => {
    const show = vi.fn()
    const announce = vi.fn()
    return { show, announce, ...createPrivacyActions({ preference, show, announce }) }
  }

  test.each([
    ['unchecking opts out', false, true, OFF_TEXT],
    ['checking opts back in', true, false, ON_TEXT],
  ])('%s, then shows and announces the stored result', (_name, checked, optedOut, text) => {
    const preference = storedChoice(!optedOut)
    const { toggleCounting, show, announce } = actionsFor(preference)
    toggleCounting(checked)
    expect(preference.write).toHaveBeenCalledExactlyOnceWith(optedOut)
    expect(show).toHaveBeenCalledExactlyOnceWith(preference.read())
    expect(announce).toHaveBeenCalledExactlyOnceWith(text)
  })

  test.each([
    ['the opt-out key', OPT_OUT_KEY],
    ['a storage clear', null],
  ])('another tab changing %s re-reads, silently', (_name, key) => {
    const preference = storedChoice()
    const { followOtherTabs, show, announce } = actionsFor(preference)
    preference.otherTabWrites(true)
    followOtherTabs({ key })
    expect(show).toHaveBeenCalledExactlyOnceWith({ state: COUNTING_STATE.OPTED_OUT, saved: true })
    expect(announce).not.toHaveBeenCalled()
  })

  test('another tab changing some other key changes nothing', () => {
    const { followOtherTabs, show } = actionsFor(storedChoice())
    followOtherTabs({ key: 'aie.something.else' })
    expect(show).not.toHaveBeenCalled()
  })
})
