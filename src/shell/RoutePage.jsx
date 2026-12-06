import { themeStyle } from './tokens.js'

const themeProperties = themeStyle()

/**
 * The outer box of a page route with no map (the homepage, a help page, a project that cannot
 * open): the page layout, the theme and the route's name for styles and tests.
 * @param {{ routeName: string, children: import('react').ReactNode }} props `routeName` is a
 *   `ROUTE` value.
 */
export default function RoutePage({ routeName, children }) {
  return (
    <div className="page" style={themeProperties} data-route={routeName}>
      {children}
    </div>
  )
}
