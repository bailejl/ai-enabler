import { describe, expect, it } from 'vitest'
import { PROBLEMS_HASH, problemHash } from './problemHash.js'

describe('problemHash', () => {
  it('names the problems index', () => {
    expect(PROBLEMS_HASH).toBe('#/help/problems')
  })

  it('appends the code to the index hash', () => {
    expect(problemHash('CONN_LOOP')).toBe('#/help/problems/CONN_LOOP')
  })

  it('leaves the code as written, with no encoding', () => {
    expect(problemHash('STEP_A B/C')).toBe('#/help/problems/STEP_A B/C')
  })
})
