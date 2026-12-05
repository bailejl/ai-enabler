import { useEffect, useRef } from 'react'
import Announcer from '../Announcer.jsx'
import { toDocumentTitle } from '../Header.jsx'
import { ROUTE, toHash } from '../routes.js'
import StoreNotice from '../StoreNotice.jsx'
import { themeStyle } from '../tokens.js'
import { useAnnouncer } from '../useAnnouncer.js'
import { HELP_BODIES } from './bodies.jsx'
import { HELP_GROUPS, HELP_PAGES, INDEX_TITLE, helpPage, helpTitle } from './pages.js'
import WorksWith, { WORKS_WITH_VARIANT } from './WorksWith.jsx'

// The help index's address, built like every other in-app help link.
const indexHash = toHash({ name: ROUTE.HELP })

const themeProperties = themeStyle()
const homeHash = toHash({ name: ROUTE.HOME })
const pageHash = (entry) => toHash({ name: ROUTE.HELP, slug: entry.slug })

function PageLink({ hash, current, children }) {
  return (
    <a href={hash} aria-current={current ? 'page' : undefined}>
      {children}
    </a>
  )
}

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
              <PageLink hash={pageHash(entry)}>{entry.title}</PageLink>{' '}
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
  const headingRef = useRef(null)
  const bodyRef = useRef(null)
  const { message, announce } = useAnnouncer()
  useEffect(() => {
    document.title = toDocumentTitle(helpTitle(entry))
    headingRef.current?.focus()
  }, [entry])
  const skipToPage = (event) => {
    event.preventDefault()
    bodyRef.current?.focus()
  }
  return (
    <div className="page" style={themeProperties} data-route={ROUTE.HELP}>
      <div className="page__body help">
        <p className="help__wide">
          <a href={entry ? pageHash(entry) : indexHash} className="help__skip" onClick={skipToPage}>
            Skip to page
          </a>{' '}
          <a href={homeHash}>Go to the homepage</a>
        </p>
        <StoreNotice className="help__wide" />
        <nav aria-label="Help pages">
          <ul className="help__list" role="list">
            <li>
              <PageLink hash={indexHash} current={entry === null}>
                {INDEX_TITLE}
              </PageLink>
            </li>
            {HELP_PAGES.map((candidate) => (
              <li key={candidate.slug}>
                <PageLink hash={pageHash(candidate)} current={candidate === entry}>
                  {candidate.title}
                </PageLink>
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
