import type { ReadingResponse } from '@wattwise/api-client'
import { vilniusDayOf } from './format-vilnius-time'

export interface DayGroup {
  /** The Vilnius day, as ISO text. */
  day: string
  readings: ReadingResponse[]
  /** The day goes on from the page before: it has its header already. */
  continued: boolean
}

/**
 * Splits readings (oldest first) into the Vilnius days they fall on. The first group is
 * `continued` when it is the day the previous page ended on, so a day split by a page boundary
 * reads as one.
 */
const groupReadingsByDay = (
  readings: readonly ReadingResponse[],
  previousDay: string | undefined,
): DayGroup[] => {
  const groups: DayGroup[] = []
  for (const reading of readings) {
    const day = vilniusDayOf(reading.startUtc)
    const last = groups[groups.length - 1]
    if (last?.day === day) {
      last.readings.push(reading)
    } else {
      groups.push({
        day,
        readings: [reading],
        continued: groups.length === 0 && day === previousDay,
      })
    }
  }
  return groups
}

export default groupReadingsByDay
