// @vitest-environment node
import { zipSync } from 'fflate'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import parseEsoFile from './parse-eso-file.ts'
import writeEsoCsv, { type WrittenSeries } from './testing/write-eso-csv.ts'
import type { EsoParseResult } from './types.ts'

const MS_PER_MINUTE = 60_000
const DAY_MS = 86_400_000

// The parser's catch-all turns a crash into a failed `unreadableText` answer, so "never throws"
// also means that no crash was caught. A failed answer lists at least one error, each with a count of
// at least 1 and with at most 5 lines, no more than the count.
const isWellFormed = (result: EsoParseResult) => {
  if (result.status === 'failed') {
    return (
      result.errors.length > 0 &&
      result.errors.every(
        (error) =>
          error.kind !== 'unreadableText' &&
          error.count >= 1 &&
          error.lines.length <= 5 &&
          error.lines.length <= error.count,
      )
    )
  }
  return true
}

// Tokens an ESO file is made of, so that random text reaches the rows and the series, not only the header.
const TOKENS = [
  ';',
  '"',
  '""',
  '\n',
  '\r\n',
  '\r',
  'P+',
  'P-',
  'Q+',
  'Faktinis',
  'Prognozuotas',
  '2025-01-15T00:00:00+02:00',
  '2025-01-15T01:00:00+02:00',
  '2025-10-26T03:00:00+02:00',
  '0.5',
  '0,5',
  '-1',
  '18',
  'Data, valanda',
  'Energijos tipas',
  'Suvartojimas',
  'Kiekis, kWh',
  'Leistinoji galia, kW',
  'Produkto rūšis',
  '﻿',
]

describe('parseEsoFile never throws', () => {
  it('on arbitrary bytes', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (bytes) => {
        expect(isWellFormed(parseEsoFile(bytes))).toBe(true)
      }),
    )
  })

  it('on arbitrary text encoded as UTF-8', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), (text) => {
        expect(isWellFormed(parseEsoFile(new TextEncoder().encode(text)))).toBe(true)
      }),
    )
  })

  it('on text made of ESO tokens', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...TOKENS), { maxLength: 80 }), (tokens) => {
        expect(isWellFormed(parseEsoFile(new TextEncoder().encode(tokens.join(''))))).toBe(true)
      }),
    )
  })

  it('on a header followed by rows of ESO tokens', () => {
    const header = '"Data, valanda";"Energijos tipas";"Suvartojimas";"Kiekis, kWh"\n'
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...TOKENS), { maxLength: 80 }), (tokens) => {
        const bytes = new TextEncoder().encode(header + tokens.join(''))
        expect(isWellFormed(parseEsoFile(bytes))).toBe(true)
      }),
    )
  })

  it('on arbitrary bytes inside a ZIP', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (bytes) => {
        expect(isWellFormed(parseEsoFile(zipSync({ 'export.csv': bytes })))).toBe(true)
      }),
    )
  })

  it('on arbitrary bytes after a ZIP signature', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (bytes) => {
        const input = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...bytes])
        expect(isWellFormed(parseEsoFile(input))).toBe(true)
      }),
    )
  })
})

