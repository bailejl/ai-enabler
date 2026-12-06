import { describe, expect, it } from 'vitest'
import {
  AI_NOTICE,
  EDITED_NOTICE,
  IMPORT_EVENT,
  INITIAL_IMPORT_STATE,
  checkReplaceType,
  describeImportStatus,
  importNotices,
  reduceImport,
} from './importFlow.js'
import { CURRENT_SCHEMA_VERSION } from './schema/version.js'

const OPEN_PROJECT = { id: 'open-id', name: 'Untitled Project', type: 'software' }
const NOT_JSON = 'This file is not valid JSON.'

const step = (id, label) => ({
  id,
  type: 'step',
  position: { x: 10, y: 20 },
  data: { label, pt: 5 },
})

const projectFile = (project, nodes = [step('a', 'Plan'), step('b', 'Build')]) => ({
  schemaVersion: CURRENT_SCHEMA_VERSION,
  exportedAt: '2026-11-14T12:00:00.000Z',
  project: { type: 'software', ...project },
  nodes,
  edges: [{ id: 'a->b', source: 'a', target: 'b' }],
})

const parsed = (file, edited = false, changedBy = undefined) => ({
  type: IMPORT_EVENT.fileParsed,
  result: { ok: true, file, edited, ...(changedBy && { changedBy }) },
  project: OPEN_PROJECT,
})
const problemOf = (message) => ({
  code: 'CONN_SELF',
  severity: 'error',
  message,
  fix: 'Fix it.',
})
const failedWith = (problems) => ({
  type: IMPORT_EVENT.fileParsed,
  result: { ok: false, problems },
  project: OPEN_PROJECT,
})
const failed = (message) => failedWith([problemOf(message)])
const manyProblems = (count) =>
  Array.from({ length: count }, (_, index) => problemOf(`Problem ${index + 1}.`))

// Runs events in order and returns the last transition, { state, announcement, replacement }.
const reduceAll = (events, state = INITIAL_IMPORT_STATE) =>
  events.reduce((last, event) => reduceImport(last.state, event), { state })

const confirmFor = (file) => reduceImport(INITIAL_IMPORT_STATE, parsed(file))

describe('reduceImport confirmation', () => {
  it('asks the same-name question, naming the open project', () => {
    const file = projectFile({ id: 'file-id', name: 'Untitled Project' })
    const { state, announcement, replacement } = confirmFor(file)

    expect(state).toMatchObject({
      type: 'confirming',
      message: 'Replace Untitled Project with the imported version of Untitled Project?',
      currentName: 'Untitled Project',
      incomingName: 'Untitled Project',
      project: OPEN_PROJECT,
    })
    expect(announcement).toBeNull()
    expect(replacement).toBeNull()
  })

  it('asks the different-name question, naming both projects', () => {
    const file = projectFile({ id: 'open-id', name: 'Checkout Revamp' })
    const { state } = confirmFor(file)

    expect(state).toMatchObject({
      type: 'confirming',
      message: 'Replace Untitled Project with Checkout Revamp?',
      currentName: 'Untitled Project',
      incomingName: 'Checkout Revamp',
    })
  })

  it.each([
    ['a different case', 'untitled project'],
    ['a trailing space', 'Untitled Project '],
    ['a leading space', ' Untitled Project'],
  ])('treats %s as a different name', (_label, name) => {
    const { state } = confirmFor(projectFile({ id: 'open-id', name }))
    expect(state.message).toBe(`Replace Untitled Project with ${name}?`)
  })
})

