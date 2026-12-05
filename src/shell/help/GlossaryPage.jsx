import { glossary } from '../glossary.js'

/** The help page for the glossary: every `glossary.js` entry as a term and its definition. */
export default function GlossaryPage() {
  return (
    <dl className="help__terms">
      {glossary.map(({ term, definition }) => (
        <div key={term} className="help__term">
          <dt>{term}</dt>
          <dd>{definition}</dd>
        </div>
      ))}
    </dl>
  )
}
