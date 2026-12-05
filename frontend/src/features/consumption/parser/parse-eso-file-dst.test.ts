// @vitest-environment node
import { describe, expect, it } from 'vitest'
import parseEsoFile from './parse-eso-file.ts'
import BYTE_ORDER_MARK from './testing/byte-order-mark.ts'
import expectStatus from './testing/expect-status.ts'

const HEADER = '"Data, valanda";"Energijos tipas";"Suvartojimas";"Kiekis, kWh"'
const pad = (n: number) => String(n).padStart(2, '0')

// Row i (1-based) holds i kWh, so a value says which row it came from.
const file = (times: string[]) =>
  new TextEncoder().encode(
    `${BYTE_ORDER_MARK}${[HEADER, ...times.map((time, i) => `${time};P+;Faktinis;${String(i + 1)}`)].join('\n')}\n`,
  )

const hours = (from: number, to: number, offset: string) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${pad(from + i)}:00:00${offset}`)
const quarters = (from: number, to: number, offset: string) =>
  hours(from, to, offset).flatMap((hour) =>
    ['00', '15', '30', '45'].map((minute) => `${hour.slice(0, 3)}${minute}:00${offset}`),
  )
const day = (date: string, times: string[]) => times.map((time) => `${date}T${time}`)

const parseSeries = (bytes: Uint8Array) => {
  const result = expectStatus(parseEsoFile(bytes), 'parsed')
  return { series: result.payload.series[0], summary: result.summary.series[0] }
}

describe('2025-03-30, the day the clocks go forward (23 hours)', () => {
  const times = day('2025-03-30', [...hours(0, 2, '+02:00'), ...hours(4, 23, '+03:00')])

  it('reads 23 hourly rows as one run of 23 values with no gap', () => {
    const { series, summary } = parseSeries(file(times))
    expect(series).toEqual({
      energyType: 'P+',
      resolutionMinutes: 60,
      startUtc: '2025-03-29T22:00:00Z',
      values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
      estimated: [],
    })
    expect(summary).toMatchObject({
      lastStartUtc: '2025-03-30T20:00:00Z',
      readings: 23,
      missingSlots: 0,
    })
  })

  it('reads 92 quarter-hour rows as one run of 92 values with no gap', () => {
    const rows = day('2025-03-30', [...quarters(0, 2, '+02:00'), ...quarters(4, 23, '+03:00')])
    const { series, summary } = parseSeries(file(rows))
    expect(series?.values).toEqual(Array.from({ length: 92 }, (_, i) => i + 1))
    expect([series?.resolutionMinutes, series?.startUtc, summary?.lastStartUtc]).toEqual([
      15,
      '2025-03-29T22:00:00Z',
      '2025-03-30T20:45:00Z',
    ])
  })

  it('fails a row in the hour that does not exist', () => {
    const rows = day('2025-03-30', ['03:00:00+02:00'])
    expect(parseEsoFile(file(rows))).toMatchObject({
      status: 'failed',
      errors: [{ kind: 'wrongOffset' }],
    })
  })
})

describe('2025-10-26, the day the clocks go back (25 hours)', () => {
  // ESO gives the first 03:00 hour no row; its merged value comes at 03:00+02:00 (01:00Z).
  const merged = day('2025-10-26', [...hours(0, 2, '+03:00'), ...hours(3, 23, '+02:00')])

  it('keeps the merged 01:00Z row and leaves the 00:00Z slot null', () => {
    const { series, summary } = parseSeries(file(merged))
    expect(series).toEqual({
      energyType: 'P+',
      resolutionMinutes: 60,
      startUtc: '2025-10-25T21:00:00Z',
      values: [
        1,
        2,
        3,
        null,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12,
        13,
        14,
        15,
        16,
        17,
        18,
        19,
        20,
        21,
        22,
        23,
        24,
      ],
      estimated: [],
    })
    expect(summary).toMatchObject({
      lastStartUtc: '2025-10-26T21:00:00Z',
      readings: 24,
      missingSlots: 1,
    })
  })

  it('fills the 00:00Z slot when a file does give both 03:00 hours', () => {
    const both = day('2025-10-26', [...hours(0, 3, '+03:00'), ...hours(3, 23, '+02:00')])
    const { series } = parseSeries(file(both))
    expect(series?.values).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
  })

  it('keeps four null quarters for the merged hour in a 15-minute file', () => {
    const rows = day('2025-10-26', [...quarters(0, 2, '+03:00'), ...quarters(3, 23, '+02:00')])
    const { series, summary } = parseSeries(file(rows))
    expect(series?.values.slice(10, 18)).toEqual([11, 12, null, null, null, null, 13, 14])
    expect([series?.values.length, summary?.missingSlots]).toEqual([100, 4])
  })
})
