// JSON Lines text from diagnostic console lines: each line is already one JSON record, so the lines
// are joined as they are, never parsed and re-serialized.

const LINE_TERMINATOR = '\n'

/** The lines as JSONL text: each line followed by a newline, or '' when there are no lines. */
export const toJsonl = (lines) => lines.map((line) => `${line}${LINE_TERMINATOR}`).join('')
