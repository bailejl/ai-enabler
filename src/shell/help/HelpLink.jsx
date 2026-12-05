import { ROUTE, toHash } from '../routes.js'

/** A link to another help page, by registry slug. */
export default function HelpLink({ slug, children }) {
  return <a href={toHash({ name: ROUTE.HELP, slug })}>{children}</a>
}
