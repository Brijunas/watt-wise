import { describe, expect, it } from 'vitest'
import { fromImportState, readFromImportState } from './from-import-state'

describe('fromImportState', () => {
  it('is the flag the object page reads', () => {
    expect(fromImportState).toEqual({ fromImport: true })
  })
})

describe('readFromImportState', () => {
  it('is true for the state the import screen leaves', () => {
    expect(readFromImportState(fromImportState)).toBe(true)
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'fromImport'],
    ['true', true],
    ['an empty object', {}],
    ['a false flag', { fromImport: false }],
    ['a text flag', { fromImport: 'true' }],
    ['another key', { created: true }],
  ])('is false for %s', (_name, state) => {
    expect(readFromImportState(state)).toBe(false)
  })
})
