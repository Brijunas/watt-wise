import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import vilniusDaySlots, {
  isClockChangeDay,
  vilniusDayBounds,
  vilniusRangeContains,
} from './vilnius-day-slots'

const ms = (iso: string) => Date.parse(iso)

describe('vilniusDayBounds', () => {
  it.each([
    ['a winter day', '2025-01-15', '2025-01-14T22:00:00Z', '2025-01-15T22:00:00Z'],
    ['a summer day', '2025-07-01', '2025-06-30T21:00:00Z', '2025-07-01T21:00:00Z'],
    ['a day of 25 hours', '2025-10-26', '2025-10-25T21:00:00Z', '2025-10-26T22:00:00Z'],
    ['the day after it', '2025-10-27', '2025-10-26T22:00:00Z', '2025-10-27T22:00:00Z'],
    ['a day of 23 hours', '2025-03-30', '2025-03-29T22:00:00Z', '2025-03-30T21:00:00Z'],
    ['the day before it', '2025-03-29', '2025-03-28T22:00:00Z', '2025-03-29T22:00:00Z'],
    ['the day after it', '2025-03-31', '2025-03-30T21:00:00Z', '2025-03-31T21:00:00Z'],
  ])('bounds %s', (_name, day, start, end) => {
    expect(vilniusDayBounds(day)).toEqual({ startMs: ms(start), endMs: ms(end) })
  })

  it('has no bounds for the last day of year 9999, whose next day has a five-digit year', () => {
    expect(vilniusDayBounds('9999-12-31')).toBeUndefined()
  })

  it.each(['nope', '', '2025-02-30'])('has no bounds for "%s"', (text) => {
    expect(vilniusDayBounds(text)).toBeUndefined()
  })
})

describe('isClockChangeDay', () => {
  it.each(['2025-10-26', '2025-03-30', '2024-10-27', '2024-03-31', '2026-10-25', '2026-03-29'])(
    'is true for %s',
    (day) => {
      expect(isClockChangeDay(day)).toBe(true)
    },
  )

  it.each([
    '2025-10-25',
    '2025-10-27',
    '2025-03-29',
    '2025-03-31',
    '2025-07-01',
    '2025-01-15',
    'nope',
  ])('is false for %s', (day) => {
    expect(isClockChangeDay(day)).toBe(false)
  })
})

describe('vilniusRangeContains', () => {
  const day = { from: '2025-10-26', to: '2025-10-26' }

  it.each([
    ['the first instant of the first day', '2025-10-25T21:00:00Z', true],
    ['the last hour of the last day', '2025-10-26T21:00:00Z', true],
    ['the repeated hour', '2025-10-26T01:00:00Z', true],
    ['the first instant of the day after', '2025-10-26T22:00:00Z', false],
    ['the last instant of the day before', '2025-10-25T20:59:59Z', false],
  ])('says %s is in %s', (_name, instant, expected) => {
    expect(vilniusRangeContains(day, instant)).toBe(expected)
  })

  it('includes both ends of a longer range', () => {
    const range = { from: '2025-10-25', to: '2025-10-27' }

    expect([
      vilniusRangeContains(range, '2025-10-24T21:00:00Z'),
      vilniusRangeContains(range, '2025-10-27T21:59:00Z'),
      vilniusRangeContains(range, '2025-10-27T22:00:00Z'),
      vilniusRangeContains(range, '2025-10-24T20:59:00Z'),
    ]).toEqual([true, true, false, false])
  })

  it.each([[{ from: 'nope', to: '2025-10-26' }], [{ from: '2025-10-26', to: 'nope' }]])(
    'contains nothing in the range %j',
    (range) => {
      expect(vilniusRangeContains(range, '2025-10-26T01:00:00Z')).toBe(false)
    },
  )
})