describe('reduceImport outcomes', () => {
  const sameNameFile = projectFile({ id: 'file-id', name: 'Untitled Project' })

  it('replaces the map on confirm, keeping the open id for a same-name file', () => {
    const { state, announcement, replacement } = reduceAll([
      parsed(sameNameFile),
      { type: IMPORT_EVENT.confirm },
    ])

    expect(replacement).toEqual({
      project: { id: 'open-id', name: 'Untitled Project', type: 'software' },
      nodes: sameNameFile.nodes,
      edges: sameNameFile.edges,
    })
    expect(announcement).toBe('Imported Untitled Project, 2 steps')
    expect(state).toEqual({ type: 'idle', status: 'Imported Untitled Project, 2 steps' })
  })

  it('keeps the open id and takes the file name for a file with another name and id', () => {
    const file = projectFile({ id: 'abc', name: 'Checkout Revamp' })
    const { replacement } = reduceAll([parsed(file), { type: IMPORT_EVENT.confirm }])
    expect(replacement.project).toEqual({
      id: 'open-id',
      name: 'Checkout Revamp',
      type: 'software',
    })
  })

  it('keeps the id of the project open at confirm, not the one open when the file was read', () => {
    const file = projectFile({ id: 'abc', name: 'Checkout Revamp' })
    const renamed = { id: 'open-id', name: 'Renamed While Asking', type: 'software' }
    const { replacement } = reduceAll([
      parsed(file),
      { type: IMPORT_EVENT.confirm, project: renamed },
    ])
    expect(replacement.project).toEqual({
      id: 'open-id',
      name: 'Checkout Revamp',
      type: 'software',
    })
    const moved = { id: 'other-id', name: 'Untitled Project', type: 'software' }
    const second = reduceAll([parsed(file), { type: IMPORT_EVENT.confirm, project: moved }])
    expect(second.replacement.project).toEqual({
      id: 'other-id',
      name: 'Checkout Revamp',
      type: 'software',
    })
  })

  it('keeps the type of a same-type file when an office project is replaced', () => {
    const openOffice = { id: 'open-id', name: 'Invoices', type: 'office' }
    const file = projectFile({ id: 'file-id', name: 'Payroll', type: 'office' })
    const { replacement } = reduceAll([
      { ...parsed(file), project: openOffice },
      { type: IMPORT_EVENT.confirm, project: openOffice },
    ])
    expect(replacement.project).toEqual({ id: 'open-id', name: 'Payroll', type: 'office' })
  })

  it('takes the type from the file also when the confirm event brings no project', () => {
    const file = projectFile({ id: 'file-id', name: 'Payroll', type: 'office' })
    const openOffice = { ...OPEN_PROJECT, type: 'office' }
    const { replacement } = reduceAll([
      { ...parsed(file), project: openOffice },
      { type: IMPORT_EVENT.confirm },
    ])
    expect(replacement.project.type).toBe('office')
  })

  it('says "1 step" for a single step', () => {
    const file = projectFile({ id: 'x', name: 'Solo' }, [step('a', 'Plan')])
    expect(reduceAll([parsed(file), { type: IMPORT_EVENT.confirm }]).announcement).toBe(
      'Imported Solo, 1 step',
    )
  })

  it('restores the earlier success status on cancel', () => {
    const afterSuccess = reduceAll([parsed(sameNameFile), { type: IMPORT_EVENT.confirm }]).state
    const { state } = reduceAll([parsed(sameNameFile), { type: IMPORT_EVENT.cancel }], afterSuccess)
    expect(state).toEqual({ type: 'idle', status: 'Imported Untitled Project, 2 steps' })
  })

  it('changes nothing on cancel and announces it', () => {
    const { state, announcement, replacement } = reduceAll([
      parsed(sameNameFile),
      { type: IMPORT_EVENT.cancel },
    ])

    expect(state).toEqual(INITIAL_IMPORT_STATE)
    expect(announcement).toBe('Import cancelled')
    expect(replacement).toBeNull()
  })

  it('shows and announces a parse error', () => {
    const { state, announcement, replacement } = reduceImport(
      INITIAL_IMPORT_STATE,
      failed(NOT_JSON),
    )

    expect(state).toEqual({ type: 'error', problems: [problemOf(NOT_JSON)] })
    expect(announcement).toBe(`Import rejected: 1 problem. ${NOT_JSON}`)
    expect(replacement).toBeNull()
  })

  it('holds every problem in the error state and announces the count and the first one', () => {
    const problems = [problemOf('First one.'), problemOf('Second one.')]
    const { state, announcement, replacement } = reduceImport(
      INITIAL_IMPORT_STATE,
      failedWith(problems),
    )

    expect(state).toEqual({ type: 'error', problems })
    expect(announcement).toBe('Import rejected: 2 problems. First one.')
    expect(replacement).toBeNull()
  })

  it('drops the error when a later file parses', () => {
    const { state } = reduceAll([failed(NOT_JSON), parsed(sameNameFile)])
    expect(state.type).toBe('confirming')
  })

  it('clears an error after a later success', () => {
    const { state } = reduceAll([
      failed(NOT_JSON),
      parsed(sameNameFile),
      { type: IMPORT_EVENT.confirm },
    ])
    expect(state).toEqual({ type: 'idle', status: 'Imported Untitled Project, 2 steps' })
  })

  it('clears an error on dismiss without announcing', () => {
    const { state, announcement } = reduceAll([failed(NOT_JSON), { type: IMPORT_EVENT.dismiss }])
    expect(state).toEqual(INITIAL_IMPORT_STATE)
    expect(announcement).toBeNull()
  })

  it('replaces a prior success status when a new file fails', () => {
    const afterSuccess = reduceAll([parsed(sameNameFile), { type: IMPORT_EVENT.confirm }]).state
    expect(reduceImport(afterSuccess, failed(NOT_JSON)).state).toEqual({
      type: 'error',
      problems: [problemOf(NOT_JSON)],
    })
  })

  it.each([
    [IMPORT_EVENT.confirm, INITIAL_IMPORT_STATE],
    [IMPORT_EVENT.cancel, INITIAL_IMPORT_STATE],
    [IMPORT_EVENT.dismiss, { type: 'idle', status: 'Imported A, 1 step' }],
    [IMPORT_EVENT.confirm, { type: 'error', problems: [problemOf(NOT_JSON)] }],
    [IMPORT_EVENT.cancel, { type: 'error', problems: [problemOf(NOT_JSON)] }],
  ])('ignores %s in a state that cannot take it', (type, state) => {
    expect(reduceImport(state, { type })).toEqual({ state, announcement: null, replacement: null })
  })

  it('ignores dismiss while confirming', () => {
    const confirming = confirmFor(sameNameFile).state
    expect(reduceImport(confirming, { type: IMPORT_EVENT.dismiss }).state).toBe(confirming)
  })
})

