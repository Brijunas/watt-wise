import { describe, expect, it } from 'vitest'
import type { EsoSummary } from '../parser/types'
import hasRemovedData from './has-removed-data'

type Removed = EsoSummary['removed']

const removed = (columns: string[], plus: number, minus: number): Removed => ({
  columns,
  reactiveRows: { 'Q+': plus, 'Q-': minus },
  fileName: true,
})

describe('hasRemovedData', () => {
  it.each([
    ['nothing but the file name', removed([], 0, 0), false],
    ['a column', removed(['Objekto adresas'], 0, 0), true],
    ['Q+ rows', removed([], 1, 0), true],
    ['Q- rows', removed([], 0, 1), true],
    ['many Q+ rows only', removed([], 1000, 0), true],
    ['everything', removed(['A', 'B'], 3, 2), true],
  ])('answers for %s', (_name, summary, expected) => {
    expect(hasRemovedData(summary)).toBe(expected)
  })
})
