// Conditional writes for the project store. Every stored index entry has a `revision` that each
// write raises by one (an entry stored before revisions counts as 0), so a tab can tell whether
// a project changed since it last read it, even when two tabs write in the same millisecond.

export const PUT_EXPECT = Object.freeze({
  // The id must not be stored yet: a new project.
  absent: 'absent',
  // The id must be stored, at any revision: a deliberate overwrite such as Replace from file.
  present: 'present',
})

export const PUT_CONFLICT = Object.freeze({
  // The project is not stored: it was deleted, for example in another tab.
  missing: 'missing',
  // The project is stored at another revision than expected, or exists when it should not.
  changed: 'changed',
})

/** The revision of a stored index entry: 0 for one stored before revisions. */
export const revisionOf = (entry) => entry.revision ?? 0

/**
 * What a put finds, given the stored index entry (or undefined) and what it expects: a number is
 * the exact revision the writer last saw, PUT_EXPECT.absent or .present, and undefined means any.
 * @returns {{ revision: number, conflict?: undefined } | { conflict: string }} `revision` is the
 *   one the write stores.
 */
export const checkPut = (stored, expect) => {
  if (stored === undefined) {
    if (expect === PUT_EXPECT.absent || expect === undefined) return { revision: 1 }
    return { conflict: PUT_CONFLICT.missing }
  }
  const current = revisionOf(stored)
  const holds =
    expect === undefined ||
    expect === PUT_EXPECT.present ||
    (typeof expect === 'number' && expect === current)
  return holds ? { revision: current + 1 } : { conflict: PUT_CONFLICT.changed }
}
