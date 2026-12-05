import { describe, expect, it } from 'vitest'
import readCreatedState from './read-created-state'

describe('readCreatedState', () => {
  it('is true when the state says the page was created', () => {
    expect(readCreatedState({ created: true })).toBe(true)
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'created'],
    ['true itself', true],
    ['an empty object', {}],
    ['created false', { created: false }],
    ['created as a string', { created: 'true' }],
    ['created as 1', { created: 1 }],
    ['another key', { deleted: 'Namas' }],
  ])('is false for %s', (_name, state) => {
    expect(readCreatedState(state)).toBe(false)
  })
})