// A series of 1 to 200 slots that starts on a UTC quarter or hour between 2024 and 2026 (DST days
// included), with inner gaps and estimated values. A 15-minute series loses whole hours only, as a
// file with a missing hour does: the parser's mixed-resolution rule would reject an hour row with
// no quarters after it.
const seriesArbitrary = (energyType: 'P+' | 'P-'): fc.Arbitrary<WrittenSeries> =>
  fc
    .record({
      resolutionMinutes: fc.constantFrom(15, 60),
      day: fc.integer({ min: 0, max: 3 * 365 }),
      slotOfDay: fc.integer({ min: 0, max: 95 }),
      length: fc.integer({ min: 2, max: 200 }),
    })
    .chain(({ resolutionMinutes, day, slotOfDay, length }) =>
      fc
        .record({
          thousandths: fc.array(fc.integer({ min: 0, max: 999_999 }), {
            minLength: length,
            maxLength: length,
          }),
          holes: fc.array(fc.boolean(), { minLength: length, maxLength: length }),
          estimatedFlags: fc.array(fc.boolean(), { minLength: length, maxLength: length }),
        })
        .map(({ thousandths, holes, estimatedFlags }) => {
          const stepMs = resolutionMinutes * MS_PER_MINUTE
          const startMs =
            Date.UTC(2024, 0, 1) +
            day * DAY_MS +
            (resolutionMinutes === 60 ? Math.floor(slotOfDay / 4) * 4 : slotOfDay) *
              15 *
              MS_PER_MINUTE
          const hourOf = (index: number) => Math.floor((startMs + index * stepMs) / 3_600_000)
          const firstHour = hourOf(0)
          const lastHour = hourOf(length - 1)
          const holeHours = new Set<number>()
          holes.forEach((hole, index) => {
            const hour = hourOf(index)
            if (hole && hour !== firstHour && hour !== lastHour) holeHours.add(hour)
          })
          const isHole = (index: number) =>
            resolutionMinutes === 15
              ? holeHours.has(hourOf(index))
              : holes[index] === true && index !== 0 && index !== length - 1
          const values = thousandths.map((value, index) => (isHole(index) ? null : value / 1000))
          const estimated = values.flatMap((value, index) =>
            value !== null && estimatedFlags[index] === true ? [index] : [],
          )
          return {
            energyType,
            resolutionMinutes,
            startUtc: new Date(startMs).toISOString().replace('.000Z', 'Z'),
            values,
            estimated,
          }
        }),
    )
    // A 15-minute series needs a start or a slot off the hour, or it reads back as 60 minutes.
    .filter(
      (series) =>
        series.resolutionMinutes === 60 ||
        series.values.some(
          (_, index) => (Date.parse(series.startUtc) / MS_PER_MINUTE + index * 15) % 60 !== 0,
        ),
    )

const payloadArbitrary = fc.record({
  plus: seriesArbitrary('P+'),
  minus: fc.option(seriesArbitrary('P-'), { nil: null }),
  power: fc.option(fc.integer({ min: 1, max: 999_999 }), { nil: null }),
})

describe('parseEsoFile round trip', () => {
  const expectedPayload = (
    plus: WrittenSeries,
    minus: WrittenSeries | null,
    power: number | null,
  ) => ({
    series: [plus, ...(minus === null ? [] : [minus])],
    permittedPowerKw: power === null ? null : power / 1000,
  })

  it('reads a written CSV back to the series that was written', () => {
    fc.assert(
      fc.property(payloadArbitrary, ({ plus, minus, power }) => {
        const powerKw = power === null ? null : power / 1000
        const csv = writeEsoCsv(minus === null ? [plus] : [plus, minus], powerKw)
        const result = parseEsoFile(new TextEncoder().encode(csv))
        expect(result).toMatchObject({
          status: 'parsed',
          payload: expectedPayload(plus, minus, power),
        })
      }),
    )
  })

  it('summarises each written series by its readings, gaps, estimates and total', () => {
    fc.assert(
      fc.property(payloadArbitrary, ({ plus, minus, power }) => {
        const written = minus === null ? [plus] : [plus, minus]
        const csv = writeEsoCsv(written, power === null ? null : power / 1000)
        const result = parseEsoFile(new TextEncoder().encode(csv))
        const expected = written.map(({ values, estimated }) => {
          const present = values.filter((value) => value !== null)
          return {
            readings: present.length,
            missingSlots: values.length - present.length,
            estimatedReadings: estimated.length,
            totalKwh: present.reduce((sum, value) => sum + Math.round(value * 1000), 0) / 1000,
          }
        })
        expect(result).toMatchObject({ status: 'parsed', summary: { series: expected } })
      }),
    )
  })

  it('reads a written CSV back the same through a ZIP', () => {
    fc.assert(
      fc.property(payloadArbitrary, ({ plus, minus, power }) => {
        const powerKw = power === null ? null : power / 1000
        const csv = writeEsoCsv(minus === null ? [plus] : [plus, minus], powerKw)
        const zip = zipSync({ 'export.csv': new TextEncoder().encode(csv) })
        expect(parseEsoFile(zip)).toMatchObject({
          status: 'parsed',
          payload: expectedPayload(plus, minus, power),
        })
      }),
    )
  })
})
