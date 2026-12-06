import { Fragment } from 'react'
import { parseGuide } from '../../flow/diagnostics/guideBlocks.js'
import { catalogEntry } from '../../flow/diagnostics/problem.js'
import HelpLink from './HelpLink.jsx'
import { guideText } from './guideTexts.js'
import { HELP_SLUG } from './pages.js'

// The guide's parts, blocks and items are read-only lists that never reorder, so an index is a
// stable key.

// A line's parts as React text and `code` elements. Only React text: a guide's `<` stays a `<`.
function InlineParts({ parts }) {
  return parts.map((part, index) =>
    part.code === undefined ? (
      <Fragment key={index}>{part.text}</Fragment>
    ) : (
      <code key={index}>{part.code}</code>
    ),
  )
}

function GuideBlock({ block }) {
  if (block.type === 'list') {
    return (
      <ol>
        {block.items.map((parts, index) => (
          <li key={index}>
            <InlineParts parts={parts} />
          </li>
        ))}
      </ol>
    )
  }
  return (
    <p>
      <InlineParts parts={block.parts} />
    </p>
  )
}

/**
 * A repair guide's sections as `h3` headings, each followed by its paragraphs and numbered lists.
 * @param {{ text: string }} props The guide's text.
 */
export function GuideSections({ text }) {
  return parseGuide(text).map(({ heading, blocks }) => (
    <section key={heading}>
      <h3>{heading}</h3>
      {blocks.map((block, index) => (
        <GuideBlock key={index} block={block} />
      ))}
    </section>
  ))
}

/**
 * One problem code's page: what happened and what to do from the catalog, a way back to the
 * index, and the repair guide for AI tools. Renders no `h1`: the view owns the page heading.
 * @param {{ code: string }} props A catalog code.
 */
export default function ProblemPage({ code }) {
  const { summary, fix } = catalogEntry(code)
  return (
    <>
      <section>
        <h2>What happened</h2>
        <p>{summary}</p>
      </section>
      <section>
        <h2>What to do</h2>
        <p>{fix}</p>
      </section>
      <p>
        <HelpLink slug={HELP_SLUG.PROBLEMS}>All problems</HelpLink>
      </p>
      <section>
        <h2>For AI tools</h2>
        <GuideSections text={guideText(code)} />
      </section>
    </>
  )
}
