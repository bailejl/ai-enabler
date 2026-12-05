import { themeStyle } from './tokens.js'

const themeProperties = themeStyle()

/**
 * The outer box of a page route with no map (the homepage, a help page, a project that cannot
 * open): the page layout, the theme and the route's name for styles and tests.
 * @param {{ route: string, children: import('react').ReactNode }} props
 */
export default function RoutePage({ route, children }) {
  return (
    <div className="page" style={themeProperties} data-route={route}>
      {children}
    </div>
  )
}
