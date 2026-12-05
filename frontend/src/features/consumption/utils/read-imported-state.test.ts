import { describe, expect, it } from 'vitest'
import readImportedState, {
  readImportedKeptStored,
  readImportedPowerChange,
  toImportedState,
} from './read-imported-state'

describe('toImportedState', () => {
  it('holds the readings written, the permitted power change and the kept flag', () => {
    expect(toImportedState(7, { fromKw: 7.5, toKw: 11 }, false)).toEqual({
      imported: 7,
      importedPowerChange: { fromKw: 7.5, toKw: 11 },
      importedKeptStored: false,
    })
  })

  it('holds a missing change as null and a kept flag as true', () => {
    expect(toImportedState(0, null, true)).toEqual({
      imported: 0,
      importedPowerChange: null,
      importedKeptStored: true,
    })
  })
})

describe('readImportedKeptStored', () => {
  it('is true for the flag toImportedState wrote', () => {
    expect(readImportedKeptStored(toImportedState(0, null, true))).toBe(true)
  })

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['an empty object', {}],
    ['a false flag', { importedKeptStored: false }],
    ['a text flag', { importedKeptStored: 'true' }],
    ['a number flag', { importedKeptStored: 1 }],
  ])('is false for %s', (_name, state) => {
    expect(readImportedKeptStored(state)).toBe(false)
  })
})

describe('readImportedState', () => {
  it.each([0, 1, 2, 11, 12345])('reads %i readings', (count) => {
    expect(readImportedState({ imported: count })).toBe(count)
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'imported'],
    ['a number', 3],
    ['an empty object', {}],
    ['another key', { deleted: 'x' }],
    ['a negative count', { imported: -1 }],
    ['a fraction', { imported: 1.5 }],
    ['a text count', { imported: '3' }],
    ['a null count', { imported: null }],
    ['not a number', { imported: Number.NaN }],
    ['infinity', { imported: Number.POSITIVE_INFINITY }],
  ])('reads no notice from %s', (_name, state) => {
    expect(readImportedState(state)).toBeUndefined()
  })

  it('reads what toImportedState wrote', () => {
    expect(readImportedState(toImportedState(5, null, false))).toBe(5)
  })
})

describe('readImportedPowerChange', () => {
  it.each([[{ fromKw: 7.5, toKw: 11 }], [{ fromKw: null, toKw: 11 }], [{ fromKw: 0, toKw: 0.5 }]])(
    'reads %o',
    (change) => {
      expect(readImportedPowerChange({ importedPowerChange: change })).toEqual(change)
    },
  )

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['no change', {}],
    ['a null change', { importedPowerChange: null }],
    ['a text change', { importedPowerChange: 'x' }],
    ['a text target', { importedPowerChange: { fromKw: 7.5, toKw: '11' } }],
    ['a missing target', { importedPowerChange: { fromKw: 7.5 } }],
    ['a text source', { importedPowerChange: { fromKw: '7.5', toKw: 11 } }],
    ['a missing source', { importedPowerChange: { toKw: 11 } }],
  ])('reads none from %s', (_name, state) => {
    expect(readImportedPowerChange(state)).toBeUndefined()
  })
})
