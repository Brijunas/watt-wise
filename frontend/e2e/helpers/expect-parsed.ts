import { expect } from '@playwright/test'
import type { ParsedExpect } from '../../src/features/consumption/fixtures/eso/corpus.ts'
import type { EsoParseResult } from '../../src/features/consumption/parser/types.ts'
import expectedReadings from './expected-readings.ts'

/**
 * Checks a Node parse against the manifest entry, so the series the suite expects from the Api are
 * not just the parser's own word: status, energy types, resolutions, the first and last slot, the
 * counts, the permitted power and the fixes. The expander's output must agree with the entry's
 * counts too. Returns the parsed result.
 */
const expectParsed = (result: EsoParseResult, expected: ParsedExpect) => {
  if (result.status !== 'parsed') {
    throw new Error(`The parser answered "${result.status}", the manifest says "parsed"`)
  }
  expect(result.summary.series).toMatchObject(expected.series)
  expect(
    result.payload.series.map(({ energyType, resolutionMinutes }) => [
      energyType,
      resolutionMinutes,
    ]),
  ).toEqual(
    expected.series.map(({ energyType, resolutionMinutes }) => [energyType, resolutionMinutes]),
  )
  expect(result.payload.permittedPowerKw).toBe(expected.permittedPowerKw)
  expect(result.summary.fixes).toEqual(expected.fixes)
  if (expected.reactiveRows !== undefined) {
    expect(result.summary.removed.reactiveRows).toEqual(expected.reactiveRows)
  }

  const expanded = result.payload.series.map(expectedReadings)
  expect(expanded.map((readings) => readings.length)).toEqual(
    expected.series.map(({ readings }) => readings),
  )
  expect(
    expanded.map((readings) => readings.filter(({ quality }) => quality === 'estimated').length),
  ).toEqual(expected.series.map(({ estimatedReadings }) => estimatedReadings))
  // The per-slot values add up to the manifest's total, so they are tied to it and not only counted.
  expected.series.forEach(({ totalKwh }, index) => {
    if (totalKwh !== undefined) {
      const sum = (expanded[index] ?? []).reduce((total, reading) => total + reading.milliKwh, 0)
      expect(sum, `total of series ${String(index)} in thousandths`).toBe(
        Math.round(totalKwh * 1000),
      )
    }
  })
  return result
}

export default expectParsed
