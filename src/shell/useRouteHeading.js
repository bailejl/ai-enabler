import { useEffect, useRef } from 'react'

/**
 * A page route's heading: sets the tab title and focuses the heading when the page opens (first
 * load included) and again whenever the title changes. Attach the returned ref to the page's h1,
 * which needs `tabIndex={-1}`.
 * @param {string} documentTitle The whole tab title.
 * @returns {import('react').RefObject<HTMLHeadingElement>}
 */
export const useRouteHeading = (documentTitle) => {
  const headingRef = useRef(null)
  useEffect(() => {
    document.title = documentTitle
    headingRef.current?.focus()
  }, [documentTitle])
  return headingRef
}
