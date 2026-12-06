import { describe, expect, it } from 'vitest'
import { parseImport } from './importFile.js'
import { createMemoryStoreAdapter } from './memoryStoreAdapter.js'
import {
  OPEN_OUTCOME,
  chooseImportId,
  copyName,
  createProjectLibrary,
  observeLibrary,
  toOpenOutcome,
} from './projectLibrary.js'
import { toExportDownload } from './projectFile.js'
import { SAVE_MODE, createProjectStore } from './projectStore.js'
import { FRESHNESS } from './storeRevision.js'
import oldFile from './schema/fixtures/0.0.0.json?raw'
import { CURRENT_SCHEMA_VERSION } from './schema/version.js'
import { makeMemoryProject } from './testHelpers.js'

const DAY_ONE = '2026-11-01T10:00:00.000Z'

const memoryProject = (id, name, type = 'software') =>
  makeMemoryProject({
    project: { id, name, type },
    nodes: [{ id: 's1', type: 'step', position: { x: 0, y: 0 }, data: { label: 'Plan' } }],
  })

// A library over a memory adapter that already holds `records`: [id, name, text].
const libraryWith = async (records = []) => {
  const adapter = createMemoryStoreAdapter()
  for (const [id, name, text] of records) {
    await adapter.put({ id, name, modifiedAt: DAY_ONE }, text)
  }
  const store = createProjectStore(adapter)
  return { adapter, store, library: createProjectLibrary(store) }
}

const codes = (result) => result.problems.map(({ code }) => code)

describe('project library open', () => {
  it('opens a saved project as the in-memory project it was saved from', async () => {
    const { library } = await libraryWith()
    await library.save(memoryProject('p1', 'Checkout'))
    expect(await library.open('p1')).toEqual({
      ok: true,
      problems: [],
      project: memoryProject('p1', 'Checkout'),
    })
  })

  it('upgrades a file saved at an older schema and writes nothing', async () => {
    const { library, store } = await libraryWith([['old', 'Fixture 0.0.0', oldFile]])
    const opened = await library.open('old')
    expect(opened.ok).toBe(true)
    expect(opened.project.project.name).toBe('Fixture 0.0.0')
    expect(opened.project.nodes.length).toBeGreaterThan(0)
    expect((await store.read('old')).text).toBe(oldFile)
    expect((await store.list()).projects[0].modifiedAt).toBe(DAY_ONE)
  })

  it('reports an id that is not stored', async () => {
    const { library } = await libraryWith()
    expect(codes(await library.open('nope'))).toEqual(['STORE_PROJECT_NOT_FOUND'])
  })

  it('reports a file that cannot be opened with STORE_FILE_INVALID first, then its own problems', async () => {
    const broken = JSON.stringify({
      schemaVersion: '0.1.0',
      exportedAt: DAY_ONE,
      project: { id: 'b', name: 'Broken' },
      nodes: [{ id: 's1', type: 'step', data: { label: 'Plan' } }],
      edges: [],
    })
    const { library } = await libraryWith([['b', 'Broken', broken]])
    const opened = await library.open('b')
    expect(opened.ok).toBe(false)
    expect(opened.name).toBe('Broken')
    expect(codes(opened)[0]).toBe('STORE_FILE_INVALID')
    expect(codes(opened)).toContain('STEP_POSITION_MISSING')
    expect(opened.problems[0].message).not.toContain('Broken')
    expect(opened.problems[0].untrusted).toEqual({ id: 'b', name: 'Broken' })
  })

  it('reports text that is not JSON as a file that cannot be opened', async () => {
    const { library } = await libraryWith([['x', 'Garbled', 'not json']])
    expect(codes(await library.open('x'))).toEqual(['STORE_FILE_INVALID', 'FILE_NOT_JSON'])
  })
})

