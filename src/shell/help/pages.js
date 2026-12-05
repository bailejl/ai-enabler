// The help registry: the one list of help pages. The routes, the index, the menu links and the
// tests read it. Pure, and it imports nothing from routes.js (routes.js imports from here).
// Slugs are public URLs: renaming one needs a redirect entry in `resolveHelpPath`.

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
  'whats-new',
])

// The first path segment D3 will serve as `problems/<code>`; it never names a registry page.
const PROBLEMS_SEGMENT = 'problems'

/** The What's new page's slug: the footer links to it. */
export const WHATS_NEW_SLUG = 'whats-new'
/** The map page's slug: the header's Works with chips link to it. */
export const MAP_SLUG = 'map'
/** The AI tools and skills page's slug: each Works with section links to its install steps. */
export const AI_TOOLS_SLUG = 'ai-tools'

const toPage = ({ slug, title, summary, group, skills = [] }) =>
  Object.freeze({ slug, title, summary, group, skills: Object.freeze([...skills]) })

export const HELP_PAGES = Object.freeze([
  toPage({
    slug: 'projects',
    title: 'Projects',
    summary: 'Create, open, rename, duplicate, export and delete projects.',
    group: 'Get started',
  }),
  toPage({
    slug: MAP_SLUG,
    title: 'The map',
    summary: 'Steps as cards, and how to move, pan and zoom around the map.',
    group: 'Get started',
    skills: ['aie-guide', 'aie-review'],
  }),
  toPage({
    slug: 'connections',
    title: 'Connect and delete',
    summary: 'Connect steps, the rules for connections, and remove a step or connection.',
    group: 'Get started',
  }),
  toPage({
    slug: 'metrics',
    title: 'Metrics',
    summary: 'What each metrics tile shows and what On target, Watch and Needs attention mean.',
    group: 'Get started',
    skills: ['aie-review'],
  }),
  toPage({
    slug: 'import-export',
    title: 'Import and export',
    summary: 'The file format in brief, the question before a replace, and what the notices mean.',
    group: 'Files and links',
    skills: ['aie-guide'],
  }),
  toPage({
    slug: 'links',
    title: 'Links',
    summary: 'The address of each page, and what a link can and cannot do.',
    group: 'Files and links',
  }),
  toPage({
    slug: AI_TOOLS_SLUG,
    title: 'AI tools and skills',
    summary:
      'Install the aie plugin, what aie-guide and aie-review do with an example prompt each, the MCP server, ./projects/, llms.txt and AGENTS.md.',
    group: 'AI tools',
  }),
  toPage({
    slug: 'vsm-primer',
    title: 'VSM primer',
    summary:
      'Value stream and process flow, why each step needs wait, queue and %C&A, working-time units and ranges.',
    group: 'Learn VSM',
  }),
  toPage({
    slug: 'glossary',
    title: 'Glossary',
    summary: 'What each term and rating means.',
    group: 'Learn VSM',
  }),
  toPage({
    slug: 'troubleshooting',
    title: 'When something goes wrong',
    summary: 'The crash screen and Reload, the console records, and the problems panel.',
    group: 'About',
  }),
  toPage({
    slug: WHATS_NEW_SLUG,
    title: "What's new",
    summary: 'What changed in each version of AI Enabler.',
    group: 'About',
  }),
])

/** The registry page for `slug`, or null. */
export const helpPage = (slug) => HELP_PAGES.find((entry) => entry.slug === slug) ?? null

/** The index's title and heading text; page titles follow it in the tab. */
export const INDEX_TITLE = 'Help'

/** The title text a help view shows in the tab: `Help` for the index, `<Title> · Help` for a page. */
export const helpTitle = (entry) => (entry ? `${entry.title} · ${INDEX_TITLE}` : INDEX_TITLE)

/**
 * Resolves the segments after `#/help` to `{ page }`, `{ index: true }`, or null when they name
 * no page. Slugs are lower case and exact; `problems` is reserved.
 * @param {string[]} segments
 */
export const resolveHelpPath = (segments) => {
  if (segments.length === 0) return { index: true }
  const [slug] = segments
  if (segments.length > 1 || slug === PROBLEMS_SEGMENT) return null
  const entry = helpPage(slug)
  return entry ? { page: entry } : null
}
