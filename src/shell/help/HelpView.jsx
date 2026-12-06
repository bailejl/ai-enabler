import { useRef } from 'react'
import Announcer from '../Announcer.jsx'
import { toDocumentTitle } from '../documentTitle.js'
import RoutePage from '../RoutePage.jsx'
import { ROUTE, toHash } from '../routes.js'
import StoreNotice from '../StoreNotice.jsx'
import { useAnnouncer } from '../useAnnouncer.js'
import { useRouteHeading } from '../useRouteHeading.js'
import { HELP_BODIES } from './bodies.jsx'
import HelpLink from './HelpLink.jsx'
import { HELP_GROUPS, HELP_PAGES, INDEX_TITLE, helpPage, helpTitle } from './pages.js'
import { problemHeading } from './problems.js'
import WorksWith, { WORKS_WITH_VARIANT } from './WorksWith.jsx'

const homeHash = toHash({ name: ROUTE.HOME })

// The registry's pages under their groups. A group with no page yet is left out.
function HelpIndex() {
  return HELP_GROUPS.map((group) => {
    const pages = HELP_PAGES.filter((entry) => entry.group === group)
    if (pages.length === 0) return null
    return (
      <section key={group} className="help__group">
        <h2>{group}</h2>
        <ul className="help__list" role="list">
          {pages.map((entry) => (
            <li key={entry.slug}>
              <HelpLink slug={entry.slug}>{entry.title}</HelpLink>{' '}
              <span className="help__summary">{entry.summary}</span>
            </li>
          ))}
        </ul>
      </section>
    )
  })
}

// The page heading: a problem code's own heading, else the registry page's title, else the index's.
const headingOf = (entry, code) => {
  if (code) return problemHeading(code)
  return entry ? entry.title : INDEX_TITLE
}

/**
 * A help route: the index at `#/help`, one registry page, or one problem code's page. It follows
 * the other pages with no map: no app header, the page's own heading focused when it opens (first
 * load included) and on every hash change that lands on it, its own tab title and announcer, and a
 * way back home.
 * @param {{ slug?: string, code?: string }} props The registry slug, or none for the index; a
 *   catalog code only with the problems slug.
 */
export default function HelpView({ slug, code }) {
  const entry = helpPage(slug)
  const Body = entry ? HELP_BODIES[entry.slug] : HelpIndex
  const headingRef = useRouteHeading(toDocumentTitle(helpTitle(entry, code)))
  const bodyRef = useRef(null)
  const { message, announce } = useAnnouncer()
  const skipToPage = (event) => {
    event.preventDefault()
    bodyRef.current?.focus()
  }
  return (
    <RoutePage routeName={ROUTE.HELP}>
      <div className="page__body help">
        <p className="help__wide">
          <HelpLink slug={entry?.slug} code={code} className="help__skip" onClick={skipToPage}>
            Skip to page
          </HelpLink>{' '}
          <a href={homeHash}>Go to the homepage</a>
        </p>
        <StoreNotice className="help__wide" />
        <nav aria-label="Help pages">
          <ul className="help__list" role="list">
            <li>
              <HelpLink isCurrent={entry === null}>{INDEX_TITLE}</HelpLink>
            </li>
            {HELP_PAGES.map((candidate) => (
              <li key={candidate.slug}>
                <HelpLink
                  slug={candidate.slug}
                  isCurrent={candidate === entry && !code}
                  isParent={candidate === entry && Boolean(code)}
                >
                  {candidate.title}
                </HelpLink>
              </li>
            ))}
          </ul>
        </nav>
        <main ref={bodyRef} tabIndex={-1} className="help__body">
          <h1 ref={headingRef} tabIndex={-1} className="page__heading">
            {headingOf(entry, code)}
          </h1>
          <Body announce={announce} code={code} />
          {entry?.skills.length > 0 && (
            <WorksWith skills={entry.skills} variant={WORKS_WITH_VARIANT.SECTION} />
          )}
        </main>
        <Announcer message={message} />
      </div>
    </RoutePage>
  )
}