describe('reduceImport from a card', () => {
  const card = { id: 'p1', name: 'Checkout', type: 'software' }
  const fromCard = (file) => ({ ...parsed(file), project: card })

  it('asks to replace the card by its name, and keeps its id', () => {
    const file = projectFile({ id: 'file-id', name: 'Payments' })
    const { state } = reduceImport(INITIAL_IMPORT_STATE, fromCard(file))
    expect(state.message).toBe('Replace Checkout with Payments?')
    const { replacement } = reduceImport(state, { type: IMPORT_EVENT.confirm, project: card })
    expect(replacement.project).toEqual({ id: 'p1', name: 'Payments', type: 'software' })
  })
})

describe('checkReplaceType', () => {
  const officeFile = projectFile({ id: 'f', name: 'Payroll', type: 'office' })
  const softwareFile = projectFile({ id: 'f', name: 'Checkout', type: 'software' })

  it('refuses an office file for a software project with one STORE_TYPE_MISMATCH naming both types', () => {
    const [only, ...rest] = checkReplaceType('software', officeFile)
    expect(rest).toEqual([])
    expect(only.code).toBe('STORE_TYPE_MISMATCH')
    expect(only.message).toBe(
      "This file is an Office project, and this project is a Software project, so it can't replace it. To use this file, choose Import project on the homepage.",
    )
  })

  it('refuses a software file for an office project, naming both types', () => {
    const [only] = checkReplaceType('office', softwareFile)
    expect(only.message).toContain('This file is a Software project, and this project is an Office')
  })

  it.each([
    ['software', softwareFile],
    ['office', officeFile],
  ])('accepts a %s file for a project of the same type', (type, file) => {
    expect(checkReplaceType(type, file)).toEqual([])
  })

  it('reads a target with no type as software', () => {
    expect(checkReplaceType(undefined, softwareFile)).toEqual([])
    expect(checkReplaceType(undefined, officeFile).map(({ code }) => code)).toEqual([
      'STORE_TYPE_MISMATCH',
    ])
  })
})

