// Connects the diagnostics sink to the usage sender, so a problem the app records is counted by its
// code. The two modules never import each other: this is the one place they meet.

/**
 * Counts each recorded problem's code with `countProblem`. `onRecord` is the sink's subscribe
 * function. Answers the unsubscribe function.
 */
export const wireProblemCounts = ({ onRecord, countProblem }) => onRecord(countProblem)
