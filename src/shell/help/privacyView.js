// What the Privacy page shows for a counting status: the checkbox and the sentence after it. Pure.

import { COUNTING_STATE } from '../usage.js'

const ON_TEXT = 'Counting is on in this browser.'
const OFF_TEXT = 'Counting is off in this browser.'
const NOT_SAVED_TEXT = 'Your browser will not remember a choice here, so it resets when you reload.'

// The status text for each state. A site-off page also says what the stored choice is.
const STATUS_TEXT = Object.freeze({
  [COUNTING_STATE.ON]: ON_TEXT,
  [COUNTING_STATE.OPTED_OUT]: OFF_TEXT,
  [COUNTING_STATE.BROWSER_OFF]:
    "Your browser's Global Privacy Control or Do Not Track setting turned counting off. Change that setting in your browser to allow counting.",
  [COUNTING_STATE.SITE_OFF]: 'Counting is not active on this copy of the app.',
})

/**
 * The checkbox and status line for a counting status. `optedOut` is the stored choice; only a
 * site-off page shows it, because every other state already says whether counting is on.
 * `announce` is what the page's announcer says after a toggle: the status line itself.
 * @param {{ state: string, saved: boolean, optedOut?: boolean }} preference
 * @returns {{ checked: boolean, disabled: boolean, statusText: string, announce: string }}
 */
export const privacyView = ({ state, saved, optedOut = false }) => {
  const isSiteOff = state === COUNTING_STATE.SITE_OFF
  const text = isSiteOff
    ? `${STATUS_TEXT[state]} ${optedOut ? OFF_TEXT : ON_TEXT}`
    : STATUS_TEXT[state]
  const statusText = saved ? text : `${text} ${NOT_SAVED_TEXT}`
  return {
    checked: state === COUNTING_STATE.ON || (isSiteOff && !optedOut),
    disabled: state === COUNTING_STATE.BROWSER_OFF,
    statusText,
    announce: statusText,
  }
}

/**
 * The Privacy page's checkbox handler, as a plain function. `preference` reads and writes the
 * stored choice; `show` puts a read on the page; `announce` speaks. `toggleCounting(checked)`
 * takes the checkbox's new state: checked means counting on, so the stored opt-out is its
 * opposite. It shows and announces a fresh read after the write, so the words match what was
 * stored, not what was asked.
 */
export const createPrivacyActions = ({ preference, show, announce }) => ({
  toggleCounting: (checked) => {
    preference.write(!checked)
    const next = preference.read()
    show(next)
    announce(privacyView(next).announce)
  },
})
