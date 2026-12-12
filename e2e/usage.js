// Captures the usage counts a page sends, so an e2e spec can assert on them. No request leaves the
// machine: GoatCounter's endpoint is answered here with a 204. This file holds no assertions.

import { COUNT_ENDPOINT, FORCE_SITE_GLOBAL } from '../src/shell/usage.js'

const COUNT_ROUTE = `${new URL(COUNT_ENDPOINT).origin}/**`

// `{ p, t, e? }` for one count URL; `e` is only present on an event.
const parseCount = (url) => {
  const params = new URL(url).searchParams
  return { p: params.get('p'), t: params.get('t'), ...(params.has('e') && { e: params.get('e') }) }
}

/**
 * Routes the GoatCounter endpoint to a 204 and collects each count the page sends. Call it before
 * the first `page.goto`. With `force`, the page treats this copy of the app as the production
 * site, so counting is on (dev server only); without it, nothing counts on localhost. With
 * `block`, each request is still captured but then aborted, so the page's fetch rejects as it does
 * behind a content blocker. The abort reason is `aborted`: with `blockedbyclient`, this suite saw
 * Chromium log the failure to the console as an uncoded error, which the diagnostics gate rejects.
 * Returns the captured counts: an array that fills as requests arrive, each `{ p, t, e? }`.
 */
export const captureCounts = async (page, { force = false, block = false } = {}) => {
  const counts = []
  if (force) await page.addInitScript((name) => (globalThis[name] = true), FORCE_SITE_GLOBAL)
  await page.route(COUNT_ROUTE, (route) => {
    counts.push(parseCount(route.request().url()))
    return block ? route.abort('aborted') : route.fulfill({ status: 204 })
  })
  return counts
}
