import { useEffect, useState } from 'react'
import { browserStorage, readCountingPreference, writeOptOut } from '../usagePreference.js'
import { COUNTING_STATE } from '../usage.js'
import HelpLink from './HelpLink.jsx'
import { HELP_SLUG } from './pages.js'
import { createPrivacyActions, privacyView } from './privacyView.js'

export const GOATCOUNTER_PRIVACY_URL = 'https://www.goatcounter.com/help/privacy'

const STATUS_ID = 'privacy-status'

// Where there is no browser page (a render outside a browser), nothing is counted.
const NO_PAGE_PREFERENCE = Object.freeze({ state: COUNTING_STATE.SITE_OFF, saved: true })

// The stored choice in this browser. Storage is read on every call.
const BROWSER_PREFERENCE = Object.freeze({
  read: () => (globalThis.location ? readCountingPreference() : NO_PAGE_PREFERENCE),
  write: (optedOut) => writeOptOut(browserStorage(), optedOut),
})

/**
 * The Privacy help page: what is counted, what is never sent, what GoatCounter sees, and the
 * opt-out checkbox. The checkbox stays mounted across status changes, so focus stays on it, and a
 * toggle announces the new status once. Another tab's change shows through the `storage` event.
 * @param {{ announce: (text: string) => void,
 *   preference?: { read: () => object, write: (optedOut: boolean) => object } }} props
 *   `preference` is the stored choice; tests pass a fake.
 */
export default function PrivacyPage({ announce, preference = BROWSER_PREFERENCE }) {
  const [current, setCurrent] = useState(preference.read)
  const { toggleCounting } = createPrivacyActions({ preference, show: setCurrent, announce })
  useEffect(() => {
    const { followOtherTabs } = createPrivacyActions({ preference, show: setCurrent, announce })
    window.addEventListener('storage', followOtherTabs)
    return () => window.removeEventListener('storage', followOtherTabs)
  }, [preference, announce])
  const view = privacyView(current)
  return (
    <>
      <section>
        <h2>What is counted</h2>
        <p>
          Pages, features and problem codes are counted through GoatCounter. A problem&apos;s code
          counts once per page load.{' '}
          <HelpLink slug={HELP_SLUG.REPORT_A_PROBLEM}>Report a problem</HelpLink> lists the codes.
        </p>
      </section>
      <section>
        <h2>What is never sent</h2>
        <p>Map contents, names, IDs, and problem messages and details are never sent.</p>
      </section>
      <section>
        <h2>What GoatCounter sees</h2>
        <p>
          GoatCounter sees what any web request carries: your IP address and browser type. The
          counts themselves hold no name or ID.
        </p>
        <p>
          <a href={GOATCOUNTER_PRIVACY_URL} target="_blank" rel="noopener noreferrer">
            GoatCounter&apos;s privacy page (opens in a new tab)
          </a>
        </p>
      </section>
      <section>
        <h2>Your choice</h2>
        <p>
          <label>
            <input
              type="checkbox"
              checked={view.checked}
              disabled={view.disabled}
              onChange={(event) => toggleCounting(event.target.checked)}
              aria-describedby={STATUS_ID}
            />{' '}
            Count the pages, features and problem codes I use
          </label>
        </p>
        <p id={STATUS_ID}>{view.statusText}</p>
      </section>
    </>
  )
}