describe('project library create', () => {
  const libraryCreating = (adapter = createMemoryStoreAdapter()) => {
    const store = createProjectStore(adapter)
    return { store, library: createProjectLibrary(store, { newId: () => 'new-id' }) }
  }

  it('creates and saves an empty project with a new id', async () => {
    const { library, store } = libraryCreating()
    const created = await library.create('Checkout')
    const empty = makeMemoryProject({ project: { id: 'new-id', name: 'Checkout' } })
    expect(created).toEqual({ ok: true, problems: [], project: empty })
    expect((await store.list()).projects.map(({ id, name }) => ({ id, name }))).toEqual([
      { id: 'new-id', name: 'Checkout' },
    ])
    expect((await library.open('new-id')).project).toEqual(empty)
  })

  it('creates a project of the type it is given', async () => {
    const { library } = libraryCreating()
    const created = await library.create('Invoices', 'office')
    expect(created.project.project.type).toBe('office')
    expect((await library.open('new-id')).project.project.type).toBe('office')
  })

  it('creates a software project when no type is given', async () => {
    const { library } = libraryCreating()
    expect((await library.create('Checkout')).project.project.type).toBe('software')
  })

  it('rejects a blank name and saves nothing', async () => {
    const { library, store } = libraryCreating()
    expect(codes(await library.create('  '))).toEqual(['FILE_PROJECT_NAME_EMPTY'])
    expect((await store.list()).projects).toEqual([])
  })

  it('reports a failed write and lists nothing', async () => {
    const adapter = createMemoryStoreAdapter()
    const { library, store } = libraryCreating({
      ...adapter,
      put: async () => {
        throw new Error('refused')
      },
    })
    const created = await library.create('Checkout')
    expect(created.ok).toBe(false)
    expect(codes(created)).toEqual(['STORE_WRITE_FAILED'])
    expect((await store.list()).projects).toEqual([])
  })
})

const BROKEN = JSON.stringify({
  schemaVersion: '0.1.0',
  exportedAt: DAY_ONE,
  project: { id: 'b', name: 'Broken' },
  nodes: [{ id: 's1', type: 'step', data: { label: 'Plan' } }],
  edges: [],
})

const refusingPut = (adapter) => ({
  ...adapter,
  put: async () => {
    throw new Error('refused')
  },
  remove: async () => {
    throw new Error('refused')
  },
})

// A library over `adapter` whose ids count up from "id-1" and whose clock is fixed.
const libraryOver = (adapter) => {
  const store = createProjectStore(adapter)
  const ids = { next: 0 }
  const newId = () => {
    ids.next += 1
    return `id-${ids.next}`
  }
  const now = () => new Date(DAY_ONE)
  return { store, library: createProjectLibrary(store, { newId, now }) }
}

describe('project library list', () => {
  it('lists a file that cannot be opened like any other, as its index entry', async () => {
    const { library } = await libraryWith([['b', 'Broken', BROKEN]])
    await library.save(memoryProject('p1', 'Checkout'))
    const listed = await library.list({ sort: 'name' })
    expect(listed.projects.map(({ id, name }) => ({ id, name }))).toEqual([
      { id: 'b', name: 'Broken' },
      { id: 'p1', name: 'Checkout' },
    ])
    expect(Object.keys(listed.projects[0]).sort()).toEqual(['id', 'modifiedAt', 'name', 'revision'])
  })
})

describe('project library rename', () => {
  it('reports a rename of a file that cannot be opened with its name, outside the queue', async () => {
    const adapter = createMemoryStoreAdapter()
    await adapter.put({ id: 'b', name: 'Broken', modifiedAt: DAY_ONE }, '{')
    const renamed = await createProjectLibrary(createProjectStore(adapter)).rename('b', 'Fixed')
    expect(codes(renamed)[0]).toBe('STORE_FILE_INVALID')
    expect(renamed.name).toBe('Broken')
  })

  it('renames and saves the project, keeping its id and map', async () => {
    const { library } = await libraryWith()
    await library.save(memoryProject('p1', 'Checkout'))
    const renamed = await library.rename('p1', 'Payments')
    expect(renamed).toEqual({ ok: true, problems: [], project: memoryProject('p1', 'Payments') })
    expect((await library.open('p1')).project).toEqual(memoryProject('p1', 'Payments'))
    expect((await library.list()).projects.map(({ name }) => name)).toEqual(['Payments'])
  })

  it('rejects a blank name and keeps the old one', async () => {
    const { library } = await libraryWith()
    await library.save(memoryProject('p1', 'Checkout'))
    expect(codes(await library.rename('p1', ' '))).toEqual(['FILE_PROJECT_NAME_EMPTY'])
    expect((await library.open('p1')).project.project.name).toBe('Checkout')
  })

  it('refuses a file that cannot be opened', async () => {
    const { library, store } = await libraryWith([['b', 'Broken', BROKEN]])
    expect(codes(await library.rename('b', 'Fixed'))[0]).toBe('STORE_FILE_INVALID')
    expect((await store.read('b')).text).toBe(BROKEN)
  })

  it('reports a failed write', async () => {
    const adapter = createMemoryStoreAdapter()
    await createProjectStore(adapter).save(memoryProject('p1', 'Checkout'))
    const { library } = libraryOver(refusingPut(adapter))
    expect(codes(await library.rename('p1', 'Payments'))).toEqual(['STORE_WRITE_FAILED'])
    expect((await library.open('p1')).project.project.name).toBe('Checkout')
  })
})

