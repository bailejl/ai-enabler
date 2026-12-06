/**
 * A help page's list of terms, each with its definition.
 * @param {{ terms: { term: string, definition: string }[] }} props One entry per term; each term
 *   is unique in its list.
 */
export default function TermList({ terms }) {
  return (
    <dl className="help__terms">
      {terms.map(({ term, definition }) => (
        <div key={term} className="help__term">
          <dt>{term}</dt>
          <dd>{definition}</dd>
        </div>
      ))}
    </dl>
  )
}
