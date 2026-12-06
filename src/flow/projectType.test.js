import { describe, it, expect } from 'vitest'
import {
  PROJECT_TYPES,
  DEFAULT_PROJECT_TYPE,
  isProjectType,
  projectTypeLabel,
  otherProjectType,
  typeOf,
  convertProjectType,
} from './projectType.js'
import { makeMemoryProject } from './testHelpers.js'

const deepFreeze = (value) => {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

describe('PROJECT_TYPES and DEFAULT_PROJECT_TYPE', () => {
  it('lists software then office', () => {
    expect(PROJECT_TYPES).toEqual(['software', 'office'])
  })

  it('is frozen', () => {
    expect(Object.isFrozen(PROJECT_TYPES)).toBe(true)
  })

  it('defaults a new project to software', () => {
    expect(DEFAULT_PROJECT_TYPE).toBe('software')
  })
})

describe('isProjectType', () => {
  it.each(['software', 'office'])('accepts %s', (value) => {
    expect(isProjectType(value)).toBe(true)
  })

  it.each([
    ['another word', 'hardware'],
    ['an empty string', ''],
    ['a different case', 'Software'],
    ['a number', 3],
    ['null', null],
    ['undefined', undefined],
    ['an array', ['office']],
  ])('rejects %s', (_label, value) => {
    expect(isProjectType(value)).toBe(false)
  })
})

describe('projectTypeLabel', () => {
  it('labels software', () => {
    expect(projectTypeLabel('software')).toBe('Software')
  })

  it('labels office', () => {
    expect(projectTypeLabel('office')).toBe('Office')
  })

  it.each([undefined, 'hardware'])('reads %s as Software', (value) => {
    expect(projectTypeLabel(value)).toBe('Software')
  })
})

describe('otherProjectType', () => {
  it('swaps software to office', () => {
    expect(otherProjectType('software')).toBe('office')
  })

  it('swaps office to software', () => {
    expect(otherProjectType('office')).toBe('software')
  })

  it.each([undefined, 'hardware'])('treats %s as software, so the other is office', (value) => {
    expect(otherProjectType(value)).toBe('office')
  })
})

describe('typeOf', () => {
  it('reads the type of an index entry', () => {
    expect(typeOf({ id: 'a', name: 'A', modifiedAt: 1, type: 'office' })).toBe('office')
  })

  it('reads the type of an in-memory project object', () => {
    expect(typeOf({ id: 'a', name: 'A', type: 'software' })).toBe('software')
  })

  it('reads a missing type as software', () => {
    expect(typeOf({ id: 'a', name: 'A', modifiedAt: 1 })).toBe('software')
  })

  it.each([
    ['another word', 'hardware'],
    ['a different case', 'Office'],
    ['null', null],
    ['a number', 7],
  ])('reads %s as software', (_label, type) => {
    expect(typeOf({ id: 'a', type })).toBe('software')
  })

  it.each([undefined, null])('reads %s as software', (record) => {
    expect(typeOf(record)).toBe('software')
  })
})

describe('convertProjectType', () => {
  const memoryProject = () =>
    makeMemoryProject({
      project: { id: 'p1' },
      nodes: [{ id: 'a', type: 'step', position: { x: 0, y: 0 }, data: { label: 'A' } }],
      edges: [{ id: 'a->b', source: 'a', target: 'b' }],
    })

  it('sets the new type', () => {
    expect(convertProjectType(memoryProject(), 'office').project.type).toBe('office')
  })

  it('keeps id, name, steps and connections', () => {
    const source = memoryProject()
    const { project, nodes, edges } = convertProjectType(source, 'office')
    expect(project).toEqual({ id: 'p1', name: 'Checkout', type: 'office' })
    expect(nodes).toEqual(source.nodes)
    expect(edges).toEqual(source.edges)
  })

  it('sets a type on a project that had none', () => {
    const { project, ...rest } = memoryProject()
    const untyped = { ...rest, project: { id: project.id, name: project.name } }
    expect(convertProjectType(untyped, 'office').project).toEqual({
      id: 'p1',
      name: 'Checkout',
      type: 'office',
    })
  })

  it('returns new objects and leaves the input unchanged', () => {
    const source = deepFreeze(memoryProject())
    const converted = convertProjectType(source, 'office')
    expect(converted).not.toBe(source)
    expect(converted.project).not.toBe(source.project)
    expect(source).toEqual(memoryProject())
  })
})
