const MS_PER_HOUR = 3_600_000
const MS_PER_MINUTE = 60_000

// The zone's offset changes only on a whole UTC hour, so one answer per UTC hour is exact. The
// cache stays small because the worker is terminated after each parse.
const cache = new Map<number, number>()

let formatter: Intl.DateTimeFormat | undefined

const getFormatter = () =>
  (formatter ??= new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Vilnius',
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }))

/** Europe/Vilnius's offset from UTC, in minutes, at a UTC instant given in milliseconds. */
const vilniusOffsetMinutes = (utcMs: number): number => {
  const hour = Math.floor(utcMs / MS_PER_HOUR)
  const cached = cache.get(hour)
  if (cached !== undefined) return cached

  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {}
  for (const part of getFormatter().formatToParts(new Date(hour * MS_PER_HOUR))) {
    parts[part.type] = Number(part.value)
  }
  // The wall clock read as if it were UTC; setUTCFullYear keeps years below 100 as they are.
  const wall = new Date(0)
  wall.setUTCFullYear(parts.year ?? 1970, (parts.month ?? 1) - 1, parts.day ?? 1)
  wall.setUTCHours(parts.hour ?? 0, parts.minute ?? 0, parts.second ?? 0, 0)
  const offset = Math.round((wall.getTime() - hour * MS_PER_HOUR) / MS_PER_MINUTE)

  cache.set(hour, offset)
  return offset
}

export default vilniusOffsetMinutes
