// The contract between the project store and its adapters, and what a store tells about other
// tabs. Every stored index entry has a `revision` that each write raises by one (an entry stored
// before revisions counts as 0), so a tab can tell whether a project changed since it last read
// it, even when two tabs write in the same millisecond.

/** The project store's catalog codes. */
export const STORE_CODES = Object.freeze({
  // The browser keeps no projects, or the storage could not be reached.
  unavailable: 'STORE_UNAVAILABLE',
  // The browser refused a write.
  writeFailed: 'STORE_WRITE_FAILED',
  // No project is stored under the id.
  projectNotFound: 'STORE_PROJECT_NOT_FOUND',
  // A stored file does not open.
  fileInvalid: 'STORE_FILE_INVALID',
  // A newer version of the app took the storage over.
  tabOutdated: 'STORE_TAB_OUTDATED',
  // Another tab changed a project after this tab read it.
  changedElsewhere: 'STORE_CHANGED_ELSEWHERE',
  // Another tab deleted a project after this tab read it.
  deletedElsewhere: 'STORE_DELETED_ELSEWHERE',
})

/**
 * The `name` of the error an adapter rejects with once a newer version of the app has taken the
 * storage over: every later call of this tab is STORE_TAB_OUTDATED.
 */
export const STORE_OUTDATED_ERROR = 'StoreOutdatedError'

/**
 * The `name` of the error an adapter rejects with once the browser itself has closed the storage
 * (site data cleared, storage evicted): every later call of this tab is STORE_UNAVAILABLE.
 */
export const STORE_CLOSED_ERROR = 'StoreClosedError'

/** Whether a project this tab read is still the stored one (see projectStore's checkFreshness). */
export const FRESHNESS = Object.freeze({
  current: 'current',
  changed: 'changed',
  deleted: 'deleted',
  // This tab never read the project, or the storage could not be read.
  unknown: 'unknown',
})

/** What a put expects to find, besides the exact revision the writer last saw. */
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
 * Removing a project leaves a tombstone, `{ id, revision, removed: true }`, in place of its index
 * entry, so a project later stored under the same id carries on from that revision. Without it a
 * re-imported project would start again at revision 1, and a tab that saw revision 1 of the
 * deleted one could save over it. Adapters list and read a tombstone as not stored.
 */
export const tombstoneOf = (entry) => ({ id: entry.id, revision: revisionOf(entry), removed: true })

/** Whether a stored index entry is a project, not missing and not a tombstone. */
export const isStored = (entry) => entry !== undefined && entry.removed !== true

/**
 * What a put finds, given the stored index entry (undefined or a tombstone when the id holds no
 * project) and its `expectedRevision`: a number is the exact revision the writer last saw,
 * PUT_EXPECT.absent or .present, and undefined means any.
 * @returns {{ revision: number, conflict?: undefined } | { conflict: string }} `revision` is the
 *   one the write stores.
 */
export const checkPut = (stored, expectedRevision) => {
  if (!isStored(stored)) {
    if (expectedRevision === PUT_EXPECT.absent || expectedRevision === undefined) {
      return { revision: (stored === undefined ? 0 : revisionOf(stored)) + 1 }
    }
    return { conflict: PUT_CONFLICT.missing }
  }
  const current = revisionOf(stored)
  const holds =
    expectedRevision === undefined ||
    expectedRevision === PUT_EXPECT.present ||
    (typeof expectedRevision === 'number' && expectedRevision === current)
  return holds ? { revision: current + 1 } : { conflict: PUT_CONFLICT.changed }
}
