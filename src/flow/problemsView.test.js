import { describe, expect, it } from 'vitest'
import { docsFor } from './diagnostics/problem.js'
import { MAX_LISTED_PROBLEMS, toProblemsView, toRejection } from './problemsView.js'

const HEADING = 'Import rejected'
const CODE = 'CONN_SELF'
const DOCS = '#/help/problems/CONN_SELF'

const problemOf = (index) => ({
  code: CODE,
  severity: 'error',
  message: `Problem ${index}.`,
  fix: `Fix ${index}.`,
})
const manyProblems = (count) => Array.from({ length: count }, (_, index) => problemOf(index + 1))

describe('toProblemsView', () => {
  it('keeps the heading and gives each problem its message and fix, with no "more" line', () => {
    const view = toProblemsView('Import rejected: 2 problems', manyProblems(2))

    expect(view).toEqual({
      heading: 'Import rejected: 2 problems',
      items: [
        { code: CODE, message: 'Problem 1.', fix: 'Fix 1.', docs: DOCS },
        { code: CODE, message: 'Problem 2.', fix: 'Fix 2.', docs: DOCS },
      ],
      more: null,
    })
  })

  it('lists exactly 10 problems with no "more" line', () => {
    const view = toProblemsView(HEADING, manyProblems(10))

    expect(MAX_LISTED_PROBLEMS).toBe(10)
    expect(view.items).toHaveLength(10)
    expect(view.more).toBeNull()
  })

  it('lists the first 10 of 11 problems and says "and 1 more"', () => {
    const view = toProblemsView(HEADING, manyProblems(11))

    expect(view.items).toHaveLength(10)
    expect(view.more).toBe('and 1 more')
  })

  it('lists the first 10 of 14 problems in order and says "and 4 more"', () => {
    const view = toProblemsView(HEADING, manyProblems(14))

    expect(view.items.map(({ message }) => message)).toEqual(
      manyProblems(10).map(({ message }) => message),
    )
    expect(view.more).toBe('and 4 more')
  })

  it('keeps the code, step id, connection id and field, and drops untrusted text', () => {
    const detailed = {
      ...problemOf(1),
      stepId: 'build',
      edgeId: 'plan->build',
      field: 'position',
      untrusted: { label: 'attacker words' },
    }

    const [item] = toProblemsView(HEADING, [detailed]).items

    expect(item).toEqual({
      code: CODE,
      message: 'Problem 1.',
      fix: 'Fix 1.',
      docs: DOCS,
      stepId: 'build',
      edgeId: 'plan->build',
      field: 'position',
    })
    expect(item).not.toHaveProperty('untrusted')
  })

  it('leaves out detail keys a problem does not have', () => {
    const [item] = toProblemsView(HEADING, [problemOf(1)]).items

    expect(Object.keys(item).sort()).toEqual(['code', 'docs', 'fix', 'message'])
  })

  it('gives each item the docs link of its code from the catalog', () => {
    const [item] = toProblemsView(HEADING, [problemOf(1)]).items

    expect(item.docs).toBe(docsFor(CODE))
  })

  it("takes an item's docs from the catalog it is given, not from a fixed link per code", () => {
    const stubCatalog = { X_OTHER: { docs: '#/help/problems/X_OTHER_PAGE' } }
    const lookup = (code) => stubCatalog[code].docs
    const problems = [{ ...problemOf(1), code: 'X_OTHER' }]

    const [item] = toProblemsView(HEADING, problems, lookup).items

    expect(item.docs).toBe('#/help/problems/X_OTHER_PAGE')
  })

  it('does not keep severity or other fields on an item', () => {
    const [item] = toProblemsView(HEADING, [{ ...problemOf(1), extra: 'x' }]).items

    expect(item).not.toHaveProperty('severity')
    expect(item).not.toHaveProperty('extra')
  })
})

describe('toRejection', () => {
  it('words the heading, the view and the announcement from the subject and the problems', () => {
    const problems = manyProblems(2)
    const rejection = toRejection('Edit', problems)

    expect(rejection.heading).toBe('Edit rejected: 2 problems')
    expect(rejection.view).toEqual(toProblemsView('Edit rejected: 2 problems', problems))
    expect(rejection.announcement).toBe('Edit rejected: 2 problems. Problem 1.')
  })

  it('counts one problem in the singular', () => {
    expect(toRejection('Import', manyProblems(1)).heading).toBe('Import rejected: 1 problem')
  })
})