describe('reduceImport type check', () => {
  const office = { id: 'p1', name: 'Invoices', type: 'office' }
  const software = { id: 'p2', name: 'Checkout', type: 'software' }
  const fileOf = (type) => projectFile({ id: 'file-id', name: 'Payments', type })
  const parsedFor = (project, file) => ({ ...parsed(file), project })

  it.each([
    ['an office file over a software project', software, fileOf('office')],
    ['a software file over an office project', office, fileOf('software')],
  ])('refuses %s with no confirmation', (_case, target, file) => {
    const { state, announcement, replacement } = reduceImport(
      INITIAL_IMPORT_STATE,
      parsedFor(target, file),
    )
    expect(state.type).toBe('error')
    expect(state.problems.map(({ code }) => code)).toEqual(['STORE_TYPE_MISMATCH'])
    expect(announcement).toContain('Import rejected: 1 problem.')
    expect(replacement).toBeNull()
  })

  it('shows the refusal as an import error that dismisses', () => {
    const { state } = reduceImport(INITIAL_IMPORT_STATE, parsedFor(software, fileOf('office')))
    expect(describeImportStatus(state)).toMatchObject({ isError: true })
    expect(reduceImport(state, { type: IMPORT_EVENT.dismiss }).state).toEqual(INITIAL_IMPORT_STATE)
  })

  it.each([
    ['software', software],
    ['office', office],
  ])('asks to confirm a %s file over a project of the same type', (type, target) => {
    const { state } = reduceImport(INITIAL_IMPORT_STATE, parsedFor(target, fileOf(type)))
    expect(state.type).toBe('confirming')
  })

  it('counts a software file, as an older file upgrades to, as software in both directions', () => {
    const upgraded = fileOf('software')
    expect(reduceImport(INITIAL_IMPORT_STATE, parsedFor(software, upgraded)).state.type).toBe(
      'confirming',
    )
    const refused = reduceImport(INITIAL_IMPORT_STATE, parsedFor(office, upgraded)).state
    expect(refused.problems.map(({ code }) => code)).toEqual(['STORE_TYPE_MISMATCH'])
  })

  it.each([
    ['refuses an office file', 'office', 'error'],
    ['asks to confirm a software file', 'software', 'confirming'],
  ])('reads a project with no type as software: %s', (_case, fileType, stateType) => {
    const { state } = reduceImport(
      INITIAL_IMPORT_STATE,
      parsedFor({ id: 'p3', name: 'Untyped' }, fileOf(fileType)),
    )
    expect(state.type).toBe(stateType)
  })

  it('reports a file that failed to parse, not a type mismatch', () => {
    const { state } = reduceImport(INITIAL_IMPORT_STATE, {
      ...failed('Bad type.'),
      project: office,
    })
    expect(state.problems.map(({ code }) => code)).toEqual(['CONN_SELF'])
  })
})

