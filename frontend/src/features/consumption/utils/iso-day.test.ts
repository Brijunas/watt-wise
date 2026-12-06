import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { addMonthsMs, dayToUtcMs, nextIsoDay, parseIsoDay, utcMsToIsoDay } from './iso-day'

// A day text the tests know is real: the helper fails the test if the parser disagrees.
const real = (day: string) => {
  const parsed = parseIsoDay(day)
  if (parsed === undefined) {
    throw new Error(`${day} should parse`)
  }
  return parsed
}

describe('parseIsoDay', () => {
  it.each([
    ['2025-10-26', { year: 2025, month: 10, day: 26 }],
    ['2024-02-29', { year: 2024, month: 2, day: 29 }],
    ['0001-01-01', { year: 1, month: 1, day: 1 }],
    ['9000-12-31', { year: 9000, month: 12, day: 31 }],
  ])('reads %s', (text, expected) => {
    expect(parseIsoDay(text)).toEqual(expected)
  })

  it.each([
    'nope',
    '',
    '2025-02-29',
    '2025-02-30',
    '2025-13-01',
    '2025-00-10',
    '2025-04-31',
    '2025-1-5',
    '25-10-26',
    '2025-10-26T00:00',
    ' 2025-10-26',
    '2100-02-29',
  ])('refuses "%s"', (text) => {
    expect(parseIsoDay(text)).toBeUndefined()
  })

  it('accepts a leap day of a century that is a leap year', () => {
    expect(parseIsoDay('2000-02-29')).toEqual({ year: 2000, month: 2, day: 29 })
  })
})

describe('nextIsoDay', () => {
  it.each([
    ['2025-10-26', '2025-10-27'],
    ['2025-10-31', '2025-11-01'],
    ['2025-12-31', '2026-01-01'],
    ['2024-02-28', '2024-02-29'],
    ['2024-02-29', '2024-03-01'],
    ['2025-02-28', '2025-03-01'],
    ['0001-01-01', '0001-01-02'],
    ['0099-12-31', '0100-01-01'],
  ])('is %s followed by %s', (day, expected) => {
    expect(nextIsoDay(real(day))).toBe(expected)
  })
})

describe('utcMsToIsoDay', () => {
  it.each([
    [0, '1970-01-01'],
    [86_399_999, '1970-01-01'],
    [86_400_000, '1970-01-02'],
    [Date.UTC(2025, 9, 26), '2025-10-26'],
  ])('writes %i as %s', (ms, expected) => {
    expect(utcMsToIsoDay(ms)).toBe(expected)
  })
})

describe('dayToUtcMs', () => {
  it('is midnight UTC of the day', () => {
    expect(dayToUtcMs({ year: 2025, month: 10, day: 26 })).toBe(Date.parse('2025-10-26T00:00:00Z'))
  })

  it('keeps a year below 100 as it is', () => {
    expect(utcMsToIsoDay(dayToUtcMs({ year: 50, month: 3, day: 4 }))).toBe('0050-03-04')
  })
})

describe('addMonthsMs', () => {
  it.each([
    ['2022-09-27', 37, '2025-10-27'],
    ['2025-01-31', 1, '2025-02-28'],
    ['2024-01-31', 1, '2024-02-29'],
    ['2025-10-26', 12, '2026-10-26'],
    ['2025-12-15', 1, '2026-01-15'],
    ['2025-03-31', 1, '2025-04-30'],
    ['2025-03-31', 0, '2025-03-31'],
  ])('puts %s plus %i months on %s', (day, count, expected) => {
    expect(utcMsToIsoDay(addMonthsMs(real(day), count))).toBe(expected)
  })
})

describe('the day arithmetic for all days', () => {
  const days = fc
    .date({
      min: new Date('0200-01-01T00:00:00Z'),
      max: new Date('8999-12-30T00:00:00Z'),
      noInvalidDate: true,
    })
    .map((date) => utcMsToIsoDay(date.getTime()))

  it('writes back what it parses', () => {
    fc.assert(
      fc.property(days, (day) => {
        expect(utcMsToIsoDay(dayToUtcMs(real(day)))).toBe(day)
      }),
    )
  })

  it('moves exactly one day forward, and the day is a real one', () => {
    fc.assert(
      fc.property(days, (day) => {
        const parsed = real(day)
        expect(dayToUtcMs(real(nextIsoDay(parsed))) - dayToUtcMs(parsed)).toBe(86_400_000)
      }),
    )
  })
})
