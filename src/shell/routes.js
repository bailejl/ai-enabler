// Hash routes for app navigation. This lives in shell/, not flow/, because it maps URLs to
// views rather than modelling a value stream. GitHub Pages serves only index.html, so every
// route sits after the `#`.

import { problemHash } from '../flow/diagnostics/problemHash.js'
import { resolveHelpPath } from './help/pages.js'

export const ROUTE = Object.freeze({ HOME: 'home', PROJECT: 'project', HELP: 'help' })

const HOME_HASH = '#/'
const PROJECT_PREFIX = '#/projects/'
export const HELP_HASH = '#/help'
const HELP_PREFIX = `${HELP_HASH}/`
// One id segment, then at most one trailing slash.
const PROJECT_HASH_PATTERN = new RegExp(`^${PROJECT_PREFIX}([^/]+)/?$`)
// `#/help`, or `#/help/` followed by anything: the path is read segment by segment.
const HELP_HASH_PATTERN = new RegExp(`^${HELP_HASH}(?:/(.*))?$`)

const HOME = Object.freeze({ route: Object.freeze({ name: ROUTE.HOME }), hash: HOME_HASH })
const HELP_INDEX = Object.freeze({
  route: Object.freeze({ name: ROUTE.HELP }),
  hash: HELP_HASH,
})

const decodeSegment = (segment) => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return null
  }
}

// The segments after `#/help/`, with one trailing slash dropped; null when one cannot be decoded.
const helpSegments = (rest) => {
  const split = rest.split('/')
  const segments = split.at(-1) === '' ? split.slice(0, -1) : split
  const decoded = segments.map(decodeSegment)
  return decoded.includes(null) ? null : decoded
}

// Anything under `#/help` that names no page is the index.
const resolveHelpHash = (rest = '') => {
  const segments = helpSegments(rest)
  const resolved = segments && resolveHelpPath(segments)
  if (!resolved?.page) return HELP_INDEX
  const { code } = resolved
  const route = { name: ROUTE.HELP, slug: resolved.page.slug, ...(code && { code }) }
  return { route, hash: toHash(route) }
}

// Returns the route for a `location.hash` value and its canonical hash. A project id keeps
// the spelling it was written with, so a shared link is never re-encoded.
export const resolveHash = (hash) => {
  const help = HELP_HASH_PATTERN.exec(hash)
  if (help) return resolveHelpHash(help[1])
  const match = PROJECT_HASH_PATTERN.exec(hash)
  if (!match) return HOME
  const [, segment] = match
  const id = decodeSegment(segment)
  if (id === null) return HOME
  return { route: { name: ROUTE.PROJECT, id }, hash: `${PROJECT_PREFIX}${segment}` }
}

export const toHash = (route) => {
  if (route.name === ROUTE.PROJECT) return `${PROJECT_PREFIX}${encodeURIComponent(route.id)}`
  if (route.name === ROUTE.HELP) {
    if (route.code) return problemHash(route.code)
    return route.slug ? `${HELP_PREFIX}${route.slug}` : HELP_HASH
  }
  return HOME_HASH
}

// The hash to write in place of a non-canonical one, or null when the hash is already
// canonical. Pure: the caller does the history write.
export const rewriteTarget = (hash) => {
  const canonical = resolveHash(hash).hash
  return canonical === hash ? null : canonical
}
