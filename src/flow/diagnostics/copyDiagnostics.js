// The words the Report a problem page uses for diagnostics. Pure; the page shares the labels.
import { COPIED } from '../copyOutcome.js'
import { formatCount } from '../text.js'

export const COPY_LABEL = 'Copy diagnostics'
export const DOWNLOAD_LABEL = 'Download diagnostics'
export const EMPTY_HINT = 'Reproduce the problem, then come back here.'

const NOUN = 'diagnostic'

export const describeReady = (count) =>
  count > 0
    ? `${formatCount(count, NOUN)} ready`
    : `No problems recorded since this page loaded. ${EMPTY_HINT}`

// Any outcome other than 'copied' is the failure text.
export const describeCopy = (outcome, count) =>
  outcome === COPIED
    ? `Copied ${formatCount(count, NOUN)}`
    : `Copy did not work. Use "${DOWNLOAD_LABEL}" instead.`

// The browser cannot say whether the file was saved, only that the download started.
export const describeDownload = (count) => `Download started: ${formatCount(count, NOUN)}`
