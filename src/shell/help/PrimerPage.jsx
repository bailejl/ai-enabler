import { NO_VALUE_TEXT } from '../../flow/duration.js'
import HelpLink from './HelpLink.jsx'
import { HELP_SLUG } from './pages.js'

/** The VSM primer help page: the conventions the app relies on, in four sections. */
export default function PrimerPage() {
  return (
    <>
      <section>
        <h2>Value stream or process flow</h2>
        <p>
          A process flow shows the steps of some work and the order they follow. A value stream map
          adds numbers to each step, so you can see where time is spent and where it is lost.
        </p>
        <p>
          Process time alone does not tell you where work is slow. Each step also needs these three
          values, which show where work waits and where it comes back:
        </p>
        <ul>
          <li>
            Wait. The app shows PT (process time) and LT (lead time). Lead time includes waiting, so
            the wait at a step is its LT minus its PT. A long wait next to a short PT shows work
            sitting still.
          </li>
          <li>
            Queue. The number of items waiting at the step. A step with items waiting shows a Q
            badge.
          </li>
          <li>
            %C&amp;A. How much of the step's output needs no rework downstream. A low value shows a
            step whose output keeps coming back.
          </li>
        </ul>
        <p>
          The app says "step". VSM books and some people say "box". The two mean the same thing.
        </p>
      </section>
      <section>
        <h2>Percent complete and accurate</h2>
        <p>
          %C&amp;A is the share of a step's output that needs no rework downstream. It is a percent
          from 0 to 100, and a step card shows it as a whole percent.
        </p>
        <p>
          One step's %C&amp;A is not the whole story. Multiplying every step's %C&amp;A gives the
          First pass yield, the share of items that pass the whole stream without rework. See{' '}
          <HelpLink slug={HELP_SLUG.METRICS}>Metrics</HelpLink> for the tiles, and the{' '}
          <HelpLink slug={HELP_SLUG.GLOSSARY}>Glossary</HelpLink> for each term.
        </p>
      </section>
      <section>
        <h2>Units</h2>
        <p>
          PT and LT are whole minutes of working time, not calendar time. A working day is 8 hours,
          a week is 5 days and a month is 4 weeks, so 1 hour is 60 minutes, 1 day is 480, 1 week is
          2400 and 1 month is 9600.
        </p>
        <p>
          A project file holds the number of minutes, for example 2400 for one week, and no unit
          text. A step card shows days (d), hours (h) and minutes (m): the largest unit and the one
          after it, leaving out a zero. So 2400 minutes shows as 5d, 90 minutes as 1h 30m, and 510
          minutes as 1d (the 30m is not shown). A value that isn't set shows {NO_VALUE_TEXT}.
        </p>
        <p>
          Queue and batch size are counts of items, and %C&amp;A is a percent. They are not
          durations.
        </p>
      </section>
      <section>
        <h2>Ranges</h2>
        <p>
          Real work seldom takes the same time every time, so a range, such as 2 to 6 hours, can
          describe a step better than one number. The app takes one value per field today.
        </p>
        <p>
          Until it takes ranges, give each field the number you would plan with, such as the typical
          time or the average of what you saw.
        </p>
      </section>
    </>
  )
}