describe('project library duplicate as the other type', () => {
  const twoStepProject = (type) =>
    makeMemoryProject({
      project: { id: 'p1', name: 'Checkout', type },
      nodes: [
        { id: 'a', type: 'step', position: { x: 10, y: 20 }, data: { label: 'Plan' } },
        { id: 'b', type: 'step', position: { x: 30, y: 40 }, data: { label: 'Ship' } },
      ],
      edges: [{ id: 'a->b', source: 'a', target: 'b' }],
    })
  const savedLibrary = async (source) => {
    const made = libraryOver(createMemoryStoreAdapter())
    await made.library.save(source)
    return made
  }

  it('copies a software project as office with a new id, the office suffix and the same map', async () => {
    const source = twoStepProject('software')
    const { library } = await savedLibrary(source)
    const copied = await library.duplicate('p1', { type: 'office' })
    expect(copied.ok).toBe(true)
    expect(copied.project).toEqual({
      ...source,
      project: { id: 'id-1', name: 'Checkout (office copy)', type: 'office' },
    })
    expect((await library.open('id-1')).project).toEqual(copied.project)
  })

  it('copies an office project as software with the software suffix', async () => {
    const { library } = await savedLibrary(twoStepProject('office'))
    const copied = await library.duplicate('p1', { type: 'software' })
    expect(copied.project.project).toEqual({
      id: 'id-1',
      name: 'Checkout (software copy)',
      type: 'software',
    })
  })

  it('leaves the source project and its index entry unchanged', async () => {
    const source = twoStepProject('software')
    const { library } = await savedLibrary(source)
    const before = (await library.list()).projects.find(({ id }) => id === 'p1')
    await library.duplicate('p1', { type: 'office' })
    expect((await library.open('p1')).project).toEqual(source)
    expect((await library.list()).projects.find(({ id }) => id === 'p1')).toEqual(before)
  })

  it('lists the copy with its own type in the index entry', async () => {
    const { library } = await savedLibrary(twoStepProject('software'))
    await library.duplicate('p1', { type: 'office' })
    const entry = (await library.list()).projects.find(({ id }) => id === 'id-1')
    expect(entry).toMatchObject({ name: 'Checkout (office copy)', type: 'office' })
  })

  it('appends again for a copy of a copy', async () => {
    const { library } = await savedLibrary(twoStepProject('software'))
    await library.duplicate('p1', { type: 'office' })
    const copied = await library.duplicate('id-1', { type: 'software' })
    expect(copied.project.project.name).toBe('Checkout (office copy) (software copy)')
  })

  it('copies a project saved before project types as office', async () => {
    const { library } = await libraryWith([['old', 'Legacy', oldFile]])
    const copied = await library.duplicate('old', { type: 'office' })
    expect(copied.project.project).toMatchObject({
      name: 'Fixture 0.0.0 (office copy)',
      type: 'office',
    })
    expect((await library.open('old')).project.project.type).toBe('software')
  })

  it('refuses a type that makes the copy fail the validator and saves nothing', async () => {
    const { library } = await savedLibrary(twoStepProject('software'))
    const copied = await library.duplicate('p1', { type: 'hardware' })
    expect(codes(copied)).toEqual(['FILE_PROJECT_TYPE_INVALID'])
    expect((await library.list()).projects.map(({ id }) => id)).toEqual(['p1'])
  })

  it('leaves no copy after a failed write', async () => {
    const adapter = createMemoryStoreAdapter()
    await createProjectStore(adapter).save(twoStepProject('software'))
    const { library } = libraryOver(refusingPut(adapter))
    expect(codes(await library.duplicate('p1', { type: 'office' }))).toEqual(['STORE_WRITE_FAILED'])
    expect((await library.list()).projects.map(({ id }) => id)).toEqual(['p1'])
  })

  it('refuses a file that cannot be opened', async () => {
    const { library } = await libraryWith([['b', 'Broken', BROKEN]])
    expect(codes(await library.duplicate('b', { type: 'office' }))[0]).toBe('STORE_FILE_INVALID')
    expect((await library.list()).projects).toHaveLength(1)
  })
})

