import { ROUTE, toHash } from '../routes.js'

/**
 * A link to a help page by registry slug, or to the help index with no slug. Every in-app help
 * link is one of these.
 * @param {{ slug?: string, isCurrent?: boolean, onClick?: (event: Event) => void,
 *   className?: string, 'aria-label'?: string, children: import('react').ReactNode }} props
 *   `isCurrent` marks the page on show; `onClick` is the leave guard's `guardLink` on the project
 *   route.
 */
export default function HelpLink({ slug, isCurrent = false, children, ...linkProps }) {
  return (
    <a
      {...linkProps}
      href={toHash({ name: ROUTE.HELP, slug })}
      aria-current={isCurrent ? 'page' : undefined}
    >
      {children}
    </a>
  )
}
