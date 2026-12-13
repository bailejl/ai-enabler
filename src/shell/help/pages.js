// The help registry: the one list of help pages. The routes, the index, the menu links and the
// tests read it. Pure, and it imports nothing from routes.js (routes.js imports from here).
// Slugs are public URLs: renaming one needs a redirect entry in `resolveHelpPath`.

import { isCatalogCode } from '../../flow/diagnostics/problem.js'

export const HELP_GROUPS = Object.freeze([
  'Get started',
  'Files and links',
  'AI tools',
  'Learn VSM',
  'About',
])

// Every slug the help section will have, in index order. The registry grows toward this list; a
// registered page keeps its place in it.
export const PLANNED_SLUG_ORDER = Object.freeze([
  'projects',
  'map',
  'connections',
  'metrics',
  'import-export',
  'links',
  'ai-tools',
  'vsm-primer',
  'glossary',
  'troubleshooting',
  'report-a-problem',
  'problems',
  'devtools',
  'privacy',
  'whats-new',
])

/** Every registry page's slug. Code names a help page through these, never a bare string. */
export const HELP_SLUG = Object.freeze({
  PROJECTS: 'projects',
  MAP: 'map',
  CONNECTIONS: 'connections',
  METRICS: 'metrics',
  IMPORT_EXPORT: 'import-export',
  LINKS: 'links',
  AI_TOOLS: 'ai-tools',
  VSM_PRIMER: 'vsm-primer',
  GLOSSARY: 'glossary',
  TROUBLESHOOTING: 'troubleshooting',
  REPORT_A_PROBLEM: 'report-a-problem',
  PROBLEMS: 'problems',
  DEVTOOLS: 'devtools',
  PRIVACY: 'privacy',
  WHATS_NEW: 'whats-new',
})

const toPage = ({ slug, title, summary, group, skills = [] }) =>
  Object.freeze({ slug, title, summary, group, skills: Object.freeze([...skills]) })

export const HELP_PAGES = Object.freeze([
  toPage({
    slug: HELP_SLUG.PROJECTS,
    title: 'Projects',
    summary: 'Create, open, rename, duplicate, export and delete projects.',
    group: 'Get started',
  }),
  toPage({
    slug: HELP_SLUG.MAP,
    title: 'The map',
    summary: 'Steps as cards, and how to move, pan and zoom around the map.',
    group: 'Get started',
    skills: ['aie-guide', 'aie-review'],
  }),
  toPage({
    slug: HELP_SLUG.CONNECTIONS,
    title: 'Connect and delete',
    summary: 'Connect steps, the rules for connections, and remove a step or connection.',
    group: 'Get started',
  }),
  toPage({
    slug: HELP_SLUG.METRICS,
    title: 'Metrics',
    summary: 'What each metrics tile shows and what On target, Watch and Needs attention mean.',
    group: 'Get started',
    skills: ['aie-review'],
  }),
  toPage({
    slug: HELP_SLUG.IMPORT_EXPORT,
    title: 'Import and export',
    summary: 'The file format in brief, the question before a replace, and what the notices mean.',
    group: 'Files and links',
    skills: ['aie-guide'],
  }),
  toPage({
    slug: HELP_SLUG.LINKS,
    title: 'Links',
    summary: 'The address of each page, and what a link can and cannot do.',
    group: 'Files and links',
  }),
  toPage({
    slug: HELP_SLUG.AI_TOOLS,
    title: 'AI tools and skills',
    summary:
      'Install the aie plugin, what aie-guide and aie-review do with an example prompt each, the MCP server, ./projects/, llms.txt and AGENTS.md.',
    group: 'AI tools',
  }),
  toPage({
    slug: HELP_SLUG.VSM_PRIMER,
    title: 'VSM primer',
    summary:
      'Value stream and process flow, why each step needs wait, queue and %C&A, working-time units and ranges.',
    group: 'Learn VSM',
  }),
  toPage({
    slug: HELP_SLUG.GLOSSARY,
    title: 'Glossary',
    summary: 'What each term and rating means.',
    group: 'Learn VSM',
  }),
  toPage({
    slug: HELP_SLUG.TROUBLESHOOTING,
    title: 'When something goes wrong',
    summary: 'The crash screen and Reload, the console records, and the problems panel.',
    group: 'About',
  }),
  toPage({
    slug: HELP_SLUG.REPORT_A_PROBLEM,
    title: 'Report a problem',
    summary:
      'Copy or download the diagnostics recorded since this page loaded, then open a new issue.',
    group: 'About',
  }),
  toPage({
    slug: HELP_SLUG.PROBLEMS,
    title: 'Problems',
    summary: 'Every problem code, what it means and what to do.',
    group: 'About',
  }),
  toPage({
    slug: HELP_SLUG.DEVTOOLS,
    title: 'DevTools access',
    summary: 'Let an AI agent read the console records through Chrome DevTools.',
    group: 'About',
  }),
  toPage({
    slug: HELP_SLUG.PRIVACY,
    title: 'Privacy',
    summary: 'What AI Enabler counts, and how to turn it off.',
    group: 'About',
  }),
  toPage({
    slug: HELP_SLUG.WHATS_NEW,
    title: "What's new",
    summary: 'What changed in each version of AI Enabler.',
    group: 'About',
  }),
])

/** The registry page for `slug`, or null. */
export const helpPage = (slug) => HELP_PAGES.find((entry) => entry.slug === slug) ?? null

/** The index's title and heading text; page titles follow it in the tab. */
export const INDEX_TITLE = 'Help'

/**
 * The title text a help view shows in the tab: `Help` for the index, `<Title> · Help` for a page
 * and `<CODE> · Help` for a problem code's page.
 */
export const helpTitle = (entry, code) => {
  if (code) return `${code} · ${INDEX_TITLE}`
  return entry ? `${entry.title} · ${INDEX_TITLE}` : INDEX_TITLE
}

/**
 * Resolves the segments after `#/help` to `{ page }`, `{ page, code }`, `{ index: true }`, or
 * null when they name no page. Slugs are lower case and exact. Only `problems` takes a second
 * segment: a catalog code gives `{ page, code }`, any other extra segment gives the page itself.
 * @param {string[]} segments
 */
export const resolveHelpPath = (segments) => {
  if (segments.length === 0) return { index: true }
  const [slug, ...rest] = segments
  const entry = helpPage(slug)
  if (!entry) return null
  if (slug !== HELP_SLUG.PROBLEMS) return rest.length === 0 ? { page: entry } : null
  return rest.length === 1 && isCatalogCode(rest[0])
    ? { page: entry, code: rest[0] }
    : { page: entry }
}
