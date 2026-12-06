import { describe, expect, it } from 'vitest'
import { PUT_CONFLICT, PUT_EXPECT, checkPut, isStored, tombstoneOf } from './storeRevision.js'

const stored = (revision) => ({
  id: 'a',
  name: 'Alpha',
  modifiedAt: '2026-11-22T10:00:00.000Z',
  revision,
})

describe('checkPut', () => {
  it('counts an entry stored before revisions as revision 0', () => {
    const legacy = { id: 'a', name: 'Alpha', modifiedAt: '2026-11-22T10:00:00.000Z' }
    expect(checkPut(legacy, 0)).toEqual({ revision: 1 })
    expect(checkPut(legacy, 1)).toEqual({ conflict: PUT_CONFLICT.changed })
  })

  it.each([
    ['nothing stored, absent expected', undefined, PUT_EXPECT.absent, { revision: 1 }],
    ['nothing stored, any expected', undefined, undefined, { revision: 1 }],
    [
      'nothing stored, present expected',
      undefined,
      PUT_EXPECT.present,
      { conflict: PUT_CONFLICT.missing },
    ],
    ['nothing stored, a revision expected', undefined, 1, { conflict: PUT_CONFLICT.missing }],
    ['the revision expected', stored(3), 3, { revision: 4 }],
    ['another revision than expected', stored(3), 2, { conflict: PUT_CONFLICT.changed }],
    [
      'a project when absent is expected',
      stored(3),
      PUT_EXPECT.absent,
      { conflict: PUT_CONFLICT.changed },
    ],
    ['a project when present is expected', stored(3), PUT_EXPECT.present, { revision: 4 }],
  ])('gives %s', (_, entry, expectedRevision, outcome) => {
    expect(checkPut(entry, expectedRevision)).toEqual(outcome)
  })

  it('carries a removed project on from its revision', () => {
    const removed = tombstoneOf(stored(3))
    expect(checkPut(removed, PUT_EXPECT.absent)).toEqual({ revision: 4 })
    expect(checkPut(removed, 3)).toEqual({ conflict: PUT_CONFLICT.missing })
    expect(checkPut(removed, PUT_EXPECT.present)).toEqual({ conflict: PUT_CONFLICT.missing })
  })
})

describe('isStored', () => {
  it('holds for a project and not for nothing or a tombstone', () => {
    expect(isStored(stored(1))).toBe(true)
    expect(isStored(undefined)).toBe(false)
    expect(isStored(tombstoneOf(stored(1)))).toBe(false)
  })
})
