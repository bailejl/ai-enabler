import { applyCommand } from './commands/index.js'
import { problem } from './diagnostics/problem.js'
import { parseImport } from './importFile.js'
import { projectFileName, toExportDownload, toMemoryProject } from './projectFile.js'
import { convertProjectType } from './projectType.js'
import { SAVE_MODE } from './projectStore.js'
import { STORE_CODES } from './storeRevision.js'
import { validateProjectFile } from './schema/validate.js'

const COPY_SUFFIX = ' (copy)'
// The suffix of a copy made as another type, such as " (office copy)".
const typedCopySuffix = (type) => ` (${type} copy)`

/**
 * The name Duplicate gives a copy of the project `name`: "<name> (copy)", or with a `type`,
 * "<name> (<type> copy)".
 * @param {string} name
 * @param {string} [type] The type the copy is made as, when it differs from the source's.
 */
export const copyName = (name, type) =>
  `${name}${type === undefined ? COPY_SUFFIX : typedCopySuffix(type)}`

// A copy of `source` with a new id and its copy name. With a `type` it is converted to that type;
// without, it keeps the source's type.
const copyOf = (source, id, type) => {
  const copy = type === undefined ? source : convertProjectType(source, type)
  return { ...copy, project: { ...copy.project, id, name: copyName(source.project.name, type) } }
}

/** The id an imported file is saved under: its own, unless a saved project already has it. */
export const chooseImportId = (fileId, takenIds, newId) =>
  takenIds.includes(fileId) ? newId() : fileId

/**
 * The library rules over a project store (see projectStore.js). Every call returns
 * `{ ok, problems, ... }` and never throws.
 * @param {ReturnType<typeof import('./projectStore.js').createProjectStore>} store
 * @param {{ newId?: () => string, now?: () => Date }} [options] injected so ids and export times
 *   are deterministic in tests.
 */
export const createProjectLibrary = (
  store,
  { newId = () => crypto.randomUUID(), now = () => new Date() } = {},
) => {
  // Imports choose their id and save in one turn each, so two imports of one id cannot both
  // find it free.
  const importTurns = { last: Promise.resolve() }
  const inImportTurn = (task) => {
    const turn = importTurns.last.then(task)
    importTurns.last = turn.catch(() => undefined)
    return turn
  }

  // The index entry for `id`, for the name a page shows when the file cannot be opened.
  const entryFor = async (id) => {
    const listed = await store.list()
    return listed.ok ? listed.projects.find((entry) => entry.id === id) : undefined
  }

  /**
   * Opens a stored project through the import pipeline, so an older file upgrades. Writes nothing.
   * A file that fails the pipeline is STORE_FILE_INVALID, followed by the pipeline's problems, and
   * `name` is the index entry's name when there is one.
   * @returns {Promise<{ ok: boolean, problems: object[], project?: object, name?: string }>}
   */
  const open = async (id) => {
    const read = await store.read(id)
    return read.ok ? openText(id, read.text) : read
  }

  // Opens text already read from the store as project `id`; see `open`.
  const openText = async (id, text) => {
    const imported = await parseImport(text)
    if (imported.ok) return { ok: true, problems: [], project: toMemoryProject(imported.file) }
    return unopenableFailure(id, imported.problems)
  }

  // A stored file of project `id` that failed the import pipeline with `problems`. It reads the
  // list for the name, so it must run outside the project's store queue.
  const unopenableFailure = async (id, problems) => {
    const name = (await entryFor(id))?.name
    return {
      ok: false,
      problems: [problem(STORE_CODES.fileInvalid, { untrusted: { id, name } }), ...problems],
      ...(name === undefined ? {} : { name }),
    }
  }

  /** Saves the in-memory project; see projectStore's `save` for `options`. */
  const { save } = store

  /**
   * Every saved project's index entry, sorted as projectStore's `list`. It reads only the index,
   * never a stored file, so a file that fails to open shows its problem when it is opened.
   */
  const list = (options) => store.list(options)

  // Opens `id` and, when it opens, runs `change(project)` and saves the project it returns.
  // A file that cannot be opened, a change that is refused or a failed write saves nothing.
  const withOpenedProject = async (id, change) => {
    const opened = await open(id)
    if (!opened.ok) return opened
    const changed = change(opened.project)
    if (!changed.ok) return { ok: false, problems: changed.problems }
    const saved = await store.save(changed.project)
    return saved.ok ? { ok: true, problems: [], project: changed.project } : saved
  }

  /**
   * Renames a stored project through `rename_project` and saves it, reading and writing in one
   * store step, so a save another tab makes in between fails the rename instead of being undone.
   */
  const rename = async (id, name) => {
    // A file that fails to open is reported once the step is done: its name comes from the list,
    // which waits for the project's queue. The refusal says so with `isUnopenable`.
    const renamed = await store.update(id, async (text) => {
      const imported = await parseImport(text)
      if (!imported.ok) return { ok: false, problems: imported.problems, isUnopenable: true }
      const command = { name: 'rename_project', args: { name } }
      const changed = applyCommand(toMemoryProject(imported.file), command, { newId })
      return changed.ok
        ? { ok: true, project: changed.project }
        : { ok: false, problems: changed.problems }
    })
    return renamed.isUnopenable ? unopenableFailure(id, renamed.problems) : renamed
  }

  /**
   * Saves a copy of a stored project with a new id, named "<name> (copy)" with the same type. With
   * `{ type }` the copy is that type and is named "<name> (<type> copy)". A copy that fails the
   * project validator, a file that cannot be opened or a failed write saves nothing.
   */
  const duplicate = (id, { type } = {}) =>
    withOpenedProject(id, (source) => {
      const copy = copyOf(source, newId(), type)
      const { ok, problems } = validateProjectFile(copy)
      return ok ? { ok, project: copy } : { ok, problems }
    })

  /** Removes a stored project; see projectStore's `remove`. */
  const remove = (id) => store.remove(id)

  /**
   * The file a card's Export downloads: `{ fileName, text }`. A project that opens is exported
   * as the open map would export it; one that cannot be opened downloads its stored text unchanged.
   */
  const exportFile = async (id) => {
    const read = await store.read(id)
    if (!read.ok) return read
    // The text read once decides both what opens and what downloads.
    const opened = await openText(id, read.text)
    if (!opened.ok) {
      const name = opened.name ?? ''
      return { ok: true, problems: [], fileName: projectFileName(name), text: read.text }
    }
    return { ok: true, problems: [], ...(await toExportDownload(opened.project, now())) }
  }

  /**
   * Creates an empty project named `name` of project type `type` (the command's default when
   * absent) through `create_project` and saves it. A name or type the command rejects or a failed
   * write changes nothing.
   * @returns {Promise<{ ok: boolean, problems: object[], project?: object }>}
   */
  const create = async (name, type) => {
    const created = applyCommand(null, { name: 'create_project', args: { name, type } }, { newId })
    if (!created.ok) return { ok: false, problems: created.problems }
    const saved = await store.save(created.project)
    return saved.ok ? { ok: true, problems: [], project: created.project } : saved
  }

  // One import attempt: list the stored ids, choose the id, save it as a new project.
  const importOnce = async (file) => {
    const listed = await store.list()
    if (!listed.ok) return listed
    const takenIds = listed.projects.map((entry) => entry.id)
    const id = chooseImportId(file.project.id, takenIds, newId)
    const project = toMemoryProject({ ...file, project: { ...file.project, id } })
    const saved = await store.save(project, { mode: SAVE_MODE.create })
    if (!saved.ok) return saved
    return { ok: true, problems: [], project, isNewId: id !== file.project.id }
  }

  // Another tab can store the chosen id between the list and the save; the save then refuses
  // with STORE_CHANGED_ELSEWHERE.
  const isIdTaken = (result) =>
    !result.ok && result.problems[0]?.code === STORE_CODES.changedElsewhere

  /**
   * Saves a parsed project file (parseImport's `file`) as a new project under its own id, or a new
   * one when that id is taken. `isNewId` says which. When another tab takes the chosen id first,
   * one more try lists again and picks a free id.
   * @returns {Promise<{ ok: boolean, problems: object[], project?: object, isNewId?: boolean }>}
   */
  const importNew = (file) =>
    inImportTurn(async () => {
      const first = await importOnce(file)
      return isIdTaken(first) ? importOnce(file) : first
    })

  /** Whether stored project `id` is still the one this tab read; see projectStore's. */
  const { checkFreshness } = store

  return {
    open,
    save,
    list,
    create,
    rename,
    duplicate,
    remove,
    exportFile,
    importNew,
    checkFreshness,
  }
}

