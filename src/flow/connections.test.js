import { describe, expect, it, vi } from 'vitest'
import { connectionProblem, findEdgeProblems, isValidConnection, reachable } from './connections.js'

const edge = (source, target) => ({ id: `${source}-${target}`, source, target })
const ideaToPlanToBuild = [edge('Idea', 'Plan'), edge('Plan', 'Build')]

describe('connectionProblem', () => {
  it.each([
    ['Build', 'Test', null],
    ['Idea', 'Build', null],
    ['Test', 'Build', null],
    ['Plan', 'Plan', 'self'],
    ['Idea', 'Plan', 'duplicate'],
    ['Build', 'Idea', 'loop'],
    ['Plan', 'Idea', 'loop'],
  ])('%s→%s given Idea→Plan, Plan→Build: %s', (source, target, expected) => {
    expect(connectionProblem(ideaToPlanToBuild, { source, target })).toBe(expected)
  })

  it('accepts any connection between different steps on an empty graph', () => {
    expect(connectionProblem([], { source: 'A', target: 'B' })).toBeNull()
  })

  it('rejects a self connection on an empty graph', () => {
    expect(connectionProblem([], { source: 'A', target: 'A' })).toBe('self')
  })
})

describe('isValidConnection', () => {
  it('accepts a connection with no problem', () => {
    expect(isValidConnection(ideaToPlanToBuild)({ source: 'Build', target: 'Test' })).toBe(true)
  })

  it.each([
    ['Plan', 'Plan'],
    ['Idea', 'Plan'],
    ['Build', 'Idea'],
  ])('rejects %s→%s', (source, target) => {
    expect(isValidConnection(ideaToPlanToBuild)({ source, target })).toBe(false)
  })

  it('ignores extra connection fields such as handles', () => {
    const connection = { source: 'Build', target: 'Test', sourceHandle: 'out', targetHandle: 'in' }
    expect(isValidConnection(ideaToPlanToBuild)(connection)).toBe(true)
  })
})

describe('reachable', () => {
  it.each([
    ['Idea', 'Build', true],
    ['Build', 'Idea', false],
    ['Idea', 'Idea', true],
    ['Idea', 'Unknown', false],
  ])('%s to %s: %s', (from, to, expected) => {
    expect(reachable(ideaToPlanToBuild, from, to)).toBe(expected)
  })

  it('reaches nothing on an empty graph', () => {
    expect(reachable([], 'A', 'B')).toBe(false)
  })

  it('terminates on cyclic input', () => {
    const cycle = [edge('A', 'B'), edge('B', 'C'), edge('C', 'A')]
    expect(reachable(cycle, 'A', 'C')).toBe(true)
    expect(reachable(cycle, 'A', 'Z')).toBe(false)
  })
})

describe('findEdgeProblems', () => {
  it('reports self, duplicate and loop for A→A, A→B, A→B, B→A', () => {
    const edges = [edge('A', 'A'), edge('A', 'B'), { ...edge('A', 'B'), id: 'dup' }, edge('B', 'A')]
    expect(findEdgeProblems(edges)).toEqual([
      { kind: 'self', edge: edges[0] },
      { kind: 'duplicate', edge: edges[2] },
      { kind: 'loop', edge: edges[3] },
    ])
  })

  it('reports nothing for an empty graph', () => {
    expect(findEdgeProblems([])).toEqual([])
  })

  it('reports nothing for a branching and fan-in graph', () => {
    const edges = [edge('A', 'B'), edge('A', 'C'), edge('B', 'D'), edge('C', 'D')]
    expect(findEdgeProblems(edges)).toEqual([])
  })

  it('reports a loop in a three-step cycle', () => {
    const edges = [edge('A', 'B'), edge('B', 'C'), edge('C', 'A')]
    expect(findEdgeProblems(edges)).toEqual([{ kind: 'loop', edge: edges[2] }])
  })

  // These count work instead of timing the run, so machine load cannot fail them. In a
  // reverse-ordered chain every loop check walks the whole chain accepted so far, so the walk is
  // quadratic by design; the guards keep edge reads linear and the walk no worse than quadratic.
  const SMALL_CHAIN = 200
  const DOUBLED_CHAIN = 2 * SMALL_CHAIN
  const reverseChain = (chainLength, makeEdge) =>
    Array.from({ length: chainLength }, (_, i) =>
      makeEdge(`step-${chainLength - i - 1}`, `step-${chainLength - i}`),
    )

  const edgeReadsForReverseChain = (chainLength) => {
    const reads = { count: 0 }
    const countedEdge = (source, target) => ({
      get source() {
        reads.count += 1
        return source
      },
      get target() {
        reads.count += 1
        return target
      },
    })
    findEdgeProblems(reverseChain(chainLength, countedEdge))
    return reads.count
  }

  // The edge index is a Map, so its lookups count the steps of each walk.
  const indexLookupsForReverseChain = (chainLength) => {
    const edges = reverseChain(chainLength, edge)
    const lookups = vi.spyOn(Map.prototype, 'get')
    try {
      findEdgeProblems(edges)
      return lookups.mock.calls.length
    } finally {
      lookups.mockRestore()
    }
  }

  it('reports nothing for a reverse-ordered chain', () => {
    expect(findEdgeProblems(reverseChain(SMALL_CHAIN, edge))).toEqual([])
  })

  it('reads edges linearly: doubling the chain at most doubles the reads', () => {
    expect(edgeReadsForReverseChain(DOUBLED_CHAIN)).toBeLessThanOrEqual(
      2 * edgeReadsForReverseChain(SMALL_CHAIN),
    )
  })

  // Quadratic growth gives 4x when the chain doubles; a cubic walk would give 8x.
  it('walks at most quadratically: doubling the chain at most quadruples the lookups', () => {
    const smallLookups = indexLookupsForReverseChain(SMALL_CHAIN)
    expect(smallLookups).toBeGreaterThan(0)
    expect(indexLookupsForReverseChain(DOUBLED_CHAIN)).toBeLessThanOrEqual(4 * smallLookups)
  })

  // Deep enough to overflow a recursive walk, which is why the loop check uses its own stack.
  it('finds the loop that closes a 5,000-step chain', () => {
    const chainLength = 5000
    const chain = Array.from({ length: chainLength - 1 }, (_, i) =>
      edge(`step-${i}`, `step-${i + 1}`),
    )
    const closing = edge(`step-${chainLength - 1}`, 'step-0')
    expect(findEdgeProblems([...chain, closing])).toEqual([{ kind: 'loop', edge: closing }])
  })
})
