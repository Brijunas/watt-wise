// @vitest-environment node
import { describe, expect, it } from 'vitest'
import vilniusOffsetMinutes from './vilnius-offset.ts'

describe('vilniusOffsetMinutes', () => {
  it.each([
    ['a January instant', Date.UTC(2025, 0, 15, 0, 0), 120],
    ['a July instant', Date.UTC(2025, 6, 15, 0, 0), 180],
    ['the last second of winter time, 2025-03-30T00:59:59Z', Date.UTC(2025, 2, 30, 0, 59, 59), 120],
    ['the first second of summer time, 2025-03-30T01:00:00Z', Date.UTC(2025, 2, 30, 1, 0, 0), 180],
    ['the last second of summer time, 2025-10-26T00:59:59Z', Date.UTC(2025, 9, 26, 0, 59, 59), 180],
    ['the first second of winter time, 2025-10-26T01:00:00Z', Date.UTC(2025, 9, 26, 1, 0, 0), 120],
    [
      'the last instant of the same hour, 2025-03-30T01:59:59Z',
      Date.UTC(2025, 2, 30, 1, 59, 59),
      180,
    ],
    ['the 2024 spring change, 2024-03-31T01:00:00Z', Date.UTC(2024, 2, 31, 1, 0, 0), 180],
    ['the 2024 autumn change, 2024-10-27T01:00:00Z', Date.UTC(2024, 9, 27, 1, 0, 0), 120],
    ['a far-future July instant', Date.UTC(2100, 6, 1, 0, 0), 180],
  ])('gives the offset at %s', (_name, utcMs, minutes) => {
    expect(vilniusOffsetMinutes(utcMs)).toBe(minutes)
  })

  it('gives the same answer when asked twice for one hour', () => {
    const first = vilniusOffsetMinutes(Date.UTC(2025, 6, 20, 5, 10))
    const second = vilniusOffsetMinutes(Date.UTC(2025, 6, 20, 5, 50))
    expect([first, second]).toEqual([180, 180])
  })

  it('does not share an answer between two hours of one UTC day', () => {
    const before = vilniusOffsetMinutes(Date.UTC(2025, 9, 26, 0, 30))
    const after = vilniusOffsetMinutes(Date.UTC(2025, 9, 26, 1, 30))
    const beforeAgain = vilniusOffsetMinutes(Date.UTC(2025, 9, 26, 0, 45))
    expect([before, after, beforeAgain]).toEqual([180, 120, 180])
  })
})