export const OPEN_OUTCOME = Object.freeze({
  found: 'found',
  missing: 'missing',
  unopenable: 'unopenable',
})

/**
 * What a project link shows for an `open` result: `{ type: 'found', project }`,
 * `{ type: 'missing', problems }` for an id that is not stored, or `{ type: 'unopenable', name,
 * problems }` for a stored file that cannot be opened or a store that cannot be read.
 */
export const toOpenOutcome = (opened) => {
  if (opened.ok) return { type: OPEN_OUTCOME.found, project: opened.project }
  if (opened.problems[0]?.code === STORE_CODES.projectNotFound) {
    return { type: OPEN_OUTCOME.missing, problems: opened.problems }
  }
  return { type: OPEN_OUTCOME.unopenable, name: opened.name ?? null, problems: opened.problems }
}

/**
 * Wraps a library so each failed call hands its problems to `onProblems` once, where the call is
 * made, and the first write that works (create, save, rename, duplicate or import) calls
 * `onFirstSave`, once.
 * @param {ReturnType<typeof createProjectLibrary>} library
 * @param {{ onProblems: (problems: object[]) => void, onFirstSave: () => void }} hooks
 */
export const observeLibrary = (library, { onProblems, onFirstSave }) => {
  const saved = { once: false }
  const observed = (result) => {
    if (!result.ok) onProblems(result.problems)
    return result
  }
  // A call that writes: the first one that works calls onFirstSave.
  const written = (result) => {
    if (result.ok && !saved.once) {
      saved.once = true
      onFirstSave()
    }
    return observed(result)
  }
  return {
    open: async (id) => observed(await library.open(id)),
    list: async (options) => observed(await library.list(options)),
    create: async (name, type) => written(await library.create(name, type)),
    save: async (memoryProject, options) => written(await library.save(memoryProject, options)),
    rename: async (id, name) => written(await library.rename(id, name)),
    duplicate: async (id, options) => written(await library.duplicate(id, options)),
    remove: async (id) => observed(await library.remove(id)),
    exportFile: async (id) => observed(await library.exportFile(id)),
    importNew: async (file) => written(await library.importNew(file)),
    // Never fails: there is nothing to report.
    checkFreshness: library.checkFreshness,
  }
}