describe('reduceImport reset', () => {
  it.each([
    ['idle with an outcome', { type: 'idle', status: 'Imported A, 1 step' }],
    ['an error', { type: 'error', problems: [problemOf(NOT_JSON)] }],
  ])('clears %s without announcing', (_, state) => {
    expect(reduceImport(state, { type: IMPORT_EVENT.reset })).toEqual({
      state: INITIAL_IMPORT_STATE,
      announcement: null,
      replacement: null,
    })
  })
})

describe('importNotices', () => {
  it('lists the edited notice, then the AI notice, for a parsed file', () => {
    const changedBy = { tool: 'aie-mcp', at: '2026-11-20T09:30:00.000Z' }
    expect(importNotices({ edited: false })).toEqual([])
    expect(importNotices({ edited: true, changedBy })).toEqual([
      EDITED_NOTICE,
      AI_NOTICE('aie-mcp', '2026-11-20'),
    ])
  })
})

describe('reduceImport with an edited file', () => {
  const file = projectFile({ id: 'file-id', name: 'Untitled Project' })
  const EDITED_OUTCOME = `Imported Untitled Project, 2 steps. ${EDITED_NOTICE}`

  it('states the notice text that the dialog and the outcome share', () => {
    expect(EDITED_NOTICE).toBe('This file was changed outside AI Enabler after it was exported.')
  })

  it.each([
    ['an edited file', true, [EDITED_NOTICE]],
    ['an untouched file', false, []],
  ])('holds the notices of %s in the confirmation', (_name, edited, notices) => {
    expect(reduceImport(INITIAL_IMPORT_STATE, parsed(file, edited)).state.notices).toEqual(notices)
  })

  it('announces the question and the notice when the confirmation opens', () => {
    const { announcement } = reduceImport(INITIAL_IMPORT_STATE, parsed(file, true))
    expect(announcement).toBe(
      `Replace Untitled Project with the imported version of Untitled Project? ${EDITED_NOTICE}`,
    )
  })

  it('announces nothing when the confirmation of an untouched file opens', () => {
    expect(reduceImport(INITIAL_IMPORT_STATE, parsed(file, false)).announcement).toBeNull()
  })

  it('adds the notice to the outcome announcement and the status line', () => {
    const { state, announcement } = reduceAll([parsed(file, true), { type: IMPORT_EVENT.confirm }])
    expect(announcement).toBe(EDITED_OUTCOME)
    expect(describeImportStatus(state)).toEqual({ text: EDITED_OUTCOME, isError: false })
  })

  it('still replaces the map on confirm', () => {
    const { replacement } = reduceAll([parsed(file, true), { type: IMPORT_EVENT.confirm }])
    expect(replacement).toEqual({
      project: { id: 'open-id', name: 'Untitled Project', type: 'software' },
      nodes: file.nodes,
      edges: file.edges,
    })
  })

  it('leaves the outcome announcement of an untouched file without the notice', () => {
    const { announcement } = reduceAll([parsed(file, false), { type: IMPORT_EVENT.confirm }])
    expect(announcement).toBe('Imported Untitled Project, 2 steps')
  })

  it('cancels as before and announces nothing about the edit', () => {
    const { state, announcement } = reduceAll([parsed(file, true), { type: IMPORT_EVENT.cancel }])
    expect(state).toEqual(INITIAL_IMPORT_STATE)
    expect(announcement).toBe('Import cancelled')
  })
})

