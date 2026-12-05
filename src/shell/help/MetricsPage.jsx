import { NO_VALUE_TEXT } from '../../flow/duration.js'
import { STATUS_LABELS, toMetricTiles } from '../../flow/metrics.js'
import { glossary } from '../glossary.js'

// The tiles the glossary has no entry for, by tile key.
const OWN_DEFINITIONS = Object.freeze({
  totalLeadTime: 'Sum of the LT of all steps',
  totalProcessTime: 'Sum of the PT of all steps',
  steps: 'Number of steps on the map',
})

const definitionOfTerm = (term) => glossary.find((entry) => entry.term === term)?.definition

// An empty map still lists every tile, so this is the whole list.
const TILES = toMetricTiles([])

/** The Metrics help page: each tile of the metrics bar, and what each rating means. */
export default function MetricsPage() {
  return (
    <>
      <section>
        <h2>The metrics bar</h2>
        <p>
          The metrics bar sits above the map and updates as the steps change. A tile shows{' '}
          {NO_VALUE_TEXT} when the map has nothing to work it out from.
        </p>
        <dl className="help__terms">
          {TILES.map(({ key, label }) => (
            <div key={key} className="help__term">
              <dt>{label}</dt>
              <dd>{definitionOfTerm(label) ?? OWN_DEFINITIONS[key]}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2>Ratings</h2>
        <p>Some tiles show a rating next to their value:</p>
        <dl className="help__terms">
          {Object.values(STATUS_LABELS).map((rating) => (
            <div key={rating} className="help__term">
              <dt>{rating}</dt>
              <dd>{definitionOfTerm(rating)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  )
}
