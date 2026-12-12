// How the problems page groups and names catalog codes. Pure: it imports from src/flow only and
// never pages.js, so the route and the page can both import it without a cycle.

import { catalogEntry } from '../../flow/diagnostics/problem.js'

/** The groups on the problems index, in display order. A code's prefix is the text before `_`. */
export const PROBLEM_GROUPS = Object.freeze(
  [
    ['FILE', 'File'],
    ['STEP', 'Step'],
    ['CONN', 'Connection'],
    ['MARK', 'AI mark'],
    ['CMD', 'Command'],
    ['GATE', 'Gate'],
    ['APP', 'App'],
    ['STORE', 'Storage'],
    ['USAGE', 'Usage'],
  ].map(([prefix, name]) => Object.freeze({ prefix, name })),
)

const prefixOf = (code) => code.split('_')[0]

/**
 * Splits `codes` into the non-empty groups, in group order, each keeping the order `codes` came
 * in. Throws naming a code whose prefix no group has, so a new prefix cannot drop out of the index.
 * @param {string[]} codes
 */
export const groupProblems = (codes) => {
  const unknown = codes.find(
    (code) => !PROBLEM_GROUPS.some(({ prefix }) => prefix === prefixOf(code)),
  )
  if (unknown !== undefined) throw new Error(`No problem group for code: ${unknown}`)
  return PROBLEM_GROUPS.map(({ prefix, name }) => ({
    prefix,
    name,
    codes: codes.filter((code) => prefixOf(code) === prefix),
  })).filter(({ codes: members }) => members.length > 0)
}

/** The heading a code carries: `CONN_LOOP: <title>`. Throws on a code outside the catalog. */
export const problemHeading = (code) => `${code}: ${catalogEntry(code).title}`