describe('reduceImport with a file changed by an AI tool', () => {
  const file = projectFile({ id: 'file-id', name: 'Untitled Project' })
  const changedBy = { tool: 'aie-mcp', at: '2026-11-20T09:30:00.000Z' }
  const NOTICE =
    'This file was changed by AI tools (aie-mcp) on 2026-11-20. Review the steps and numbers before relying on them.'
  const QUESTION = 'Replace Untitled Project with the imported version of Untitled Project?'
  const OUTCOME = `Imported Untitled Project, 2 steps. ${NOTICE}`

  it('builds the notice from a tool and a date', () => {
    expect(AI_NOTICE('aie-mcp', '2026-11-20')).toBe(NOTICE)
    expect(AI_NOTICE('other-tool', '2027-01-02')).toBe(
      'This file was changed by AI tools (other-tool) on 2027-01-02. Review the steps and numbers before relying on them.',
    )
  })

  it('holds only the AI notice in the confirmation of an unedited file', () => {
    const { state } = reduceImport(INITIAL_IMPORT_STATE, parsed(file, false, changedBy))
    expect(state.notices).toEqual([NOTICE])
  })

  it('holds the edited notice before the AI notice when both apply', () => {
    const { state } = reduceImport(INITIAL_IMPORT_STATE, parsed(file, true, changedBy))
    expect(state.notices).toEqual([EDITED_NOTICE, NOTICE])
  })

  it('speaks the edited notice before the AI notice, in the question and in the outcome', () => {
    const { announcement } = reduceImport(INITIAL_IMPORT_STATE, parsed(file, true, changedBy))
    expect(announcement).toBe(`${QUESTION} ${EDITED_NOTICE} ${NOTICE}`)
    const outcome = reduceAll([parsed(file, true, changedBy), { type: IMPORT_EVENT.confirm }])
    expect(outcome.announcement).toBe(
      `Imported Untitled Project, 2 steps. ${EDITED_NOTICE} ${NOTICE}`,
    )
  })

  it('announces the question and the AI notice when the confirmation opens', () => {
    const { announcement } = reduceImport(INITIAL_IMPORT_STATE, parsed(file, false, changedBy))
    expect(announcement).toBe(`${QUESTION} ${NOTICE}`)
    expect(announcement).not.toContain('outside AI Enabler')
  })

  it('adds the AI notice to the outcome announcement and the status line', () => {
    const { state, announcement } = reduceAll([
      parsed(file, false, changedBy),
      { type: IMPORT_EVENT.confirm },
    ])
    expect(announcement).toBe(OUTCOME)
    expect(describeImportStatus(state)).toEqual({ text: OUTCOME, isError: false })
  })

  it('names the UTC day of a time with an offset', () => {
    const late = { tool: 'aie-mcp', at: '2026-11-20T23:30:00-05:00' }
    const { state } = reduceImport(INITIAL_IMPORT_STATE, parsed(file, false, late))
    expect(state.notices).toEqual([AI_NOTICE('aie-mcp', '2026-11-21')])
  })

  it('still replaces the map on confirm', () => {
    const { replacement } = reduceAll([
      parsed(file, false, changedBy),
      { type: IMPORT_EVENT.confirm },
    ])
    expect(replacement).toEqual({
      project: { id: 'open-id', name: 'Untitled Project', type: 'software' },
      nodes: file.nodes,
      edges: file.edges,
    })
  })

  it('cancels as before and does not repeat the notice', () => {
    const { state, announcement } = reduceAll([
      parsed(file, false, changedBy),
      { type: IMPORT_EVENT.cancel },
    ])
    expect(state).toEqual(INITIAL_IMPORT_STATE)
    expect(announcement).toBe('Import cancelled')
  })

  it('shows only the edited notice for an edited file that has no changedBy', () => {
    const { state, announcement } = reduceImport(INITIAL_IMPORT_STATE, parsed(file, true))
    expect(state.notices).toEqual([EDITED_NOTICE])
    expect(announcement).toBe(`${QUESTION} ${EDITED_NOTICE}`)
    expect(announcement).not.toContain('AI tools')
  })

  it('holds no notices for an untouched, unmarked file', () => {
    const { state, announcement } = reduceImport(INITIAL_IMPORT_STATE, parsed(file))
    expect(state.notices).toEqual([])
    expect(announcement).toBeNull()
  })

  it('has no notice in the outcome of an untouched, unmarked file', () => {
    const { announcement } = reduceAll([parsed(file), { type: IMPORT_EVENT.confirm }])
    expect(announcement).toBe('Imported Untitled Project, 2 steps')
  })

  it('shows no AI notice when the file is rejected', () => {
    const { state, announcement } = reduceImport(INITIAL_IMPORT_STATE, failed(NOT_JSON))
    expect(state).not.toHaveProperty('notices')
    expect(announcement).not.toContain('AI tools')
  })
})

