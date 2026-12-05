// A test-only writer of the ESO `Valandiniai` CSV, for the round-trip properties. It works out
// Europe/Vilnius's offsets itself from the EU rule, not from the parser's `vilnius-offset.ts`.

export interface WrittenSeries {
  energyType: 'P+' | 'P-'
  resolutionMinutes: number
  /** `2025-03-29T22:00:00Z` */
  startUtc: string
  values: (number | null)[]
  /** Ascending indexes of the estimated values. */
  estimated: number[]
}

const MS_PER_MINUTE = 60_000
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff)

// The instant (01:00 UTC) of the last Sunday of a month.
const lastSundayAtOneUtc = (year: number, monthIndex: number) => {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0))
  const day = lastDay.getUTCDate() - lastDay.getUTCDay()
  return Date.UTC(year, monthIndex, day, 1)
}

/** Vilnius's offset in minutes: +180 from the last Sunday of March to the last Sunday of October, else +120. */
export const euVilniusOffsetMinutes = (utcMs: number) => {
  const year = new Date(utcMs).getUTCFullYear()
  const summerStart = lastSundayAtOneUtc(year, 2)
  const summerEnd = lastSundayAtOneUtc(year, 9)
  return utcMs >= summerStart && utcMs < summerEnd ? 180 : 120
}

/** `2025-03-30T04:00:00+03:00` for the instant, in Vilnius time. */
export const toVilniusText = (utcMs: number) => {
  const offset = euVilniusOffsetMinutes(utcMs)
  const local = new Date(utcMs + offset * MS_PER_MINUTE).toISOString().slice(0, 19)
  return `${local}+0${String(offset / 60)}:00`
}

const HEADER = [
  'Data, valanda',
  'Energijos tipas',
  'Suvartojimas',
  'Kiekis, kWh',
  'Leistinoji galia, kW',
]

/** One CSV row per non-null value, `P+` series first, `;`-separated with a UTF-8 BOM and LF line ends. */
const writeEsoCsv = (series: WrittenSeries[], permittedPowerKw: number | null): string => {
  const power = permittedPowerKw === null ? '' : permittedPowerKw.toFixed(3)
  const lines = [HEADER.map((name) => `"${name}"`).join(';')]
  for (const { energyType, resolutionMinutes, startUtc, values, estimated } of series) {
    const startMs = Date.parse(startUtc)
    const estimatedIndexes = new Set(estimated)
    values.forEach((value, index) => {
      if (value === null) return
      const time = toVilniusText(startMs + index * resolutionMinutes * MS_PER_MINUTE)
      const quality = estimatedIndexes.has(index) ? 'Prognozuotas' : 'Faktinis'
      lines.push([time, energyType, quality, value.toFixed(3), power].join(';'))
    })
  }
  return `${BYTE_ORDER_MARK}${lines.join('\n')}\n`
}

export default writeEsoCsv