describe('project library duplicate', () => {
  it('saves a copy named "<name> (copy)" with a new id and the same map', async () => {
    const { library } = libraryOver(createMemoryStoreAdapter())
    await library.save(memoryProject('p1', 'Checkout'))
    const copied = await library.duplicate('p1')
    const copy = { ...memoryProject('id-1', 'Checkout (copy)') }
    expect(copied).toEqual({ ok: true, problems: [], project: copy })
    expect((await library.open('id-1')).project).toEqual(copy)
    expect((await library.open('p1')).project).toEqual(memoryProject('p1', 'Checkout'))
  })

  it('keeps the type of the project it copies', async () => {
    const { library } = libraryOver(createMemoryStoreAdapter())
    await library.save(memoryProject('p1', 'Invoices', 'office'))
    const copied = await library.duplicate('p1')
    expect(copied.project.project).toEqual({ id: 'id-1', name: 'Invoices (copy)', type: 'office' })
    expect((await library.open('id-1')).project.project.type).toBe('office')
  })

  it('appends again for a copy of a copy', async () => {
    const { library } = libraryOver(createMemoryStoreAdapter())
    await library.save(memoryProject('p1', 'Checkout (copy)'))
    expect((await library.duplicate('p1')).project.project.name).toBe('Checkout (copy) (copy)')
  })

  it('leaves no copy after a failed write', async () => {
    const adapter = createMemoryStoreAdapter()
    await createProjectStore(adapter).save(memoryProject('p1', 'Checkout'))
    const { library } = libraryOver(refusingPut(adapter))
    expect(codes(await library.duplicate('p1'))).toEqual(['STORE_WRITE_FAILED'])
    expect((await library.list()).projects.map(({ id }) => id)).toEqual(['p1'])
  })

  it('refuses a file that cannot be opened', async () => {
    const { library } = await libraryWith([['b', 'Broken', BROKEN]])
    expect(codes(await library.duplicate('b'))[0]).toBe('STORE_FILE_INVALID')
    expect((await library.list()).projects).toHaveLength(1)
  })
})

describe('project library save over a file that cannot be opened', () => {
  it('replaces it, so the project opens', async () => {
    const { library } = await libraryWith([['b', 'Broken', BROKEN]])
    expect((await library.save(memoryProject('b', 'Fixed'), { mode: SAVE_MODE.replace })).ok).toBe(
      true,
    )
    expect((await library.open('b')).project).toEqual(memoryProject('b', 'Fixed'))
    expect((await library.list()).projects.map(({ name }) => name)).toEqual(['Fixed'])
  })
})

describe('copyName', () => {
  it('names a plain copy "<name> (copy)"', () => {
    expect(copyName('Checkout')).toBe('Checkout (copy)')
  })

  it('names a copy made as another type after that type', () => {
    expect(copyName('Checkout', 'office')).toBe('Checkout (office copy)')
  })
})

describe('chooseImportId', () => {
  it('keeps a free id and replaces a taken one', () => {
    expect(chooseImportId('abc', ['x'], () => 'new')).toBe('abc')
    expect(chooseImportId('abc', ['x', 'abc'], () => 'new')).toBe('new')
  })
})

