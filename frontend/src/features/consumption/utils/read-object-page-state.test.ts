import { describe, expect, it } from 'vitest'
import readObjectPageState from './read-object-page-state'

const nothing = {
  created: false,
  fromImport: false,
  imported: undefined,
  importedPowerChange: undefined,
  importedKeptStored: false,
}

describe('readObjectPageState', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'x'],
    ['an empty object', {}],
  ])('reads nothing from %s', (_name, state) => {
    expect(readObjectPageState(state)).toEqual(nothing)
  })

  it('reads the create flag', () => {
    expect(readObjectPageState({ created: true })).toEqual({ ...nothing, created: true })
  })

  it('reads the flag of a way back from the import screen', () => {
    expect(readObjectPageState({ fromImport: true })).toEqual({ ...nothing, fromImport: true })
  })

  it('reads everything an import commit leaves in one go', () => {
    expect(
      readObjectPageState({
        imported: 0,
        importedPowerChange: { fromKw: null, toKw: 11 },
        importedKeptStored: true,
      }),
    ).toEqual({
      ...nothing,
      imported: 0,
      importedPowerChange: { fromKw: null, toKw: 11 },
      importedKeptStored: true,
    })
  })

  it('reads each part on its own, so a bad part does not hide the others', () => {
    expect(readObjectPageState({ imported: 4, importedPowerChange: 'x' })).toEqual({
      ...nothing,
      imported: 4,
    })
  })
})
