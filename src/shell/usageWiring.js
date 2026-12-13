// Connects the diagnostics sink to the usage sender, so a problem the app records is counted by its
// code. `diagnostics.js` never imports the sender (the sender imports diagnostics to record
// `USAGE_SEND_FAILED`), so this is the one place problem records reach the sender.

/**
 * Counts each recorded problem's code with `countProblem`. `onRecord` is the sink's subscribe
 * function. Answers the unsubscribe function.
 */
export const wireProblemCounts = ({ onRecord, countProblem }) => onRecord(countProblem)