describe('project library importNew', () => {
  const fileOf = (id, name, type) => ({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: DAY_ONE,
    ...memoryProject(id, name, type),
  })

  it('saves a file under its own id when it is free', async () => {
    const { library } = libraryOver(createMemoryStoreAdapter())
    const imported = await library.importNew(fileOf('abc', 'Payments'))
    expect(imported).toEqual({
      ok: true,
      problems: [],
      project: memoryProject('abc', 'Payments'),
      isNewId: false,
    })
    expect((await library.open('abc')).project).toEqual(memoryProject('abc', 'Payments'))
  })

  it('keeps the type of the file it imports', async () => {
    const { library } = libraryOver(createMemoryStoreAdapter())
    const imported = await library.importNew(fileOf('abc', 'Invoices', 'office'))
    expect(imported.project.project).toEqual({ id: 'abc', name: 'Invoices', type: 'office' })
    expect((await library.open('abc')).project.project.type).toBe('office')
  })

  it('gives a file whose id is taken a new one, and keeps the saved project', async () => {
    const { library } = libraryOver(createMemoryStoreAdapter())
    await library.save(memoryProject('abc', 'Checkout'))
    const imported = await library.importNew(fileOf('abc', 'Payments'))
    expect(imported.project).toEqual(memoryProject('id-1', 'Payments'))
    expect(imported.isNewId).toBe(true)
    expect((await library.open('abc')).project.project.name).toBe('Checkout')
  })

  it('lands two imports of one id started together, the second under a new id', async () => {
    const { library } = libraryOver(createMemoryStoreAdapter())
    const both = await Promise.all([
      library.importNew(fileOf('abc', 'Payments')),
      library.importNew(fileOf('abc', 'Payments')),
    ])
    expect(both.map(({ project }) => project.project.id)).toEqual(['abc', 'id-1'])
    expect((await library.list()).projects).toHaveLength(2)
  })

  it('takes a new id when another tab imports the same id between the list and the save', async () => {
    const adapter = createMemoryStoreAdapter()
    const otherTab = libraryOver(adapter).library
    const lists = { count: 0 }
    // double-waiver: B1 - the adapter fronts the IndexedDB connection; the other tab's write is
    // made through a real library between this tab's list and its save.
    const { library } = libraryOver({
      ...adapter,
      listIndex: async () => {
        const listed = await adapter.listIndex()
        lists.count += 1
        if (lists.count === 1) await otherTab.importNew(fileOf('abc', 'Invoices'))
        return listed
      },
    })
    const imported = await library.importNew(fileOf('abc', 'Payments'))
    expect(imported.ok).toBe(true)
    expect(imported.isNewId).toBe(true)
    expect((await library.open('abc')).project.project.name).toBe('Invoices')
    expect((await library.open(imported.project.project.id)).project.project.name).toBe('Payments')
  })

  it('reports a failed write and saves nothing', async () => {
    const { library } = libraryOver(refusingPut(createMemoryStoreAdapter()))
    expect(codes(await library.importNew(fileOf('abc', 'Payments')))).toEqual([
      'STORE_WRITE_FAILED',
    ])
    expect((await library.list()).projects).toEqual([])
  })

  it('keeps importing after a failed import', async () => {
    const adapter = createMemoryStoreAdapter()
    const calls = { count: 0 }
    const { library } = libraryOver({
      ...adapter,
      put: async (...args) => {
        calls.count += 1
        if (calls.count === 1) throw new Error('refused')
        return adapter.put(...args)
      },
    })
    await library.importNew(fileOf('abc', 'Payments'))
    expect((await library.importNew(fileOf('abc', 'Payments'))).ok).toBe(true)
  })
})

describe('project library remove', () => {
  it('removes a project, even one that cannot be opened', async () => {
    const { library } = await libraryWith([['b', 'Broken', BROKEN]])
    expect(await library.remove('b')).toEqual({ ok: true, problems: [] })
    expect((await library.list()).projects).toEqual([])
  })

  it('reports a failed write and keeps the project', async () => {
    const adapter = createMemoryStoreAdapter()
    await createProjectStore(adapter).save(memoryProject('p1', 'Checkout'))
    const { library } = libraryOver(refusingPut(adapter))
    expect(codes(await library.remove('p1'))).toEqual(['STORE_WRITE_FAILED'])
    expect((await library.list()).projects).toHaveLength(1)
  })
})

describe('project library exportFile', () => {
  it('exports an openable project as the open map would', async () => {
    const { library } = libraryOver(createMemoryStoreAdapter())
    await library.save(memoryProject('p1', 'Checkout'))
    const exported = await library.exportFile('p1')
    const expected = await toExportDownload(memoryProject('p1', 'Checkout'), new Date(DAY_ONE))
    expect(exported).toEqual({ ok: true, problems: [], ...expected })
    expect(exported.fileName).toBe('checkout.ai-enabler.json')
  })

  it('downloads the stored text of a file that cannot be opened, unchanged', async () => {
    const { library } = await libraryWith([['b', 'Broken', BROKEN]])
    expect(await library.exportFile('b')).toEqual({
      ok: true,
      problems: [],
      fileName: 'broken.ai-enabler.json',
      text: BROKEN,
    })
  })

  it('reports an id that is not stored', async () => {
    const { library } = await libraryWith()
    expect(codes(await library.exportFile('nope'))).toEqual(['STORE_PROJECT_NOT_FOUND'])
  })
})

