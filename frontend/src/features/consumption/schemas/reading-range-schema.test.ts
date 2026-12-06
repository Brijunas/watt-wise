import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { readingRangeSchema } from './reading-range-schema'

const issuesOf = (from: string, to: string) => {
  const result = readingRangeSchema.safeParse({ from, to })
  return result.success ? [] : result.error.issues.map((issue) => [issue.path, issue.message])
}

describe('readingRangeSchema', () => {
  it.each([
    ['one day', '2025-10-26', '2025-10-26'],
    ['two days', '2025-10-25', '2025-10-26'],
    ['the first year the API takes', '0001-01-01', '0001-12-31'],
    ['the last year the API takes', '9000-01-01', '9000-12-31'],
    ['a leap day', '2024-02-29', '2024-02-29'],
    ['37 months, to the day', '2022-09-27', '2025-10-26'],
  ])('accepts %s', (_name, from, to) => {
    expect(issuesOf(from, to)).toEqual([])
  })

  it('gives back the two days', () => {
    expect(readingRangeSchema.safeParse({ from: '2025-10-25', to: '2025-10-26' }).data).toEqual({
      from: '2025-10-25',
      to: '2025-10-26',
    })
  })

  it.each([
    [
      'both empty',
      '',
      '',
      [
        [['from'], 'required'],
        [['to'], 'required'],
      ],
    ],
    ['an empty From', '', '2025-10-26', [[['from'], 'required']]],
    ['an empty To', '2025-10-26', '', [[['to'], 'required']]],
    ['text', 'nope', '2025-10-26', [[['from'], 'invalid']]],
    ['a day that does not exist', '2025-10-26', '2025-02-30', [[['to'], 'invalid']]],
    [
      'year 0 on From only, with no range error',
      '0000-06-01',
      '2025-10-26',
      [[['from'], 'invalid']],
    ],
    [
      'year 0 on both days',
      '0000-06-01',
      '0000-06-02',
      [
        [['from'], 'invalid'],
        [['to'], 'invalid'],
      ],
    ],
    ['a year after 9000', '9000-12-31', '9001-01-01', [[['to'], 'invalid']]],
  ])('refuses %s', (_name, from, to, expected) => {
    expect(issuesOf(from, to)).toEqual(expected)
  })

  it('refuses an end before the start, on To', () => {
    expect(issuesOf('2025-10-27', '2025-10-26')).toEqual([[['to'], 'rangeOrder']])
  })

  it('says the order first when a range is both reversed and long', () => {
    expect(issuesOf('2030-01-01', '2020-01-01')).toEqual([[['to'], 'rangeOrder']])
  })

  it.each([
    ['a day over 37 months', '2022-09-26', '2025-10-26'],
    ['a century', '1925-01-01', '2025-01-01'],
    ['the whole span of the API', '0001-01-01', '9000-12-31'],
    ['the end of a short month', '2023-01-31', '2026-02-28'],
  ])('refuses %s, on To', (_name, from, to) => {
    expect(issuesOf(from, to)).toEqual([[['to'], 'rangeTooLong']])
  })

  it('takes the end of the short month one day earlier', () => {
    expect(issuesOf('2023-01-31', '2026-02-27')).toEqual([])
  })
})

describe('readingRangeSchema for all ranges', () => {
  const day = fc
    .date({
      min: new Date('1990-01-01T00:00:00Z'),
      max: new Date('2060-12-31T00:00:00Z'),
      noInvalidDate: true,
    })
    .map((date) => date.toISOString().slice(0, 10))
  const after = (from: string, days: number) =>
    new Date(Date.parse(`${from}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

  it('accepts every range of up to three years', () => {
    fc.assert(
      fc.property(day, fc.integer({ min: 0, max: 1094 }), (from, span) => {
        expect(issuesOf(from, after(from, span))).toEqual([])
      }),
    )
  })

  it('refuses every range of more than 37 months, with rangeTooLong', () => {
    fc.assert(
      fc.property(day, fc.integer({ min: 1128, max: 20_000 }), (from, span) => {
        expect(issuesOf(from, after(from, span))).toEqual([[['to'], 'rangeTooLong']])
      }),
    )
  })

  it('refuses every range that ends before it starts, with rangeOrder', () => {
    fc.assert(
      fc.property(day, fc.integer({ min: 1, max: 20_000 }), (from, before) => {
        expect(issuesOf(from, after(from, -before))).toEqual([[['to'], 'rangeOrder']])
      }),
    )
  })
})
