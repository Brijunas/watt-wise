// Calendar days written as ISO text (`2025-10-26`), the form the readings endpoints take. The
// arithmetic is in UTC milliseconds at midnight, so it never meets a zone or a clock change.
const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/

/** The years the API accepts for a range. */
export const minYear = 1
export const maxYear = 9000

export interface IsoDay {
  year: number
  month: number
  day: number
}

/** The parts of a real calendar day (February 30th is none), or `undefined`. */
export const parseIsoDay = (text: string): IsoDay | undefined => {
  const match = dayPattern.exec(text)
  if (match === null) {
    return undefined
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const ms = dayToUtcMs({ year, month, day })
  const check = new Date(ms)
  return check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
    ? { year, month, day }
    : undefined
}

/** Midnight UTC of a day. `setUTCFullYear` keeps years below 100 as they are. */
export const dayToUtcMs = ({ year, month, day }: IsoDay): number => {
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return date.getTime()
}

/** The day a UTC midnight falls on, as ISO text. */
export const utcMsToIsoDay = (ms: number): string => {
  const date = new Date(ms)
  const year = String(date.getUTCFullYear()).padStart(4, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const msPerDay = 86_400_000

/** The day after a day. */
export const nextIsoDay = (day: IsoDay): string => utcMsToIsoDay(dayToUtcMs(day) + msPerDay)

/**
 * The midnight UTC of the same day of the month `count` months later, or the last day of that month
 * when it has no such day (31 January plus one month is the end of February).
 */
export const addMonthsMs = ({ year, month, day }: IsoDay, count: number): number => {
  const first = new Date(0)
  first.setUTCFullYear(year, month - 1 + count, 1)
  const lastDay = new Date(0)
  lastDay.setUTCFullYear(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)
  const result = new Date(0)
  result.setUTCFullYear(
    first.getUTCFullYear(),
    first.getUTCMonth(),
    Math.min(day, lastDay.getUTCDate()),
  )
  return result.getTime()
}
