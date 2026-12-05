import type { EnergyType, ImportSeriesRequest } from '@wattwise/api-client'
import { addError, toErrorGroups, type ErrorTally } from './error-groups.ts'
import type {
  EsoAnswers,
  EsoErrorGroup,
  EsoQuestion,
  EsoRow,
  EsoSeriesSummary,
  EsoSlotRow,
} from './types.ts'

export type BuiltSeries =
  | { status: 'failed'; errors: EsoErrorGroup[] }
  | { status: 'questions'; questions: EsoQuestion[] }
  | {
      status: 'built'
      series: ImportSeriesRequest[]
      summaries: EsoSeriesSummary[]
      duplicateRows: number
      permittedPowerKw: number | null
      permittedPowerVaried: boolean
    }

interface Slot {
  startMs: number
  row: EsoRow
}

/** The rows of one energy type that start at the same instant, in file order. */
interface SlotGroup {
  first: EsoRow
  last: EsoRow
  count: number
  differing: boolean
}

const ENERGY_TYPES: EnergyType[] = ['P+', 'P-']
const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 3_600_000
const MAX_SPAN_MONTHS = 37
const MAX_SAMPLES = 3

const toUtcText = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')

const toSlotRow = (row: EsoRow): EsoSlotRow => ({
  kwh: row.thousandths / 1000,
  quality: row.estimated ? 'estimated' : 'measured',
  line: row.line,
})

/** The instant `months` calendar months after `ms`, in UTC, with the day clamped to the month's end. */
const addMonthsUtc = (ms: number, months: number) => {
  const start = new Date(ms)
  const target = new Date(ms)
  target.setUTCFullYear(start.getUTCFullYear(), start.getUTCMonth() + months, 1)
  const lastDay = new Date(target.getTime())
  lastDay.setUTCFullYear(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  target.setUTCDate(Math.min(start.getUTCDate(), lastDay.getUTCDate()))
  return target.getTime()
}

const differs = (a: EsoRow, b: EsoRow) =>
  a.thousandths !== b.thousandths || a.estimated !== b.estimated

/** Turns the checked rows into one series per energy type, or says what stands in the way. */
const buildSeries = (rows: EsoRow[], answers: EsoAnswers): BuiltSeries => {
  const tally: ErrorTally = new Map()
  if (rows.length === 0) {
    addError(tally, 'noReadings', 1)
    return { status: 'failed', errors: toErrorGroups(tally) }
  }

  const series: ImportSeriesRequest[] = []
  const summaries: EsoSeriesSummary[] = []
  const question: EsoQuestion = { kind: 'duplicateSlots', count: 0, samples: [] }
  let duplicateRows = 0

  for (const energyType of ENERGY_TYPES) {
    const groups = new Map<number, SlotGroup>()
    for (const row of rows) {
      if (row.energyType !== energyType) continue
      const group = groups.get(row.startMs)
      if (group === undefined) {
        groups.set(row.startMs, { first: row, last: row, count: 1, differing: false })
      } else {
        group.last = row
        group.count += 1
        group.differing ||= differs(row, group.first)
      }
    }

    const slots: Slot[] = []
    for (const [startMs, group] of groups) {
      if (group.differing) {
        question.count += 1
        if (question.samples.length < MAX_SAMPLES) {
          question.samples.push({
            energyType,
            startUtc: toUtcText(startMs),
            earlier: toSlotRow(group.first),
            later: toSlotRow(group.last),
          })
        }
      } else {
        duplicateRows += group.count - 1
      }
      slots.push({ startMs, row: answers.duplicateSlots === 'earlier' ? group.first : group.last })
    }
    slots.sort((a, b) => a.startMs - b.startMs)

    const first = slots.at(0)
    const last = slots.at(-1)
    if (first === undefined || last === undefined) continue
    const resolutionMinutes = slots.some((slot) => slot.startMs % MS_PER_HOUR !== 0) ? 15 : 60
    const resolutionMs = resolutionMinutes * MS_PER_MINUTE

    let ok = true
    if (resolutionMinutes === 15) {
      // An hour row with no quarters after it: two hour starts exactly an hour apart.
      let previous: Slot | undefined
      for (const slot of slots) {
        if (
          previous !== undefined &&
          previous.startMs % MS_PER_HOUR === 0 &&
          slot.startMs % MS_PER_HOUR === 0 &&
          slot.startMs - previous.startMs === MS_PER_HOUR
        ) {
          addError(tally, 'mixedResolution', previous.row.line)
          ok = false
        }
        previous = slot
      }
    }
    if (last.startMs + resolutionMs > addMonthsUtc(first.startMs, MAX_SPAN_MONTHS)) {
      addError(tally, 'spanTooLong', last.row.line)
      ok = false
    }
    if (!ok) continue

    const values = new Array<number | null>((last.startMs - first.startMs) / resolutionMs + 1).fill(
      null,
    )
    const estimated: number[] = []
    let totalThousandths = 0
    for (const { startMs, row } of slots) {
      const index = (startMs - first.startMs) / resolutionMs
      values[index] = row.thousandths / 1000
      if (row.estimated) estimated.push(index)
      totalThousandths += row.thousandths
    }

    series.push({
      energyType,
      resolutionMinutes,
      startUtc: toUtcText(first.startMs),
      values,
      estimated,
    })
    summaries.push({
      energyType,
      resolutionMinutes,
      firstStartUtc: toUtcText(first.startMs),
      lastStartUtc: toUtcText(last.startMs),
      readings: slots.length,
      missingSlots: values.length - slots.length,
      estimatedReadings: estimated.length,
      totalKwh: totalThousandths / 1000,
    })
  }

  if (tally.size > 0) return { status: 'failed', errors: toErrorGroups(tally) }
  if (question.count > 0 && answers.duplicateSlots === undefined) {
    return { status: 'questions', questions: [question] }
  }

  // The power of the row with the latest start (the last one in the file on a tie).
  let latest: EsoRow | null = null
  const powers = new Set<number>()
  for (const row of rows) {
    if (row.powerThousandths === null) continue
    powers.add(row.powerThousandths)
    if (latest === null || row.startMs >= latest.startMs) latest = row
  }

  return {
    status: 'built',
    series,
    summaries,
    duplicateRows,
    permittedPowerKw: latest?.powerThousandths == null ? null : latest.powerThousandths / 1000,
    permittedPowerVaried: powers.size > 1,
  }
}

export default buildSeries
