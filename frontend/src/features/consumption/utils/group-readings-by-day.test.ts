import { describe, expect, it } from 'vitest'
import type { ReadingResponse } from '@wattwise/api-client'
import groupReadingsByDay from './group-readings-by-day'

const reading = (startUtc: string): ReadingResponse => ({
  startUtc,
  resolutionMinutes: 60,
  kwh: 1,
  source: 'imported',
  quality: 'measured',
})

const summary = (groups: ReturnType<typeof groupReadingsByDay>) =>
  groups.map((group) => [group.day, group.readings.map((item) => item.startUtc), group.continued])

describe('groupReadingsByDay', () => {
  it('has no group for no readings', () => {
    expect(groupReadingsByDay([], undefined)).toEqual([])
  })

  it('splits readings at Vilnius midnight, not at UTC midnight', () => {
    const groups = groupReadingsByDay(
      [
        reading('2025-10-25T20:00:00+00:00'),
        reading('2025-10-25T21:00:00+00:00'),
        reading('2025-10-25T23:00:00+00:00'),
      ],
      undefined,
    )

    expect(summary(groups)).toEqual([
      ['2025-10-25', ['2025-10-25T20:00:00+00:00'], false],
      ['2025-10-26', ['2025-10-25T21:00:00+00:00', '2025-10-25T23:00:00+00:00'], false],
    ])
  })

  it('keeps the 25 hours of the autumn change day in one group', () => {
    const readings = Array.from({ length: 25 }, (_unused, index) =>
      reading(new Date(Date.parse('2025-10-25T21:00:00Z') + index * 3_600_000).toISOString()),
    )

    expect(groupReadingsByDay(readings, undefined).map((group) => group.readings.length)).toEqual([
      25,
    ])
  })

  it('marks the first group continued when it is the day the page before ended on', () => {
    const groups = groupReadingsByDay(
      [reading('2025-10-26T00:00:00Z'), reading('2025-10-26T22:00:00Z')],
      '2025-10-26',
    )

    expect(summary(groups)).toEqual([
      ['2025-10-26', ['2025-10-26T00:00:00Z'], true],
      ['2025-10-27', ['2025-10-26T22:00:00Z'], false],
    ])
  })

  it('does not mark the first group continued when the page before ended on another day', () => {
    const groups = groupReadingsByDay([reading('2025-10-26T00:00:00Z')], '2025-10-25')

    expect(summary(groups)).toEqual([['2025-10-26', ['2025-10-26T00:00:00Z'], false]])
  })

  it('never marks a later group continued, even on the day the page before ended on', () => {
    const groups = groupReadingsByDay(
      [reading('2025-10-26T00:00:00Z'), reading('2025-10-26T22:00:00Z')],
      '2025-10-27',
    )

    expect(groups.map((group) => group.continued)).toEqual([false, false])
  })
})
