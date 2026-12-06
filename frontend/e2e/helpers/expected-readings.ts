import type { ImportSeriesRequest } from '@wattwise/api-client'

export interface ExpectedReading {
  startMs: number
  resolutionMinutes: number
  /** The kWh as integer thousandths: the column's scale is three decimals. */
  milliKwh: number
  quality: 'measured' | 'estimated'
}

/** The readings a series stores: its non-null slots, with the `estimated` indexes marked. */
const expectedReadings = (series: ImportSeriesRequest): ExpectedReading[] => {
  const estimated = new Set(series.estimated)
  const firstMs = Date.parse(series.startUtc)
  return series.values.flatMap((value, index) =>
    value === null
      ? []
      : [
          {
            startMs: firstMs + index * series.resolutionMinutes * 60_000,
            resolutionMinutes: series.resolutionMinutes,
            milliKwh: Math.round(value * 1000),
            quality: estimated.has(index) ? ('estimated' as const) : ('measured' as const),
          },
        ],
  )
}

export default expectedReadings
