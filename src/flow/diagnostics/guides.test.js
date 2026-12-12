import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import catalog from './catalog.json' with { type: 'json' }
import {
  fileAccessProblems,
  missingGuides,
  noToolProblems,
  orphanGuides,
  shapeProblems,
} from './guideChecks.js'
import { GUIDES_FOLDER, readGuides } from './readGuides.js'
import { CATALOG_CODES } from './problem.js'

// The real guides, read the way the server reads them.
const GUIDES = readGuides(GUIDES_FOLDER)
const GUIDE_CODES = Object.keys(GUIDES)

// These codes have no tool repair, so their guides say so and tell the user what to do.
const NO_TOOL_CODES = [
  'FILE_NOT_JSON',
  'FILE_NOT_A_PROJECT',
  'FILE_UNREADABLE',
  'FILE_TOO_LARGE',
  'APP_RENDER_FAILED',
  'APP_UNCAUGHT_ERROR',
  'APP_UNHANDLED_REJECTION',
  'APP_CLIPBOARD_BLOCKED',
  'STORE_UNAVAILABLE',
  'STORE_WRITE_FAILED',
  'STORE_PROJECT_NOT_FOUND',
  'STORE_FILE_INVALID',
  'STORE_TYPE_MISMATCH',
  'STORE_TAB_OUTDATED',
  'STORE_CHANGED_ELSEWHERE',
  'STORE_DELETED_ELSEWHERE',
  'USAGE_SEND_FAILED',
]

// The three codes project types add.
const PROJECT_TYPE_CODES = [
  'FILE_PROJECT_TYPE_INVALID',
  'CMD_PROJECT_TYPE_INVALID',
  'STORE_TYPE_MISMATCH',
]

const SRC_DIR = fileURLToPath(new URL('../../', import.meta.url))

// Source files in src/ that are not tests, as paths relative to src/.
const nonTestSourceFiles = () =>
  readdirSync(SRC_DIR, { recursive: true }).filter(
    (path) => /\.jsx?$/.test(path) && !/\.test\.jsx?$/.test(path),
  )

describe('the repair guides', () => {
  it('has a guide for every catalog code', () => {
    expect(missingGuides(CATALOG_CODES, GUIDES)).toEqual([])
  })

  it('has no guide for a code that is not in the catalog', () => {
    expect(orphanGuides(CATALOG_CODES, GUIDES)).toEqual([])
  })

  it.each(GUIDE_CODES)('%s has the catalog title and the three sections', (code) => {
    expect(shapeProblems(code, catalog[code]?.title, GUIDES[code])).toEqual([])
  })

  it.each(GUIDE_CODES)('%s never sends the agent to the project file', (code) => {
    expect(fileAccessProblems(code, GUIDES[code])).toEqual([])
  })

  it.each(NO_TOOL_CODES)('%s says no tool repairs it and tells the user what to do', (code) => {
    expect(noToolProblems(code, GUIDES[code])).toEqual([])
  })
})

describe('the project type codes', () => {
  it.each(PROJECT_TYPE_CODES)('%s has a catalog entry and a guide', (code) => {
    expect(CATALOG_CODES).toContain(code)
    expect(GUIDE_CODES).toContain(code)
  })

  it('has a STORE_TYPE_MISMATCH guide that says files saved before project types count as Software', () => {
    expect(GUIDES.STORE_TYPE_MISMATCH).toMatch(/saved before project types[^.]*Software/i)
  })

  it('has a STORE_TYPE_MISMATCH guide that points to Import project', () => {
    expect(GUIDES.STORE_TYPE_MISMATCH).toContain('Import project')
  })
})

describe('the usage count code', () => {
  it('has a USAGE_SEND_FAILED guide that says no action is needed', () => {
    expect(GUIDES.USAGE_SEND_FAILED).toMatch(/no action is needed/i)
  })
})

describe('the browser app', () => {
  it('has source files to check', () => {
    expect(nonTestSourceFiles()).toContain(join('flow', 'diagnostics', 'readGuides.js'))
  })

  it('never imports the guide reader or the guide source', () => {
    const importers = nonTestSourceFiles().filter(
      (path) =>
        !path.endsWith('readGuides.js') &&
        /readGuides|guideSource/.test(readFileSync(join(SRC_DIR, path), 'utf8')),
    )

    expect(importers).toEqual([])
  })
})
