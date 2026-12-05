import { useRef } from 'react'
import Announcer from '../Announcer.jsx'
import { toDocumentTitle } from '../documentTitle.js'
import { ROUTE, toHash } from '../routes.js'
import StoreNotice from '../StoreNotice.jsx'
import { themeStyle } from '../tokens.js'
import { useAnnouncer } from '../useAnnouncer.js'
import { useRouteHeading } from '../useRouteHeading.js'
import { HELP_BODIES } from './bodies.jsx'
import HelpLink from './HelpLink.jsx'
import { HELP_GROUPS, HELP_PAGES, INDEX_TITLE, helpPage, helpTitle } from './pages.js'
import WorksWith, { WORKS_WITH_VARIANT } from './WorksWith.jsx'

const themeProperties = themeStyle()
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

/**
 * A help route: the index at `#/help`, or one registry page. It follows the other pages with no
 * map: no app header, the page's own heading focused when it opens (first load included) and on
 * every hash change that lands on it, its own tab title and announcer, and a way back home.
 * @param {{ slug?: string }} props The registry slug, or none for the index.
 */
export default function HelpView({ slug }) {
  const entry = helpPage(slug)
  const Body = entry ? HELP_BODIES[entry.slug] : HelpIndex
  const headingRef = useRouteHeading(toDocumentTitle(helpTitle(entry)))
  const bodyRef = useRef(null)
  const { message, announce } = useAnnouncer()
  const skipToPage = (event) => {
    event.preventDefault()
    bodyRef.current?.focus()
  }
  return (
    <div className="page" style={themeProperties} data-route={ROUTE.HELP}>
      <div className="page__body help">
        <p className="help__wide">
          <HelpLink slug={entry?.slug} className="help__skip" onClick={skipToPage}>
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
                <HelpLink slug={candidate.slug} isCurrent={candidate === entry}>
                  {candidate.title}
                </HelpLink>
              </li>
            ))}
          </ul>
        </nav>
        <main ref={bodyRef} tabIndex={-1} className="help__body">
          <h1 ref={headingRef} tabIndex={-1} className="page__heading">
            {entry ? entry.title : INDEX_TITLE}
          </h1>
          <Body announce={announce} />
          {entry?.skills.length > 0 && (
            <WorksWith skills={entry.skills} variant={WORKS_WITH_VARIANT.SECTION} />
          )}
        </main>
        <Announcer message={message} />
      </div>
    </div>
  )
}
