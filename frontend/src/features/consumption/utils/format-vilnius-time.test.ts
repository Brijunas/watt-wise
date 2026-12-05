import fc from 'fast-check'
import { afterEach, describe, expect, it } from 'vitest'
import { formatVilniusDay, formatVilniusSampleTime } from './format-vilnius-time'

const originalZone = process.env.TZ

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
      ['winter time', '2024-12-31T22:00:00Z', /^Jan 1, 2025, 12:00\sAM GMT\+2$/],
      ['summer time', '2025-07-01T09:30:00Z', /^Jul 1, 2025, 12:30\sPM GMT\+3$/],
      [
        'the hour before the March change',
        '2025-03-30T00:30:00Z',
        /^Mar 30, 2025, 2:30\sAM GMT\+2$/,
      ],
      [
        'the first hour after the March change',
        '2025-03-30T01:00:00Z',
        /^Mar 30, 2025, 4:00\sAM GMT\+3$/,
      ],
      [
        'the first pass of the repeated October hour',
        '2025-10-26T00:30:00Z',
        /^Oct 26, 2025, 3:30\sAM GMT\+3$/,
      ],
      [
        'the second pass of the repeated October hour',
        '2025-10-26T01:30:00Z',
        /^Oct 26, 2025, 3:30\sAM GMT\+2$/,
      ],
    ])('reads %s in English', (_name, instant, expected) => {
      inZone()
      expect(formatVilniusSampleTime(instant, 'en')).toMatch(expected)
    })

    it.each([
      ['winter time', '2024-12-31T22:00:00Z', /^2025-01-01 00:00\W+GMT\+2$/],
      ['summer time', '2025-07-01T09:30:00Z', /^2025-07-01 12:30\W+GMT\+3$/],
      [
        'the first pass of the repeated October hour',
        '2025-10-26T00:30:00Z',
        /^2025-10-26 03:30\W+GMT\+3$/,
      ],
      [
        'the second pass of the repeated October hour',
        '2025-10-26T01:30:00Z',
        /^2025-10-26 03:30\W+GMT\+2$/,
      ],
    ])('reads %s in Lithuanian', (_name, instant, expected) => {
      inZone()
      expect(formatVilniusSampleTime(instant, 'lt')).toMatch(expected)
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
