import { APP_NAME } from './documentTitle.js'
import { WHATS_NEW_SLUG } from './help/pages.js'
import { ROUTE, toHash } from './routes.js'
import { APP_VERSION } from './version.js'

const VERSION_TEXT = `${APP_NAME} ${APP_VERSION}`
const WHATS_NEW_HASH = toHash({ name: ROUTE.HELP, slug: WHATS_NEW_SLUG })

/**
 * The version footer, one line on every app route: the app's name and version and links to What's
 * new and Help. On the project route, `onLinkClick` is the leave guard's `guardLink`.
 * @param {{ onLinkClick?: (event: Event) => void }} props
 */
export default function Footer({ onLinkClick }) {
  return (
    <footer className="footer">
      <span>{VERSION_TEXT}</span>
      <a href={WHATS_NEW_HASH} onClick={onLinkClick}>
        What&apos;s new
      </a>
      <a href={toHash({ name: ROUTE.HELP })} onClick={onLinkClick}>
        Help
      </a>
    </footer>
  )
}