describe('toOpenOutcome', () => {
  it('is found with the project for an open that worked', async () => {
    const { library } = await libraryWith()
    await library.save(memoryProject('p1', 'Checkout'))
    expect(toOpenOutcome(await library.open('p1'))).toEqual({
      type: OPEN_OUTCOME.found,
      project: memoryProject('p1', 'Checkout'),
    })
  })

  it('is missing for an id that is not stored', async () => {
    const { library } = await libraryWith()
    const outcome = toOpenOutcome(await library.open('nope'))
    expect(outcome.type).toBe(OPEN_OUTCOME.missing)
    expect(codes(outcome)).toEqual(['STORE_PROJECT_NOT_FOUND'])
  })

  it('is unopenable with the stored name for a file that cannot be opened', async () => {
    const { library } = await libraryWith([['x', 'Garbled', 'not json']])
    const outcome = toOpenOutcome(await library.open('x'))
    expect(outcome).toMatchObject({ type: OPEN_OUTCOME.unopenable, name: 'Garbled' })
    expect(codes(outcome)).toEqual(['STORE_FILE_INVALID', 'FILE_NOT_JSON'])
  })

  it('is unopenable with no name when the store cannot be read', async () => {
    const adapter = createMemoryStoreAdapter()
    // double-waiver: B1 - the adapter fronts the IndexedDB connection; fault injected at the port
    const failing = {
      ...adapter,
      getRecord: async () => {
        throw new Error('gone')
      },
    }
    const library = createProjectLibrary(createProjectStore(failing))
    const outcome = toOpenOutcome(await library.open('p1'))
    expect(outcome).toMatchObject({ type: OPEN_OUTCOME.unopenable, name: null })
    expect(codes(outcome)).toEqual(['STORE_UNAVAILABLE'])
  })
})

describe('observeLibrary', () => {
  const observedLibrary = (failingPut) => {
    const adapter = createMemoryStoreAdapter()
    // `failingPut` runs first; a put it lets through is stored.
    const put = async (...args) => {
      await failingPut(...args)
      return adapter.put(...args)
    }
    // double-waiver: B1 - the adapter fronts the IndexedDB connection; fault injected at the port
    const base = failingPut ? { ...adapter, put } : adapter
    const library = createProjectLibrary(createProjectStore(base))
    const seen = { problems: [], firstSaves: 0 }
    const observed = observeLibrary(library, {
      onProblems: (problems) => seen.problems.push(...problems.map(({ code }) => code)),
      onFirstSave: () => {
        seen.firstSaves += 1
      },
    })
    return { observed, seen }
  }

  it('hands over the problems of each failed call once', async () => {
    const { observed, seen } = observedLibrary()
    await observed.open('nope')
    expect(seen.problems).toEqual(['STORE_PROJECT_NOT_FOUND'])
  })

  it('calls onFirstSave after the first save that works, and never again', async () => {
    const { observed, seen } = observedLibrary()
    await observed.save(memoryProject('p1', 'Checkout'))
    await observed.save(memoryProject('p1', 'Checkout'))
    await observed.save(memoryProject('p2', 'Payments'))
    expect(seen).toEqual({ problems: [], firstSaves: 1 })
  })

  it('counts a create that works as the first save', async () => {
    const { observed, seen } = observedLibrary()
    await observed.create('Checkout')
    await observed.save(memoryProject('p1', 'Checkout'))
    expect(seen).toEqual({ problems: [], firstSaves: 1 })
  })

  it('passes the type of a create through', async () => {
    const { observed } = observedLibrary()
    expect((await observed.create('Invoices', 'office')).project.project.type).toBe('office')
  })

  it('does not count a failed save as the first save', async () => {
    const calls = { count: 0 }
    const { observed, seen } = observedLibrary(async () => {
      calls.count += 1
      if (calls.count === 1) throw new Error('refused')
    })
    await observed.save(memoryProject('p1', 'Checkout'))
    expect(seen).toEqual({ problems: ['STORE_WRITE_FAILED'], firstSaves: 0 })
    await observed.save(memoryProject('p1', 'Checkout'))
    expect(seen.firstSaves).toBe(1)
  })
})

