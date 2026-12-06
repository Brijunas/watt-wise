import { expect } from '@playwright/test'
import type { EnergyType } from '@wattwise/api-client'
import type { EsoImportPayload } from '../../src/features/consumption/parser/types.ts'
import { initialPermittedPowerKw } from './create-api.ts'
import type { Api } from './create-api.ts'
import expectedReadings from './expected-readings.ts'
import vilniusDay from './vilnius-day.ts'

const energyTypes: EnergyType[] = ['P+', 'P-']

/** Nothing is stored for the object, whichever energy type, and its permitted power is as created. */
export const expectNothingStored = async (api: Api, id: string) => {
  expect((await api.getObject(id)).permittedPowerKw, 'permitted power').toBe(
    initialPermittedPowerKw,
  )
  for (const energyType of energyTypes) {
    const extent = await api.readingExtent(id, energyType)
    expect(extent, `stored ${energyType} readings`).toEqual({
      firstStartUtc: null,
      lastStartUtc: null,
    })
  }
}

/**
 * The Api holds exactly the file's series: per series the same slots slot by slot (start,
 * resolution, kWh in thousandths, quality, source `imported`) and nothing outside them, and nothing
 * for an energy type the file doesn't hold.
 */
export const expectStored = async (api: Api, id: string, payload: EsoImportPayload) => {
  for (const series of payload.series) {
    const expected = expectedReadings(series)
    const first = expected[0]
    const last = expected.at(-1)
    if (first === undefined || last === undefined) {
      throw new Error(`The ${series.energyType} series has no readings`)
    }
    const stored = await api.listReadings(
      id,
      series.energyType,
      vilniusDay(first.startMs),
      vilniusDay(last.startMs),
    )
    expect(
      stored.map((reading) => ({
        startMs: Date.parse(reading.startUtc),
        resolutionMinutes: reading.resolutionMinutes,
        milliKwh: Math.round(reading.kwh * 1000),
        quality: reading.quality,
        source: reading.source,
      })),
      `stored ${series.energyType} readings`,
    ).toEqual(expected.map((reading) => ({ ...reading, source: 'imported' })))

    const extent = await api.readingExtent(id, series.energyType)
    expect(
      [extent.firstStartUtc, extent.lastStartUtc].map((start) =>
        start === null ? null : Date.parse(start),
      ),
      `extent of the ${series.energyType} readings`,
    ).toEqual([first.startMs, last.startMs])
  }

  const held = new Set(payload.series.map(({ energyType }) => energyType))
  for (const energyType of energyTypes.filter((type) => !held.has(type))) {
    const extent = await api.readingExtent(id, energyType)
    expect(extent.firstStartUtc, `stored ${energyType} readings`).toBeNull()
  }
}
