import fc from 'fast-check'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatIsoDay,
  formatVilniusDay,
  formatVilniusDayLong,
  formatVilniusSampleTime,
  formatVilniusTime,
  vilniusDayOf,
  vilniusToday,
} from './format-vilnius-time'

const originalZone = process.env.TZ

/** Only the no-break spaces of Intl's output become plain spaces; every other character stays. */
const spaced = (text: string) => text.replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ')

afterEach(() => {
  if (originalZone === undefined) {
    delete process.env.TZ
  } else {
    process.env.TZ = originalZone
  }
})

// The zones the formatters must not depend on: the run's own, UTC, Vilnius and two far away.
const zones = ['UTC', 'Europe/Vilnius', 'America/New_York', 'Pacific/Auckland']

describe.each(zones)('with the machine in %s', (zone) => {
  const inZone = () => {
    process.env.TZ = zone
  }

  describe('formatVilniusSampleTime', () => {
    it.each([
      ['winter time', '2024-12-31T22:00:00Z', 'Jan 1, 2025, 12:00 AM GMT+2'],
      ['summer time', '2025-07-01T09:30:00Z', 'Jul 1, 2025, 12:30 PM GMT+3'],
      ['the hour before the March change', '2025-03-30T00:30:00Z', 'Mar 30, 2025, 2:30 AM GMT+2'],
      [
        'the first hour after the March change',
        '2025-03-30T01:00:00Z',
        'Mar 30, 2025, 4:00 AM GMT+3',
      ],
      [
        'the first pass of the repeated October hour',
        '2025-10-26T00:30:00Z',
        'Oct 26, 2025, 3:30 AM GMT+3',
      ],
      [
        'the second pass of the repeated October hour',
        '2025-10-26T01:30:00Z',
        'Oct 26, 2025, 3:30 AM GMT+2',
      ],
    ])('reads %s in English', (_name, instant, expected) => {
      inZone()
      expect(spaced(formatVilniusSampleTime(instant, 'en'))).toBe(expected)
    })

    // The zone follows the time after one plain space (ICU's own join is a semicolon): exact, no
    // normalising.
    it.each([
      ['winter time', '2024-12-31T22:00:00Z', '2025-01-01 00:00 GMT+2'],
      ['summer time', '2025-07-01T09:30:00Z', '2025-07-01 12:30 GMT+3'],
      [
        'the first pass of the repeated October hour',
        '2025-10-26T00:30:00Z',
        '2025-10-26 03:30 GMT+3',
      ],
      [
        'the second pass of the repeated October hour',
        '2025-10-26T01:30:00Z',
        '2025-10-26 03:30 GMT+2',
      ],
    ])('reads %s in Lithuanian', (_name, instant, expected) => {
      inZone()
      expect(formatVilniusSampleTime(instant, 'lt')).toBe(expected)
    })
  })

  describe('formatVilniusDay', () => {
    it.each([
      [
        'a time that is still yesterday in UTC',
        '2024-12-31T22:30:00Z',
        'Jan 1, 2025',
        '2025-01-01',
      ],
      ['the last minute of a summer day', '2025-06-30T20:59:00Z', 'Jun 30, 2025', '2025-06-30'],
      ['the first minute of a summer day', '2025-06-30T21:00:00Z', 'Jul 1, 2025', '2025-07-01'],
      ['the first minute of a winter day', '2025-01-14T22:00:00Z', 'Jan 15, 2025', '2025-01-15'],
      ['the last minute of a winter day', '2025-01-14T21:59:00Z', 'Jan 14, 2025', '2025-01-14'],
    ])('reads %s', (_name, instant, english, lithuanian) => {
      inZone()
      expect(formatVilniusDay(instant, 'en')).toBe(english)
      expect(formatVilniusDay(instant, 'lt')).toBe(lithuanian)
    })
  })
})

