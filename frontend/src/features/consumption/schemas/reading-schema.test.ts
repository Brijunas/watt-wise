import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { addReadingSchema, editReadingSchema, parseKwh, toKwh } from './reading-schema'

describe('parseKwh', () => {
  it.each([
    ['0', 0],
    ['0.0', 0],
    ['7', 7],
    ['12.5', 12.5],
    ['12,5', 12.5],
    ['0.001', 0.001],
    ['0,001', 0.001],
    ['1.5000', 1.5],
    ['1,5000', 1.5],
    ['3.100', 3.1],
    ['1.50000', 1.5],
    ['1,50000', 1.5],
    ['999999999', 999999999],
    ['999999999.999', 999999999.999],
    ['123456789.5', 123456789.5],
  ])('reads %s as %d', (text, expected) => {
    expect(parseKwh(text)).toEqual({ value: expected })
  })

  it('asks for a value when the text is empty', () => {
    expect(parseKwh('')).toEqual({ message: 'required' })
  })

  it.each([
    'abc',
    '-1',
    '+1',
    '1e3',
    '.5',
    '1.',
    '1,5,5',
    '1.5.5',
    ' 1',
    '1 ',
    '1 000',
    '1234567890',
    '1234567890.5',
    '9999999999',
  ])('refuses "%s" as not a number', (text) => {
    expect(parseKwh(text)).toEqual({ message: 'number' })
  })

  it.each(['1.0001', '1,0001', '0.1234', '12.3456', '0.0005', '1.5001'])(
    'refuses "%s" for its fourth decimal',
    (text) => {
      expect(parseKwh(text)).toEqual({ message: 'maxDecimals|{"count":3}' })
    },
  )
})

describe('toKwh', () => {
  it.each([
    ['12,5', 12.5],
    ['12.5', 12.5],
    ['0', 0],
    ['999999999.999', 999999999.999],
  ])('turns %s into %d', (text, expected) => {
    expect(toKwh(text)).toBe(expected)
  })
})

describe('editReadingSchema', () => {
  it('trims the text before it reads it', () => {
    expect(editReadingSchema.safeParse({ kwh: ' 12,5 ' }).data).toEqual({ kwh: '12,5' })
  })

  it.each([
    ['', 'required'],
    ['   ', 'required'],
    ['abc', 'number'],
    ['1.2345', 'maxDecimals|{"count":3}'],
  ])('refuses "%s" with %s on kwh', (kwh, message) => {
    const result = editReadingSchema.safeParse({ kwh })

    expect(
      result.success ? [] : result.error.issues.map((issue) => [issue.path, issue.message]),
    ).toEqual([[['kwh'], message]])
  })
})

describe('addReadingSchema', () => {
  const valid = {
    date: '2025-10-26',
    resolutionMinutes: '60',
    startUtc: '2025-10-26T01:00:00Z',
    kwh: '12,5',
    conflictPolicy: 'overwrite',
  }
  const issuesOf = (value: unknown) => {
    const result = addReadingSchema.safeParse(value)
    return result.success ? [] : result.error.issues.map((issue) => [issue.path, issue.message])
  }

  it('accepts a full form', () => {
    expect(addReadingSchema.safeParse(valid).success).toBe(true)
  })

  it.each(['15', '60'])('accepts the resolution %s', (resolutionMinutes) => {
    expect(addReadingSchema.safeParse({ ...valid, resolutionMinutes }).success).toBe(true)
  })

  it.each(['fillMissing', 'overwrite'])('accepts the policy %s', (conflictPolicy) => {
    expect(addReadingSchema.safeParse({ ...valid, conflictPolicy }).success).toBe(true)
  })

  it('asks for a date', () => {
    expect(issuesOf({ ...valid, date: '' })).toEqual([[['date'], 'required']])
  })

  it('asks for a time when the day has no slot', () => {
    expect(issuesOf({ ...valid, startUtc: '' })).toEqual([[['startUtc'], 'required']])
  })

  it('checks the energy like the edit form does', () => {
    expect(issuesOf({ ...valid, kwh: '1.2345' })).toEqual([[['kwh'], 'maxDecimals|{"count":3}']])
  })

  it.each(['30', '', '1'])('refuses the resolution "%s"', (resolutionMinutes) => {
    expect(addReadingSchema.safeParse({ ...valid, resolutionMinutes }).success).toBe(false)
  })

  it.each(['', 'keep', 'fill'])('refuses the policy "%s"', (conflictPolicy) => {
    expect(addReadingSchema.safeParse({ ...valid, conflictPolicy }).success).toBe(false)
  })
})

describe('the energy text for all values the server takes', () => {
  const thousandths = fc.integer({ min: 0, max: 999_999_999_999 })
  const text = (count: number, separator: string) =>
    `${String(Math.floor(count / 1000))}${separator}${String(count % 1000).padStart(3, '0')}`

  it('reads every value of up to nine whole digits and three decimals, with . or ,', () => {
    fc.assert(
      fc.property(thousandths, fc.constantFrom('.', ','), (count, separator) => {
        expect(parseKwh(text(count, separator))).toEqual({ value: count / 1000 })
      }),
    )
  })

  it('refuses every value with a nonzero fourth decimal', () => {
    fc.assert(
      fc.property(
        thousandths,
        fc.integer({ min: 1, max: 9 }),
        fc.constantFrom('.', ','),
        (count, extra, separator) => {
          expect(parseKwh(`${text(count, separator)}${String(extra)}`)).toEqual({
            message: 'maxDecimals|{"count":3}',
          })
        },
      ),
    )
  })

  it('refuses every value above nine whole digits', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1_000_000_000, max: 9_007_199_254_740_991 }), (whole) => {
        expect(parseKwh(String(whole))).toEqual({ message: 'number' })
      }),
    )
  })
})
