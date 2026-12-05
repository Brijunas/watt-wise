import { describe, expect, it } from 'vitest'
import readDeletedState from './read-deleted-state'

describe('readDeletedState', () => {
  it('reads the name of the deleted object', () => {
    expect(readDeletedState({ deleted: 'Namas' })).toBe('Namas')
  })

  it('keeps an empty name as a name', () => {
    expect(readDeletedState({ deleted: '' })).toBe('')
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'Namas'],
    ['a number', 3],
    ['an empty object', {}],
    ['another key', { created: true }],
    ['a number name', { deleted: 3 }],
    ['a null name', { deleted: null }],
    ['a true flag', { deleted: true }],
  ])('reads no notice from %s', (_name, state) => {
    expect(readDeletedState(state)).toBeUndefined()
  })
})
