// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { addError, toErrorGroups, type ErrorTally } from './error-groups.ts'

describe('addError and toErrorGroups', () => {
  it('counts every error but keeps only the first 5 line numbers', () => {
    const tally: ErrorTally = new Map()
    for (let line = 10; line < 18; line += 1) addError(tally, 'badQuality', line)
    expect(toErrorGroups(tally)).toEqual([
      { kind: 'badQuality', count: 8, lines: [10, 11, 12, 13, 14] },
    ])
  })

  it('keeps only the first 5 row references', () => {
    const tally: ErrorTally = new Map()
    for (let line = 2; line < 9; line += 1) {
      addError(tally, 'badKwh', line, {
        energyType: 'P+',
        localTime: `2025-01-15T0${String(line)}:00:00+02:00`,
      })
    }
    expect(toErrorGroups(tally)[0]?.rows).toEqual([
      { energyType: 'P+', localTime: '2025-01-15T02:00:00+02:00' },
      { energyType: 'P+', localTime: '2025-01-15T03:00:00+02:00' },
      { energyType: 'P+', localTime: '2025-01-15T04:00:00+02:00' },
      { energyType: 'P+', localTime: '2025-01-15T05:00:00+02:00' },
      { energyType: 'P+', localTime: '2025-01-15T06:00:00+02:00' },
    ])
  })

  it('orders the groups by the first time their kind appeared', () => {
    const tally: ErrorTally = new Map()
    addError(tally, 'badKwh', 2)
    addError(tally, 'badQuality', 3)
    addError(tally, 'badKwh', 4)
    expect(toErrorGroups(tally)).toEqual([
      { kind: 'badKwh', count: 2, lines: [2, 4] },
      { kind: 'badQuality', count: 1, lines: [3] },
    ])
  })

  it('leaves out rows when no row reference was given', () => {
    const tally: ErrorTally = new Map()
    addError(tally, 'badKwh', 2)
    expect(toErrorGroups(tally)[0]).toEqual({ kind: 'badKwh', count: 1, lines: [2] })
  })

  it('gives no groups for an empty tally', () => {
    expect(toErrorGroups(new Map())).toEqual([])
  })
})
