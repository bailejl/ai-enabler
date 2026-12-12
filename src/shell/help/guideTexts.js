// Every repair guide's text, by catalog code, bundled with the app. Eager on purpose: the pages
// need no loading state. Only ProblemPage imports this, so the guides stay out of every other
// module's graph.

const CODE_IN_PATH = /([^/]+)\.md$/

// Vite needs literal arguments to import.meta.glob, so Stryker must not mutate them.
// Stryker disable all
const guideModules = import.meta.glob('../../flow/diagnostics/guides/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})
// Stryker restore all

/** `{ CODE: text }` for every guide file; a guide's code is its file name without `.md`. */
export const GUIDE_TEXTS = Object.freeze(
  Object.fromEntries(
    Object.entries(guideModules).map(([path, text]) => [CODE_IN_PATH.exec(path)[1], text]),
  ),
)

/** The guide text for a catalog code. Throws naming the code when it has no guide. */
export const guideText = (code) => {
  if (!Object.hasOwn(GUIDE_TEXTS, code)) throw new Error(`No repair guide for code: ${code}`)
  return GUIDE_TEXTS[code]
}
