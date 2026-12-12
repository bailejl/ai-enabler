import HelpLink from './help/HelpLink.jsx'
import { HELP_SLUG, helpPage, INDEX_TITLE } from './help/pages.js'

// The index first, then the pages a project's reader needs most, in the order the menu shows them.
const MENU_PAGES = [
  HELP_SLUG.MAP,
  HELP_SLUG.VSM_PRIMER,
  HELP_SLUG.GLOSSARY,
  HELP_SLUG.AI_TOOLS,
  HELP_SLUG.REPORT_A_PROBLEM,
  HELP_SLUG.PRIVACY,
]

const MENU_LINKS = Object.freeze([
  { text: INDEX_TITLE, slug: undefined },
  ...MENU_PAGES.map((slug) => ({ text: helpPage(slug).title, slug })),
])

/**
 * The project route's left Help navigation: links to the help index and six help pages. On the
 * project route, `onLinkClick` is the leave guard's `guardLink`.
 * @param {{ onLinkClick?: (event: Event) => void }} props
 */
export default function HelpMenu({ onLinkClick }) {
  return (
    <nav aria-label="Help" className="menu">
      {/* role="list" keeps list semantics where a browser drops them from a styled list. */}
      <ul className="menu__links" role="list">
        {MENU_LINKS.map(({ text, slug }) => (
          <li key={text}>
            <HelpLink slug={slug} onClick={onLinkClick}>
              {text}
            </HelpLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
