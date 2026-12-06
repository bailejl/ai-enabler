import { ROUTE, toHash } from '../routes.js'

// `aria-current` for a link: "page" on the page on show, "true" on the page that holds it.
const currentOf = (isCurrent, isParent) => {
  if (isCurrent) return 'page'
  return isParent ? 'true' : undefined
}

/**
 * A link to a help page by registry slug, or to the help index with no slug. With a `code` (and
 * the problems slug) it links to that code's page. Every in-app help link is one of these.
 * @param {{ slug?: string, code?: string, isCurrent?: boolean, isParent?: boolean,
 *   onClick?: (event: Event) => void, className?: string, 'aria-label'?: string,
 *   children: import('react').ReactNode }} props
 *   `isCurrent` marks the page on show; `isParent` marks a page whose own child is on show;
 *   `onClick` is the leave guard's `guardLink` on the project route.
 */
export default function HelpLink({
  slug,
  code,
  isCurrent = false,
  isParent = false,
  children,
  ...linkProps
}) {
  return (
    <a
      {...linkProps}
      href={toHash({ name: ROUTE.HELP, slug, code })}
      aria-current={currentOf(isCurrent, isParent)}
    >
      {children}
    </a>
  )
}