describe('vilniusDaySlots', () => {
  it('lists the 25 hours of the autumn change day, from midnight at UTC+3 to 23:00 at UTC+2', () => {
    const slots = vilniusDaySlots('2025-10-26', 60)

    expect([slots.length, slots[0], slots[3], slots[4], slots[24]]).toEqual([
      25,
      '2025-10-25T21:00:00Z',
      '2025-10-26T00:00:00Z',
      '2025-10-26T01:00:00Z',
      '2025-10-26T21:00:00Z',
    ])
  })

  it('lists 100 quarters on the autumn change day', () => {
    const slots = vilniusDaySlots('2025-10-26', 15)

    expect([slots.length, slots[99]]).toEqual([100, '2025-10-26T21:45:00Z'])
  })

  it('lists the 23 hours of the spring change day, skipping the hour that never happens', () => {
    const slots = vilniusDaySlots('2025-03-30', 60)

    expect([slots.length, slots[2], slots[3], slots[22]]).toEqual([
      23,
      '2025-03-30T00:00:00Z',
      '2025-03-30T01:00:00Z',
      '2025-03-30T20:00:00Z',
    ])
  })

  it('lists 92 quarters on the spring change day', () => {
    expect(vilniusDaySlots('2025-03-30', 15)).toHaveLength(92)
  })

  it.each([
    [60, 24],
    [15, 96],
  ])('lists %i-minute slots of an ordinary day: %i', (resolution, count) => {
    expect(vilniusDaySlots('2025-10-20', resolution)).toHaveLength(count)
  })

  it('writes a slot as ISO text with Z and no milliseconds', () => {
    expect(vilniusDaySlots('2025-10-20', 60)[0]).toBe('2025-10-19T21:00:00Z')
  })

  it.each(['nope', '', '2025-02-30'])('has no slots for "%s"', (text) => {
    expect(vilniusDaySlots(text, 60)).toEqual([])
  })
})

describe('the slots of any Vilnius day', () => {
  const vilniusDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Vilnius',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const dayOf = (instantMs: number) => vilniusDay.format(new Date(instantMs))
  const days = fc
    .date({
      min: new Date('1990-01-01T00:00:00Z'),
      max: new Date('2050-12-31T00:00:00Z'),
      noInvalidDate: true,
    })
    .map((date) => date.toISOString().slice(0, 10))
  const resolutions = fc.constantFrom(15, 60)

  it('hold 23, 24 or 25 hours of them', () => {
    fc.assert(
      fc.property(days, resolutions, (day, resolution) => {
        const hours = (vilniusDaySlots(day, resolution).length * resolution) / 60
        expect([23, 24, 25]).toContain(hours)
      }),
    )
  })

  it('rise by exactly one step each', () => {
    fc.assert(
      fc.property(days, resolutions, (day, resolution) => {
        const times = vilniusDaySlots(day, resolution).map(ms)
        const steps = times.slice(1).map((time, index) => time - (times[index] ?? 0))
        expect(steps.every((step) => step === resolution * 60_000)).toBe(true)
      }),
    )
  })

  it('start on the slot grid of their resolution', () => {
    fc.assert(
      fc.property(days, resolutions, (day, resolution) => {
        const times = vilniusDaySlots(day, resolution).map(ms)
        expect(times.every((time) => time % (resolution * 60_000) === 0)).toBe(true)
      }),
    )
  })

  it('all fall on that day, and the next step falls on the day after', () => {
    fc.assert(
      fc.property(days, resolutions, (day, resolution) => {
        const times = vilniusDaySlots(day, resolution).map(ms)
        const first = times[0]
        const last = times[times.length - 1]
        expect(first === undefined ? '' : dayOf(first)).toBe(day)
        expect(last === undefined ? '' : dayOf(last)).toBe(day)
        expect(last === undefined ? '' : dayOf(last + resolution * 60_000)).not.toBe(day)
        expect(first === undefined ? '' : dayOf(first - resolution * 60_000)).not.toBe(day)
      }),
    )
  })

  it('agree with isClockChangeDay: a day of 23 or 25 hours is a clock change day', () => {
    fc.assert(
      fc.property(days, (day) => {
        expect(isClockChangeDay(day)).toBe(vilniusDaySlots(day, 60).length !== 24)
      }),
    )
  })
})
