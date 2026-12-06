import { problem } from './diagnostics/problem.js'
import {
  pickProjectFields,
  serializeProjectFile,
  toProjectFile,
  withContentHash,
} from './projectFile.js'
import {
  FRESHNESS,
  PUT_CONFLICT,
  PUT_EXPECT,
  STORE_CODES,
  STORE_CLOSED_ERROR,
  STORE_OUTDATED_ERROR,
} from './storeRevision.js'

export const SORT = Object.freeze({ modified: 'modified', name: 'name' })

const NAME_COLLATION = { sensitivity: 'base' }

const byId = (left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0)

// Newest first; projects changed at the same moment keep their id order.
const byModifiedNewestFirst = (left, right) =>
  right.modifiedAt.localeCompare(left.modifiedAt) || byId(left, right)

// A to Z, ignoring case and accents; equal names keep their id order.
const byNameAtoZ = (left, right) =>
  left.name.localeCompare(right.name, 'en', NAME_COLLATION) || byId(left, right)

const COMPARATORS = { [SORT.modified]: byModifiedNewestFirst, [SORT.name]: byNameAtoZ }

const succeed = (fields = {}) => ({ ok: true, problems: [], ...fields })

// The id and name are user text, so they travel only in `untrusted`, never in the message.
const failWith = (code, untrusted) => ({ ok: false, problems: [problem(code, { untrusted })] })

// An adapter failure as `code`, unless the adapter says this tab is out of date, or that the
// browser closed the storage.
const ADAPTER_ERROR_CODES = {
  [STORE_OUTDATED_ERROR]: STORE_CODES.tabOutdated,
  [STORE_CLOSED_ERROR]: STORE_CODES.unavailable,
}
const failFrom = (error, code, untrusted) =>
  failWith(
    Object.hasOwn(ADAPTER_ERROR_CODES, error?.name) ? ADAPTER_ERROR_CODES[error.name] : code,
    untrusted,
  )

/**
 * What a save expects to find stored. `lastSeen`: the revision this tab last saw (an ordinary
 * save). `create`: nothing stored, whatever this tab last saw, so an id freed by a delete in
 * another tab can be used again (Import project). `replace`: a stored project at any revision,
 * never one that is not stored (Replace from file, and Import inside an open project).
 */
export const SAVE_MODE = Object.freeze({
  lastSeen: 'lastSeen',
  create: 'create',
  replace: 'replace',
})

// A put refused because the stored project is not the one this tab last saw.
const CONFLICT_CODES = {
  [PUT_CONFLICT.missing]: STORE_CODES.deletedElsewhere,
  [PUT_CONFLICT.changed]: STORE_CODES.changedElsewhere,
}

/**
 * The browser's saved projects over an injected adapter (see memoryStoreAdapter.js for the
 * interface). Every call returns `{ ok, problems, ... }` and never throws.
 *
 * Calls for one project id run one after another in the order they were made, so the newest save
 * is the one stored and a read sees every save made before it. Serializing and hashing happen in
 * that queue too. `list` waits for every pending call before it reads. A failed call never stops
 * the next one.
 *
 * Another tab has its own store over the same storage. Each store remembers the revision of each
 * project it last read or wrote, and a save is stored only when the project is still at that
 * revision; one this store never saw must not be stored yet. A save over a project deleted
 * elsewhere is STORE_DELETED_ELSEWHERE, over one changed elsewhere STORE_CHANGED_ELSEWHERE, and
 * neither stores anything.
 *
 * Adapter failures map to catalog codes: a failed `put` or `remove` is STORE_WRITE_FAILED, a
 * failed `getRecord`, `getFile` or `listIndex` is STORE_UNAVAILABLE, an id that is not stored is
 * STORE_PROJECT_NOT_FOUND, and any call once a newer app took the storage over is
 * STORE_TAB_OUTDATED.
 * @param {object} adapter
 * @param {{ now?: () => Date }} [options] now is injected so modified times are deterministic.
 */
