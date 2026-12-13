import { resolveHash, rewriteTarget } from './routes.js'

// Follows `location.hash`: rewrites a non-canonical hash in place, hands the route to `setRoute`,
// then counts one page view for it. `countPage` runs last and once per call, so a rewritten hash
// counts once, as its canonical route. The caller decides when to sync, so a held hash change
// never reaches here. Browser pieces are injected so this is tested with plain fakes.
export const createRouteSync =
  ({ location, history, setRoute, countPage }) =>
  () => {
    const { hash } = location
    const target = rewriteTarget(hash)
    if (target !== null) history.replaceState(history.state, '', target)
    const { route } = resolveHash(hash)
    setRoute(route)
    countPage(route)
  }

// A hashchange the guards hold syncs nothing, so it counts nothing; otherwise the route follows.
export const createRouteFollow =
  ({ runGuards, sync }) =>
  (event) => {
    if (!runGuards(event)) sync()
  }

// Wraps `countPage` so one `location.href` is never counted twice in a row, as when React
// StrictMode runs the mount effect twice. Use it for the mount sync only: a followed hash change
// may be rewritten back to the href already counted, and still counts. Keep the wrapper where a
// re-run keeps it.
export const countOncePerHref = (location, countPage) => {
  let last
  return (route) => {
    if (location.href === last) return
    last = location.href
    countPage(route)
  }
}