describe.each(zones)('the day and time helpers with the machine in %s', (zone) => {
  const inZone = () => {
    process.env.TZ = zone
  }

  describe('formatVilniusTime', () => {
    it.each([
      ['the repeated hour, first pass', '2025-10-26T00:00:00Z', 'en', false, '03:00'],
      ['midnight, never 24:00', '2024-12-31T22:00:00Z', 'en', false, '00:00'],
      ['midnight in Lithuanian', '2024-12-31T22:00:00Z', 'lt', false, '00:00'],
      ['the first pass with its zone', '2025-10-26T00:00:00Z', 'en', true, '03:00 GMT+3'],
      ['the second pass with its zone', '2025-10-26T01:00:00Z', 'en', true, '03:00 GMT+2'],
      ['the first pass in Lithuanian', '2025-10-26T00:00:00Z', 'lt', true, '03:00 GMT+3'],
      ['the second pass in Lithuanian', '2025-10-26T01:00:00Z', 'lt', true, '03:00 GMT+2'],
      ['the afternoon in 24 hours', '2025-07-01T13:45:00Z', 'en', false, '16:45'],
    ])('reads %s', (_name, instant, language, withZone, expected) => {
      inZone()
      expect(formatVilniusTime(instant, language, withZone)).toBe(expected)
    })

    it.each([
      ['English', 'en'],
      ['Lithuanian', 'lt'],
    ])('joins the zone name to the time with one plain space in %s', (_name, language) => {
      inZone()
      expect(formatVilniusTime('2025-10-26T00:00:00Z', language, true)).toMatch(/^03:00 GMT\+3$/)
    })
  })

  describe('formatVilniusDayLong', () => {
    it.each([
      [
        'the day of the autumn change',
        '2025-10-26T00:00:00Z',
        'Sun, Oct 26, 2025',
        '2025-10-26, sk',
      ],
      [
        'the first minute of that day',
        '2025-10-25T21:00:00Z',
        'Sun, Oct 26, 2025',
        '2025-10-26, sk',
      ],
      [
        'the last minute of the day before',
        '2025-10-25T20:59:00Z',
        'Sat, Oct 25, 2025',
        '2025-10-25, št',
      ],
    ])('reads %s', (_name, instant, english, lithuanian) => {
      inZone()
      expect(formatVilniusDayLong(instant, 'en')).toBe(english)
      expect(formatVilniusDayLong(instant, 'lt')).toBe(lithuanian)
    })
  })

  describe('formatIsoDay', () => {
    it.each([
      ['2025-10-26', 'Oct 26, 2025', '2025-10-26'],
      ['2025-01-01', 'Jan 1, 2025', '2025-01-01'],
      ['2024-02-29', 'Feb 29, 2024', '2024-02-29'],
    ])('reads %s with no zone shift', (day, english, lithuanian) => {
      inZone()
      expect([formatIsoDay(day, 'en'), formatIsoDay(day, 'lt')]).toEqual([english, lithuanian])
    })

    it.each(['nope', '2025-02-30', ''])('returns "%s" as it is, for it is not a day', (text) => {
      inZone()
      expect(formatIsoDay(text, 'en')).toBe(text)
    })
  })

  describe('vilniusDayOf', () => {
    it.each([
      ['the first minute of a Vilnius day in summer', '2025-10-25T21:00:00Z', '2025-10-26'],
      ['the last minute of the day before', '2025-10-25T20:59:59Z', '2025-10-25'],
      ['the first minute of a Vilnius day in winter', '2025-10-26T22:00:00Z', '2025-10-27'],
      ['the last minute of the autumn change day', '2025-10-26T21:59:59Z', '2025-10-26'],
      ['New Year in Vilnius, still the old year in UTC', '2024-12-31T22:00:00Z', '2025-01-01'],
    ])('gives the day of %s', (_name, instant, expected) => {
      inZone()
      expect(vilniusDayOf(instant)).toBe(expected)
    })

    it('takes milliseconds as well as text', () => {
      inZone()
      expect(vilniusDayOf(Date.parse('2025-10-25T21:00:00Z'))).toBe('2025-10-26')
    })

    it('pads the year to four digits', () => {
      inZone()
      expect(vilniusDayOf(Date.parse('0100-06-15T12:00:00Z'))).toBe('0100-06-15')
    })
  })

  describe('vilniusToday', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it.each([
      ['21:59:59 UTC in winter', '2025-11-03T21:59:59Z', '2025-11-03'],
      ['22:00:00 UTC in winter', '2025-11-03T22:00:00Z', '2025-11-04'],
      ['20:59:59 UTC in summer', '2025-07-01T20:59:59Z', '2025-07-01'],
      ['21:00:00 UTC in summer', '2025-07-01T21:00:00Z', '2025-07-02'],
    ])('is the Vilnius day at %s', (_name, now, expected) => {
      inZone()
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(now))
      expect(vilniusToday()).toBe(expected)
    })
  })
})

describe('the formatters never read the machine zone', () => {
  it('give the same text for any instant under UTC and under Auckland', () => {
    fc.assert(
      fc.property(
        fc.date({
          min: new Date('2020-01-01T00:00:00Z'),
          max: new Date('2030-12-31T23:59:59Z'),
          noInvalidDate: true,
        }),
        fc.constantFrom('en', 'lt'),
        (date, language) => {
          const instant = date.toISOString()
          process.env.TZ = 'UTC'
          const inUtc = [
            formatVilniusSampleTime(instant, language),
            formatVilniusDay(instant, language),
          ]
          process.env.TZ = 'Pacific/Auckland'
          const inAuckland = [
            formatVilniusSampleTime(instant, language),
            formatVilniusDay(instant, language),
          ]
          expect(inAuckland).toEqual(inUtc)
        },
      ),
    )
  })
})
