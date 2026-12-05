import { helpPage, INDEX_TITLE } from './help/pages.js'
import { ROUTE, toHash } from './routes.js'

// The index first, then the pages a project's reader needs most, in the order the menu shows them.
const MENU_PAGES = ['map', 'vsm-primer', 'glossary', 'ai-tools']

const MENU_LINKS = Object.freeze([
  { text: INDEX_TITLE, href: toHash({ name: ROUTE.HELP }) },
  ...MENU_PAGES.map((slug) => ({
    text: helpPage(slug).title,
    href: toHash({ name: ROUTE.HELP, slug }),
  })),
])

/**
 * The project route's left Help navigation: links to the help index and four help pages. On the
 * project route, `onLinkClick` is the leave guard's `guardLink`.
 * @param {{ onLinkClick?: (event: Event) => void }} props
 */
export default function HelpMenu({ onLinkClick }) {
  return (
    <nav aria-label="Help" className="menu">
      <ul className="menu__links">
        {MENU_LINKS.map(({ text, href }) => (
          <li key={href}>
            <a href={href} onClick={onLinkClick}>
              {text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
