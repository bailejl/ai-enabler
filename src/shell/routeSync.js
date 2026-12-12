import { resolveHash } from './routes.js'

// Follows `location.hash`: rewrites a non-canonical hash in place, hands the route to `setRoute`,
// then counts one page view for it. `countPage` runs last and once per call, so a rewritten hash
// counts once, as its canonical route. The caller decides when to sync, so a held hash change
// never reaches here. Browser pieces are injected so this is tested with plain fakes.
export const createRouteSync =
  ({ location, history, setRoute, countPage }) =>
  () => {
    const { hash } = location
    const { route, hash: canonical } = resolveHash(hash)
    if (canonical !== hash) history.replaceState(history.state, '', canonical)
    setRoute(route)
    countPage(route)
  }