export const createProjectStore = (adapter, { now = () => new Date() } = {}) => {
  const queues = new Map()
  // The revision of each project as this store last read or wrote it.
  const seenRevisions = new Map()

  const enqueue = (id, task) => {
    const previous = queues.get(id) ?? Promise.resolve()
    const result = previous.then(task)
    // A task never rejects (each catches its own adapter errors), but the queue must survive one
    // that does, so the next call still runs.
    const tail = result.catch(() => {})
    queues.set(id, tail)
    tail.then(() => {
      if (queues.get(id) === tail) queues.delete(id)
    })
    return result
  }

  const settled = () => Promise.all(queues.values())

  // Writes `memoryProject` as changed at `changedAt` when the stored project meets `expectedRevision`; runs
  // inside the project's queue.
  const write = async (memoryProject, changedAt, expectedRevision) => {
    const header = pickProjectFields(memoryProject.project)
    const { id, name } = header
    const modifiedAt = changedAt.toISOString()
    try {
      // Hashing needs crypto.subtle, which an insecure origin lacks, so it fails like a write.
      const text = serializeProjectFile(
        await withContentHash(toProjectFile({ ...memoryProject, now: changedAt })),
      )
      const outcome = await adapter.put({ ...header, modifiedAt }, text, { expectedRevision })
      if (outcome.conflict) return failWith(CONFLICT_CODES[outcome.conflict], { id, name })
      seenRevisions.set(id, outcome.revision)
      return succeed({ modifiedAt })
    } catch (error) {
      return failFrom(error, STORE_CODES.writeFailed, { id, name })
    }
  }

  // What a save of `id` expects to find: the revision this store last saw, else nothing stored.
  const lastSeenRevision = (id) =>
    seenRevisions.has(id) ? seenRevisions.get(id) : PUT_EXPECT.absent

  // What each save mode expects to find stored for `id`.
  const SAVE_EXPECTATIONS = {
    [SAVE_MODE.lastSeen]: lastSeenRevision,
    [SAVE_MODE.create]: () => PUT_EXPECT.absent,
    [SAVE_MODE.replace]: () => PUT_EXPECT.present,
  }

  /**
   * Saves the in-memory project (`{ project, nodes, edges }`) in the export form, contentHash
   * included, with `modifiedAt` set to the moment of the call. The index entry carries the
   * project's type, so a list needs no file reads. `mode` is a SAVE_MODE: `lastSeen` by default.
   * @returns {Promise<{ ok: boolean, problems: object[], modifiedAt?: string }>}
   */
  const save = (memoryProject, { mode = SAVE_MODE.lastSeen } = {}) => {
    const changedAt = now()
    const { id } = memoryProject.project
    // Read when the save runs, so it sees every earlier write of this id in this tab.
    return enqueue(id, () => write(memoryProject, changedAt, SAVE_EXPECTATIONS[mode](id)))
  }

  /**
   * Every saved project's index entry, sorted by `sort` (last modified by default).
   * @returns {Promise<{ ok: boolean, problems: object[], projects?: object[] }>}
   */
  const list = async ({ sort = SORT.modified } = {}) => {
    await settled()
    try {
      const entries = await adapter.listIndex()
      return succeed({ projects: [...entries].sort(COMPARATORS[sort] ?? byModifiedNewestFirst) })
    } catch (error) {
      return failFrom(error, STORE_CODES.unavailable, {})
    }
  }

  // Reads the record of `id` inside its queue and remembers its revision.
  const readRecord = async (id) => {
    try {
      const record = await adapter.getRecord(id)
      if (record === undefined) return failWith(STORE_CODES.projectNotFound, { id })
      seenRevisions.set(id, record.revision)
      return succeed({ text: record.text })
    } catch (error) {
      return failFrom(error, STORE_CODES.unavailable, { id })
    }
  }

  /**
   * The stored text of one project. This store's next save of it expects the revision read here.
   * @returns {Promise<{ ok: boolean, problems: object[], text?: string }>}
   */
  const read = (id) => enqueue(id, () => readRecord(id))

  /**
   * Reads project `id`, hands its text to `change`, and saves the project `change` resolves to, in
   * one turn of the project's queue. `change(text)` resolves to `{ ok: true, project }` or a
   * refusal `{ ok: false, problems }`, which is returned and saves nothing. A save another tab made
   * after the read makes the write STORE_CHANGED_ELSEWHERE.
   * @returns {Promise<{ ok: boolean, problems: object[], project?: object }>}
   */
  const update = (id, change) => {
    const changedAt = now()
    return enqueue(id, async () => {
      const record = await readRecord(id)
      if (!record.ok) return record
      // `change` must not call this store for `id`: it runs inside the project's queue.
      const changed = await Promise.resolve()
        .then(() => change(record.text))
        .catch(() => failWith(STORE_CODES.writeFailed, { id }))
      if (!changed.ok) return changed
      const saved = await write(changed.project, changedAt, lastSeenRevision(id))
      return saved.ok ? succeed({ project: changed.project }) : saved
    })
  }

  /**
   * Removes one project and its index entry, whatever its revision: a delete is the user's call.
   * @returns {Promise<{ ok: boolean, problems: object[] }>}
   */
  const remove = (id) =>
    enqueue(id, async () => {
      try {
        if ((await adapter.getFile(id)) === undefined) {
          return failWith(STORE_CODES.projectNotFound, { id })
        }
      } catch (error) {
        return failFrom(error, STORE_CODES.unavailable, { id })
      }
      try {
        await adapter.remove(id)
        seenRevisions.delete(id)
        return succeed()
      } catch (error) {
        return failFrom(error, STORE_CODES.writeFailed, { id })
      }
    })

  /**
   * Whether the stored project `id` is still the one this store last read or wrote, for a tab
   * told that another tab wrote it: FRESHNESS.current, .changed or .deleted, or .unknown when this
   * store never read it or the storage cannot be read. Writes nothing.
   * @returns {Promise<string>}
   */
  const checkFreshness = (id) =>
    enqueue(id, async () => {
      if (!seenRevisions.has(id)) return FRESHNESS.unknown
      try {
        const record = await adapter.getRecord(id)
        if (record === undefined) return FRESHNESS.deleted
        return record.revision === seenRevisions.get(id) ? FRESHNESS.current : FRESHNESS.changed
      } catch {
        return FRESHNESS.unknown
      }
    })

  return { save, list, read, update, remove, checkFreshness }
}
