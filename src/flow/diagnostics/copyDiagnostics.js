// The words the Report a problem page uses for diagnostics. Pure; the page shares the labels.
import { formatCount } from '../text.js'

export const COPY_LABEL = 'Copy diagnostics'
export const DOWNLOAD_LABEL = 'Download diagnostics'
export const EMPTY_HINT = 'Reproduce the problem, then come back here.'

// Match src/shell/help/copyOutcome.js. src/flow must not import src/shell.
const COPIED = 'copied'

const NOUN = 'diagnostic'

export const describeReady = (count) =>
  count > 0 ? `${formatCount(count, NOUN)} ready` : 'No problems recorded since this page loaded.'

// Any outcome other than 'copied' is the failure text.
export const describeCopy = (outcome, count) =>
  outcome === COPIED
    ? `Copied ${formatCount(count, NOUN)}`
    : `Copy did not work. Use "${DOWNLOAD_LABEL}" instead.`
