import { APP_NAME } from './documentTitle.js'
import HelpLink from './help/HelpLink.jsx'
import { HELP_SLUG } from './help/pages.js'
import { APP_VERSION } from './version.js'

const VERSION_TEXT = `${APP_NAME} ${APP_VERSION}`

/**
 * The version footer, one line on every app route: the app's name and version and links to What's
 * new and Help. On the project route, `onLinkClick` is the leave guard's `guardLink`.
 * @param {{ onLinkClick?: (event: Event) => void }} props
 */
export default function Footer({ onLinkClick }) {
  return (
    <footer className="footer">
      <span>{VERSION_TEXT}</span>
      <HelpLink slug={HELP_SLUG.WHATS_NEW} onClick={onLinkClick}>
        What&apos;s new
      </HelpLink>
      <HelpLink onClick={onLinkClick}>Help</HelpLink>
    </footer>
  )
}
