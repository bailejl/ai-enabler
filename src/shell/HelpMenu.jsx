import HelpLink from './help/HelpLink.jsx'
import { AI_TOOLS_SLUG, INDEX_TITLE, MAP_SLUG, helpPage } from './help/pages.js'

// The index first, then the pages a project's reader needs most, in the order the menu shows them.
const MENU_PAGES = [MAP_SLUG, 'vsm-primer', 'glossary', AI_TOOLS_SLUG]

const MENU_LINKS = Object.freeze([
  { text: INDEX_TITLE, slug: undefined },
  ...MENU_PAGES.map((slug) => ({ text: helpPage(slug).title, slug })),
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
