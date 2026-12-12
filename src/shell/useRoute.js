import { useEffect, useState } from 'react'
import { resolveHash } from './routes.js'
import { countOncePerHref, createRouteFollow, createRouteSync } from './routeSync.js'
import { countPage } from './usageSender.js'

// Hash changes a page may hold before the route follows them (see useLeaveGuard). A guard gets
// the hashchange event and returns true to keep the current route.
const routeGuards = new Set()

/** Adds a route guard; returns the function that removes it. */
export const addRouteGuard = (guard) => {
  routeGuards.add(guard)
  return () => routeGuards.delete(guard)
}

// Runs the guards in turn until one holds the change; true when one did.
const runRouteGuards = (event) => [...routeGuards].some((guard) => guard(event))

// The current hash route. A non-canonical hash is rewritten in place after mount and on every
// hashchange, so a bad link on load adds no history entry, and a bad hash typed later is
// overwritten in the entry the browser just added. Render itself stays pure.
export const useRoute = () => {
  const [route, setRoute] = useState(() => resolveHash(window.location.hash).route)

  // Kept in state so StrictMode's second mount effect shares it and does not recount the load.
  const [countMountOnce] = useState(() => countOncePerHref(window.location, countPage))

  useEffect(() => {
    const syncWith = (count) =>
      createRouteSync({
        location: window.location,
        history: window.history,
        setRoute,
        countPage: count,
      })
    // Only the mount sync is deduped; every followed hash change counts, even one rewritten back
    // to the href already shown.
    syncWith(countMountOnce)()
    const follow = createRouteFollow({ runGuards: runRouteGuards, sync: syncWith(countPage) })
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [countMountOnce])

  return route
}
