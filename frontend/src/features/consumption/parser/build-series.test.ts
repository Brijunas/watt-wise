// @vitest-environment node
import { describe, expect, it } from 'vitest'
import buildSeries from './build-series.ts'
import type { EsoRow } from './types.ts'

interface Options {
  energyType?: 'P+' | 'P-'
  thousandths?: number
  estimated?: boolean
  line?: number
  power?: number | null
}

const row = (startUtc: string, options: Options = {}): EsoRow => ({
  line: options.line ?? 2,
  energyType: options.energyType ?? 'P+',
  startMs: Date.parse(startUtc),
  thousandths: options.thousandths ?? 1000,
  estimated: options.estimated ?? false,
  powerThousandths: options.power ?? null,
})

const built = (rows: EsoRow[], answers = {}) => {
  const result = buildSeries(rows, answers)
  if (result.status !== 'built') throw new Error(`expected built, got ${result.status}`)
  return result
}

describe('buildSeries', () => {
  it('fails no rows as no readings on line 1', () => {
    expect(buildSeries([], {})).toEqual({
      status: 'failed',
      errors: [{ kind: 'noReadings', count: 1, lines: [1] }],
    })
  })

  describe('resolution and values', () => {
    it('makes one hourly row a 60-minute series of one value', () => {
      expect(built([row('2025-01-15T00:00:00Z', { thousandths: 269 })]).series).toEqual([
        {
          energyType: 'P+',
          resolutionMinutes: 60,
          startUtc: '2025-01-15T00:00:00Z',
          values: [0.269],
          estimated: [],
        },
      ])
    })

    it('makes a series with any start off the hour a 15-minute series', () => {
      const result = built([row('2025-01-15T00:00:00Z'), row('2025-01-15T00:15:00Z')])
      expect(result.series[0]?.resolutionMinutes).toBe(15)
    })

    it('fills each gap with null and never starts or ends with one', () => {
      const result = built([
        row('2025-01-15T02:00:00Z', { thousandths: 100 }),
        row('2025-01-15T03:00:00Z', { thousandths: 200 }),
        row('2025-01-15T06:00:00Z', { thousandths: 300 }),
      ])
      expect(result.series[0]).toMatchObject({
        startUtc: '2025-01-15T02:00:00Z',
        values: [0.1, 0.2, null, null, 0.3],
      })
    })

    it('sorts rows by start', () => {
      const result = built([
        row('2025-01-15T02:00:00Z', { thousandths: 300 }),
        row('2025-01-15T00:00:00Z', { thousandths: 100 }),
        row('2025-01-15T01:00:00Z', { thousandths: 200 }),
      ])
      expect(result.series[0]?.values).toEqual([0.1, 0.2, 0.3])
    })

    it('lists the indexes of the estimated rows in ascending order', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { estimated: true }),
        row('2025-01-15T01:00:00Z'),
        row('2025-01-15T03:00:00Z', { estimated: true }),
        row('2025-01-15T02:00:00Z', { estimated: true }),
      ])
      expect(result.series[0]?.estimated).toEqual([0, 2, 3])
    })

    it('puts the P+ series first even when P- rows come first', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { energyType: 'P-', thousandths: 500 }),
        row('2025-01-15T00:00:00Z', { energyType: 'P+', thousandths: 700 }),
      ])
      expect(result.series.map((series) => [series.energyType, series.values])).toEqual([
        ['P+', [0.7]],
        ['P-', [0.5]],
      ])
    })

    it('makes a series only for the energy types the file has', () => {
      const result = built([row('2025-01-15T00:00:00Z', { energyType: 'P-' })])
      expect(result.series.map((series) => series.energyType)).toEqual(['P-'])
    })
  })

  describe('summary', () => {
    it('counts readings, missing slots, estimated readings and the exact total', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { thousandths: 100 }),
        row('2025-01-15T01:00:00Z', { thousandths: 200, estimated: true }),
        row('2025-01-15T04:00:00Z', { thousandths: 5 }),
      ])
      expect(result.summaries).toEqual([
        {
          energyType: 'P+',
          resolutionMinutes: 60,
          firstStartUtc: '2025-01-15T00:00:00Z',
          lastStartUtc: '2025-01-15T04:00:00Z',
          readings: 3,
          missingSlots: 2,
          estimatedReadings: 1,
          totalKwh: 0.305,
        },
      ])
    })

    it('sums thousandths so that 0.1 and 0.2 give exactly 0.3', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { thousandths: 100 }),
        row('2025-01-15T01:00:00Z', { thousandths: 200 }),
      ])
      expect(result.summaries[0]?.totalKwh).toBe(0.3)
    })
  })

  describe('duplicates', () => {
    it('drops exact duplicate rows and counts them', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { thousandths: 100 }),
        row('2025-01-15T00:00:00Z', { thousandths: 100 }),
        row('2025-01-15T00:00:00Z', { thousandths: 100 }),
        row('2025-01-15T01:00:00Z', { thousandths: 200 }),
      ])
      expect({ duplicateRows: result.duplicateRows, values: result.series[0]?.values }).toEqual({
        duplicateRows: 2,
        values: [0.1, 0.2],
      })
    })

    it('does not treat the same time under another energy type as a duplicate', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { energyType: 'P+' }),
        row('2025-01-15T00:00:00Z', { energyType: 'P-' }),
      ])
      expect(result.duplicateRows).toBe(0)
    })

    it('asks one question for rows of one slot that differ in kWh', () => {
      expect(
        buildSeries(
          [
            row('2025-01-15T00:00:00Z', { thousandths: 100, line: 2 }),
            row('2025-01-15T00:00:00Z', { thousandths: 900, line: 3 }),
          ],
          {},
        ),
      ).toEqual({
        status: 'questions',
        questions: [
          {
            kind: 'duplicateSlots',
            count: 1,
            samples: [
              {
                energyType: 'P+',
                startUtc: '2025-01-15T00:00:00Z',
                earlier: { kwh: 0.1, quality: 'measured', line: 2 },
                later: { kwh: 0.9, quality: 'measured', line: 3 },
              },
            ],
          },
        ],
      })
    })

    it('asks when rows of one slot differ only in quality', () => {
      const result = buildSeries(
        [
          row('2025-01-15T00:00:00Z', { estimated: false, line: 2 }),
          row('2025-01-15T00:00:00Z', { estimated: true, line: 3 }),
        ],
        {},
      )
      expect(result).toMatchObject({
        status: 'questions',
        questions: [
          {
            samples: [{ earlier: { quality: 'measured' }, later: { quality: 'estimated' } }],
          },
        ],
      })
    })

    it('asks when a later row differs from the first although it equals the second', () => {
      const result = buildSeries(
        [
          row('2025-01-15T00:00:00Z', { thousandths: 100 }),
          row('2025-01-15T00:00:00Z', { thousandths: 200 }),
          row('2025-01-15T00:00:00Z', { thousandths: 200 }),
        ],
        {},
      )
      expect(result.status).toBe('questions')
    })

    it('keeps the last row of a slot when answered "later"', () => {
      const result = built(
        [
          row('2025-01-15T00:00:00Z', { thousandths: 100 }),
          row('2025-01-15T00:00:00Z', { thousandths: 900, estimated: true }),
        ],
        { duplicateSlots: 'later' },
      )
      expect([result.series[0]?.values, result.series[0]?.estimated]).toEqual([[0.9], [0]])
    })

    it('keeps the first row of a slot when answered "earlier"', () => {
      const result = built(
        [
          row('2025-01-15T00:00:00Z', { thousandths: 100 }),
          row('2025-01-15T00:00:00Z', { thousandths: 900, estimated: true }),
        ],
        { duplicateSlots: 'earlier' },
      )
      expect([result.series[0]?.values, result.series[0]?.estimated]).toEqual([[0.1], []])
    })

    it('ignores an answer when no slot differs', () => {
      const rows = [row('2025-01-15T00:00:00Z'), row('2025-01-15T01:00:00Z')]
      expect(built(rows, { duplicateSlots: 'earlier' })).toEqual(built(rows))
    })

    it('counts all differing slots but samples only the first 3, P+ before P-', () => {
      const rows: EsoRow[] = []
      for (const [type, hours] of [
        ['P+', [0, 1]],
        ['P-', [0, 1, 2]],
      ] as const) {
        for (const hour of hours) {
          const start = `2025-01-15T0${String(hour)}:00:00Z`
          rows.push(row(start, { energyType: type, thousandths: 100 }))
          rows.push(row(start, { energyType: type, thousandths: 200 }))
        }
      }
      const result = buildSeries(rows, {})
      expect(result).toMatchObject({
        status: 'questions',
        questions: [
          {
            count: 5,
            samples: [
              { energyType: 'P+', startUtc: '2025-01-15T00:00:00Z' },
              { energyType: 'P+', startUtc: '2025-01-15T01:00:00Z' },
              { energyType: 'P-', startUtc: '2025-01-15T00:00:00Z' },
            ],
          },
        ],
      })
    })
  })

  describe('mixed resolution', () => {
    const quarters = [
      row('2025-01-15T00:00:00Z', { line: 2 }),
      row('2025-01-15T00:15:00Z', { line: 3 }),
      row('2025-01-15T00:30:00Z', { line: 4 }),
      row('2025-01-15T00:45:00Z', { line: 5 }),
    ]

    it('fails an hour row with no quarters after it, naming the first row of the pair', () => {
      const rows = [
        ...quarters,
        row('2025-01-15T01:00:00Z', { line: 6 }),
        row('2025-01-15T02:00:00Z', { line: 7 }),
      ]
      expect(buildSeries(rows, {})).toEqual({
        status: 'failed',
        errors: [{ kind: 'mixedResolution', count: 1, lines: [6] }],
      })
    })

    it('records one line per offending hour row', () => {
      const rows = [
        ...quarters,
        row('2025-01-15T01:00:00Z', { line: 6 }),
        row('2025-01-15T02:00:00Z', { line: 7 }),
        row('2025-01-15T03:00:00Z', { line: 8 }),
      ]
      expect(buildSeries(rows, {})).toMatchObject({
        errors: [{ kind: 'mixedResolution', count: 2, lines: [6, 7] }],
      })
    })

    it('does not fail a gap of 75 minutes, as a missing hour or a DST change makes', () => {
      const rows = [...quarters, row('2025-01-15T02:00:00Z', { line: 6 })]
      expect(buildSeries(rows, {}).status).toBe('built')
    })

    it('does not fail on-hour rows two hours apart in a 15-minute series', () => {
      const rows = [
        row('2025-01-15T00:00:00Z'),
        row('2025-01-15T00:15:00Z'),
        row('2025-01-15T02:00:00Z'),
        row('2025-01-15T04:00:00Z'),
      ]
      expect(buildSeries(rows, {}).status).toBe('built')
    })

    it('does not fail hourly rows in a series that is hourly throughout', () => {
      const rows = [row('2025-01-15T00:00:00Z'), row('2025-01-15T01:00:00Z')]
      expect(buildSeries(rows, {}).status).toBe('built')
    })

    it('checks only 15-minute series and each energy type on its own', () => {
      const rows = [
        row('2025-01-15T00:00:00Z', { energyType: 'P-' }),
        row('2025-01-15T01:00:00Z', { energyType: 'P-' }),
        row('2025-01-15T00:00:00Z', { energyType: 'P+' }),
        row('2025-01-15T00:15:00Z', { energyType: 'P+' }),
      ]
      expect(buildSeries(rows, {}).status).toBe('built')
    })

    it('fails the mixed series of one energy type when the other is fine', () => {
      const rows = [
        row('2025-01-15T00:00:00Z', { energyType: 'P+' }),
        row('2025-01-15T00:15:00Z', { energyType: 'P+' }),
        row('2025-01-15T01:00:00Z', { energyType: 'P+', line: 4 }),
        row('2025-01-15T02:00:00Z', { energyType: 'P+', line: 5 }),
        row('2025-01-15T00:00:00Z', { energyType: 'P-' }),
      ]
      expect(buildSeries(rows, {})).toMatchObject({
        status: 'failed',
        errors: [{ kind: 'mixedResolution', lines: [4] }],
      })
    })
  })

  describe('span', () => {
    it('accepts a series that ends exactly 37 months after it starts', () => {
      const result = built([row('2022-01-01T00:00:00Z'), row('2025-01-31T23:00:00Z')])
      expect(result.series[0]?.values.length).toBe(27048)
    })

    it('fails a series one slot longer than 37 months, naming the last row', () => {
      expect(
        buildSeries(
          [row('2022-01-01T00:00:00Z', { line: 2 }), row('2025-02-01T00:00:00Z', { line: 3 })],
          {},
        ),
      ).toEqual({ status: 'failed', errors: [{ kind: 'spanTooLong', count: 1, lines: [3] }] })
    })

    it('clamps the end of the month, as NodaTime does: Jan 31 plus 37 months is Feb 28', () => {
      const ok = buildSeries([row('2022-01-31T00:00:00Z'), row('2025-02-27T23:00:00Z')], {})
      const tooLong = buildSeries(
        [row('2022-01-31T00:00:00Z'), row('2025-02-28T00:00:00Z', { line: 3 })],
        {},
      )
      expect([ok.status, tooLong.status]).toEqual(['built', 'failed'])
    })

    it('counts the resolution of a 15-minute series in the span', () => {
      const ok = buildSeries(
        [row('2022-01-01T00:00:00Z'), row('2022-01-01T00:15:00Z'), row('2025-01-31T23:45:00Z')],
        {},
      )
      const tooLong = buildSeries(
        [row('2022-01-01T00:00:00Z'), row('2022-01-01T00:15:00Z'), row('2025-02-01T00:00:00Z')],
        {},
      )
      expect([ok.status, tooLong.status]).toEqual(['built', 'failed'])
    })

    it('stops a span of 7000 years before it allocates the values', () => {
      expect(
        buildSeries(
          [row('1950-01-01T00:00:00Z', { line: 2 }), row('9000-01-01T00:00:00Z', { line: 3 })],
          {},
        ),
      ).toEqual({ status: 'failed', errors: [{ kind: 'spanTooLong', count: 1, lines: [3] }] })
    })

    it('records the last row once per series', () => {
      const rows = [
        row('2022-01-01T00:00:00Z', { energyType: 'P+', line: 2 }),
        row('2025-03-01T00:00:00Z', { energyType: 'P+', line: 3 }),
        row('2022-01-01T00:00:00Z', { energyType: 'P-', line: 4 }),
        row('2025-03-01T00:00:00Z', { energyType: 'P-', line: 5 }),
      ]
      expect(buildSeries(rows, {})).toMatchObject({
        errors: [{ kind: 'spanTooLong', count: 2, lines: [3, 5] }],
      })
    })
  })

  describe('permitted power', () => {
    it('is none when no row has a value', () => {
      const result = built([row('2025-01-15T00:00:00Z')])
      expect([result.permittedPowerKw, result.permittedPowerVaried]).toEqual([null, false])
    })

    it('takes the value of the row with the latest start', () => {
      const result = built([
        row('2025-01-15T02:00:00Z', { power: 20000 }),
        row('2025-01-15T00:00:00Z', { power: 18000 }),
        row('2025-01-15T01:00:00Z', { power: 16000 }),
      ])
      expect([result.permittedPowerKw, result.permittedPowerVaried]).toEqual([20, true])
    })

    it('skips rows without a value, even the latest', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { power: 18500 }),
        row('2025-01-15T01:00:00Z', { power: null }),
      ])
      expect([result.permittedPowerKw, result.permittedPowerVaried]).toEqual([18.5, false])
    })

    it('takes the last row in file order on a tie', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { energyType: 'P+', power: 18000 }),
        row('2025-01-15T00:00:00Z', { energyType: 'P-', power: 22000 }),
      ])
      expect(result.permittedPowerKw).toBe(22)
    })

    it('is not varied when every row agrees', () => {
      const result = built([
        row('2025-01-15T00:00:00Z', { power: 18000 }),
        row('2025-01-15T01:00:00Z', { power: 18000 }),
      ])
      expect(result.permittedPowerVaried).toBe(false)
    })
  })
})
