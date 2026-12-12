import { describe, expect, test } from 'vitest'
import { installDevAccess } from './devAccess.js'

const install = (overrides = {}) => {
  const target = {}
  installDevAccess(target, { version: '1.2.3', diagnosticsText: () => 'one\ntwo\n', ...overrides })
  return target
}

describe('installDevAccess', () => {
  test('sets aie with the version and the diagnostics text', () => {
    const { aie } = install()
    expect(aie.version).toBe('1.2.3')
    expect(aie.diagnostics()).toBe('one\ntwo\n')
  })

  test('diagnostics reads the text on every call', () => {
    let text = ''
    const { aie } = install({ diagnosticsText: () => text })
    text = 'later\n'
    expect(aie.diagnostics()).toBe('later\n')
  })

  test('aie holds exactly the version and diagnostics, frozen', () => {
    const { aie } = install()
    expect(Object.keys(aie)).toEqual(['version', 'diagnostics'])
    expect(Object.isFrozen(aie)).toBe(true)
  })

  test('assigning to aie throws in strict mode', () => {
    const target = install()
    expect(() => {
      'use strict'
      target.aie = {}
    }).toThrow(TypeError)
  })

  test('assigning to a member of aie throws in strict mode', () => {
    const { aie } = install()
    expect(() => {
      'use strict'
      aie.version = 'other'
    }).toThrow(TypeError)
    expect(() => {
      'use strict'
      aie.diagnostics = () => ''
    }).toThrow(TypeError)
  })

  test('aie is not enumerable on the target', () => {
    const target = install()
    expect(Object.keys(target)).toEqual([])
  })

  test('aie cannot be deleted or redefined', () => {
    const target = install()
    expect(Reflect.defineProperty(target, 'aie', { value: {} })).toBe(false)
    expect(Reflect.deleteProperty(target, 'aie')).toBe(false)
    expect(target.aie.version).toBe('1.2.3')
  })
})