describe('observeLibrary on each call', () => {
  const seededLibrary = async () => {
    const { library } = await libraryWith()
    await library.save(memoryProject('p1', 'Checkout'))
    const seen = { problems: [], firstSaves: 0 }
    const observed = observeLibrary(library, {
      onProblems: (problems) => seen.problems.push(...problems.map(({ code }) => code)),
      onFirstSave: () => {
        seen.firstSaves += 1
      },
    })
    return { library, observed, seen }
  }
  const importedCopy = async (library) =>
    (await parseImport((await library.exportFile('p1')).text)).file

  it.each([
    ['rename', (observed) => observed.rename('p1', 'Payments')],
    ['duplicate', (observed) => observed.duplicate('p1')],
    ['importNew', async (observed, library) => observed.importNew(await importedCopy(library))],
  ])('counts a %s that works as the first save', async (_name, call) => {
    const { library, observed, seen } = await seededLibrary()
    expect((await call(observed, library)).ok).toBe(true)
    expect(seen).toEqual({ problems: [], firstSaves: 1 })
  })

  it('passes the duplicate options through', async () => {
    const { observed } = await seededLibrary()
    const copied = await observed.duplicate('p1', { type: 'office' })
    expect(copied.project.project.type).toBe('office')
  })

  it.each([
    ['list', (observed) => observed.list()],
    ['remove', (observed) => observed.remove('p1')],
    ['exportFile', (observed) => observed.exportFile('p1')],
  ])('does not count a %s as a save', async (_name, call) => {
    const { observed, seen } = await seededLibrary()
    expect((await call(observed)).ok).toBe(true)
    expect(seen).toEqual({ problems: [], firstSaves: 0 })
  })

  it.each([
    ['rename', (observed) => observed.rename('nope', 'Payments')],
    ['duplicate', (observed) => observed.duplicate('nope')],
    ['remove', (observed) => observed.remove('nope')],
    ['exportFile', (observed) => observed.exportFile('nope')],
  ])('hands over the problems of a refused %s once', async (_name, call) => {
    const { observed, seen } = await seededLibrary()
    await call(observed)
    expect(seen).toEqual({ problems: ['STORE_PROJECT_NOT_FOUND'], firstSaves: 0 })
  })
})

describe('project library when the store fails', () => {
  const failingWith = async (overrides) => {
    const adapter = createMemoryStoreAdapter()
    await adapter.put({ id: 'p1', name: 'Checkout', modifiedAt: DAY_ONE }, 'unused')
    return createProjectLibrary(createProjectStore({ ...adapter, ...overrides }))
  }
  const gone = async () => {
    throw new Error('gone')
  }

  it('returns the failure of a list it cannot read', async () => {
    const library = await failingWith({ listIndex: gone })
    expect(codes(await library.list())).toEqual(['STORE_UNAVAILABLE'])
  })

  it('lists without reading any stored file', async () => {
    const library = await failingWith({ getFile: gone })
    const listed = await library.list()
    expect(listed.ok).toBe(true)
    expect(listed.projects.map(({ id }) => id)).toEqual(['p1'])
  })

  it('imports nothing when the list it picks an id from cannot be read', async () => {
    const { library: source } = await libraryWith()
    await source.save(memoryProject('p2', 'Payments'))
    const file = (await parseImport((await source.exportFile('p2')).text)).file
    const library = await failingWith({ listIndex: gone })
    expect(codes(await library.importNew(file))).toEqual(['STORE_UNAVAILABLE'])
  })
})

