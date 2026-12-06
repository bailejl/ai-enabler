import { CATALOG_CODES } from '../../flow/diagnostics/problem.js'
import HelpLink from './HelpLink.jsx'
import { HELP_SLUG } from './pages.js'
import { groupProblems, problemHeading } from './problems.js'

// Grouped at import on purpose: a catalog code with a new prefix and no group should fail loudly,
// not render a page that silently omits it. The real-catalog unit test catches it in CI.
const GROUPS = groupProblems(CATALOG_CODES)

/**
 * The problems index: every catalog code under its group's heading, in catalog order, each a link
 * to its page. Renders no `h1`: the view owns the page heading.
 */
export default function ProblemsIndexPage() {
  return GROUPS.map(({ prefix, name, codes }) => (
    <section key={prefix} className="help__group">
      <h2>{name}</h2>
      <ul className="help__list" role="list">
        {codes.map((code) => (
          <li key={code}>
            <HelpLink slug={HELP_SLUG.PROBLEMS} code={code}>
              {problemHeading(code)}
            </HelpLink>
          </li>
        ))}
      </ul>
    </section>
  ))
}