describe('the replacement of a confirmed import', () => {
  it('is an in-memory project with only the allowlisted node and edge fields', () => {
    const file = projectFile({ id: 'p', name: 'P' }, [
      {
        id: 'a',
        type: 'step',
        position: { x: 1, y: 2, z: 3 },
        data: { label: 'Plan', pt: 5, lt: 9, ca: 80, queue: 2, batch: 3, onClick: 'x' },
        style: { display: 'none' },
        className: 'evil',
        hidden: true,
        selected: true,
      },
    ])
    file.edges = [{ id: 'e', source: 'a', target: 'a', animated: true, style: { stroke: 'red' } }]

    const { replacement } = reduceAll([parsed(file), { type: IMPORT_EVENT.confirm }])

    expect(replacement).toEqual({
      project: { id: 'open-id', name: 'P', type: 'software' },
      nodes: [
        {
          id: 'a',
          type: 'step',
          position: { x: 1, y: 2 },
          data: { label: 'Plan', pt: 5, lt: 9, ca: 80, queue: 2, batch: 3 },
        },
      ],
      edges: [{ id: 'e', source: 'a', target: 'a' }],
    })
  })
})

describe('describeImportStatus', () => {
  it('shows nothing before any import', () => {
    expect(describeImportStatus(INITIAL_IMPORT_STATE)).toBeNull()
  })

  const itemOf = (message) => ({
    code: 'CONN_SELF',
    message,
    fix: 'Fix it.',
    docs: '#/help/problems/CONN_SELF',
  })

  it('leads the problems with the count and lists their message and fix in order', () => {
    expect(describeImportStatus(reduceAll([failedWith(manyProblems(2))]).state)).toEqual({
      isError: true,
      view: {
        heading: 'Import rejected: 2 problems',
        items: [itemOf('Problem 1.'), itemOf('Problem 2.')],
        more: null,
      },
    })
  })

  it('announces the full count but only the first of many problems', () => {
    const { announcement } = reduceImport(INITIAL_IMPORT_STATE, failedWith(manyProblems(14)))
    expect(announcement).toBe('Import rejected: 14 problems. Problem 1.')
  })

  it('shows the last outcome after a replace, as a non-error', () => {
    const file = projectFile({ id: 'file-id', name: 'Checkout Revamp' })
    const { state } = reduceAll([parsed(file), { type: IMPORT_EVENT.confirm }])
    expect(describeImportStatus(state)).toEqual({
      text: 'Imported Checkout Revamp, 2 steps',
      isError: false,
    })
  })

  it('shows nothing while a confirmation is pending', () => {
    const file = projectFile({ id: 'file-id', name: 'Checkout Revamp' })
    expect(describeImportStatus(reduceAll([parsed(file)]).state)).toBeNull()
  })

  it('shows nothing after a cancel when nothing was imported before', () => {
    const file = projectFile({ id: 'file-id', name: 'Checkout Revamp' })
    expect(
      describeImportStatus(reduceAll([parsed(file), { type: IMPORT_EVENT.cancel }]).state),
    ).toBeNull()
  })

  it('keeps the earlier success line after a cancel', () => {
    const file = projectFile({ id: 'file-id', name: 'Checkout Revamp' })
    const { state } = reduceAll([
      parsed(file),
      { type: IMPORT_EVENT.confirm },
      parsed(file),
      { type: IMPORT_EVENT.cancel },
    ])
    expect(describeImportStatus(state)).toEqual({
      text: 'Imported Checkout Revamp, 2 steps',
      isError: false,
    })
  })
})