// Two tabs: two stores and libraries over one adapter, as two tabs share one IndexedDB.
describe('project library with two tabs open', () => {
  const twoTabs = () => {
    const adapter = createMemoryStoreAdapter()
    const tab = () => createProjectLibrary(createProjectStore(adapter))
    return { adapter, homeTab: tab(), editorTab: tab() }
  }

  it('does not bring back a project deleted in another tab', async () => {
    const { homeTab, editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    const opened = await editorTab.open('p1')
    await homeTab.remove('p1')
    const saved = await editorTab.save(opened.project)
    expect(codes(saved)).toEqual(['STORE_DELETED_ELSEWHERE'])
    expect((await homeTab.list()).projects).toEqual([])
  })

  it('imports again, under its own id, a project this tab had open that another tab deleted', async () => {
    const { homeTab, editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    await editorTab.open('p1')
    const file = (await parseImport((await editorTab.exportFile('p1')).text)).file
    await homeTab.remove('p1')
    const imported = await editorTab.importNew(file)
    expect(imported.ok).toBe(true)
    expect(imported.isNewId).toBe(false)
    expect((await homeTab.list()).projects.map(({ id }) => id)).toEqual(['p1'])
  })

  it('does not save over a project deleted and imported again in another tab', async () => {
    const { homeTab, editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    const opened = await editorTab.open('p1')
    const file = (await parseImport((await homeTab.exportFile('p1')).text)).file
    await homeTab.remove('p1')
    await homeTab.importNew({ ...file, project: { ...file.project, name: 'Imported' } })
    expect(await editorTab.checkFreshness('p1')).toBe(FRESHNESS.changed)
    const saved = await editorTab.save(opened.project)
    expect(codes(saved)).toEqual(['STORE_CHANGED_ELSEWHERE'])
    expect((await homeTab.list()).projects.map(({ name }) => name)).toEqual(['Imported'])
  })

  it('does not undo a rename made in another tab', async () => {
    const { homeTab, editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    const opened = await editorTab.open('p1')
    await homeTab.rename('p1', 'Payments')
    const saved = await editorTab.save(opened.project)
    expect(codes(saved)).toEqual(['STORE_CHANGED_ELSEWHERE'])
    expect((await homeTab.list()).projects.map(({ name }) => name)).toEqual(['Payments'])
  })

  it('does not overwrite a save another tab made between a rename read and its write', async () => {
    const { adapter, editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    const opened = await editorTab.open('p1')
    // double-waiver: B1 - the adapter fronts the IndexedDB connection; fault injected at the port
    // The home tab's read hands control to the editor tab, which saves an edit, before it writes.
    const interleaved = {
      ...adapter,
      getRecord: async (id) => {
        const record = await adapter.getRecord(id)
        await editorTab.save({ ...opened.project, nodes: [] })
        return record
      },
    }
    const homeTab = createProjectLibrary(createProjectStore(interleaved))
    const renamed = await homeTab.rename('p1', 'Payments')
    expect(codes(renamed)).toEqual(['STORE_CHANGED_ELSEWHERE'])
    expect((await editorTab.open('p1')).project.nodes).toEqual([])
  })

  it('replaces a project from a file whatever another tab saved, as the user asked', async () => {
    const { homeTab, editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    await homeTab.open('p1')
    await editorTab.save(memoryProject('p1', 'Checkout Edited'))
    const replaced = await homeTab.save(memoryProject('p1', 'Payments'), {
      mode: SAVE_MODE.replace,
    })
    expect(replaced.ok).toBe(true)
    expect((await homeTab.list()).projects.map(({ name }) => name)).toEqual(['Payments'])
  })

  it('does not bring back a project deleted in another tab by replacing it from a file', async () => {
    const { homeTab, editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    await editorTab.remove('p1')
    const replaced = await homeTab.save(memoryProject('p1', 'Payments'), {
      mode: SAVE_MODE.replace,
    })
    expect(codes(replaced)).toEqual(['STORE_DELETED_ELSEWHERE'])
    expect((await homeTab.list()).projects).toEqual([])
  })

  it('deletes a project another tab changed, as the user asked', async () => {
    const { homeTab, editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    await homeTab.open('p1')
    await editorTab.save(memoryProject('p1', 'Checkout Edited'))
    expect((await homeTab.remove('p1')).ok).toBe(true)
    expect((await editorTab.list()).projects).toEqual([])
  })

  it('keeps saving a project this tab opened while no other tab writes it', async () => {
    const { editorTab } = twoTabs()
    await editorTab.save(memoryProject('p1', 'Checkout'))
    const opened = await editorTab.open('p1')
    expect((await editorTab.save(opened.project)).ok).toBe(true)
    expect((await editorTab.save(opened.project)).ok).toBe(true)
  })

  it('tells whether a project this tab read is still the stored one', async () => {
    const { homeTab, editorTab } = twoTabs()
    await homeTab.save(memoryProject('p1', 'Checkout'))
    await homeTab.save(memoryProject('p2', 'Payments'))
    expect(await editorTab.checkFreshness('p1')).toBe(FRESHNESS.unknown)
    await editorTab.open('p1')
    await editorTab.open('p2')
    expect(await editorTab.checkFreshness('p1')).toBe(FRESHNESS.current)
    await homeTab.rename('p1', 'Renamed')
    await homeTab.remove('p2')
    expect(await editorTab.checkFreshness('p1')).toBe(FRESHNESS.changed)
    expect(await editorTab.checkFreshness('p2')).toBe(FRESHNESS.deleted)
  })
})
