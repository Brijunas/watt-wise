import vilniusOffsetMinutes from '../parser/vilnius-offset'
import { dayToUtcMs, nextIsoDay, parseIsoDay } from './iso-day'

const msPerMinute = 60_000
const msPerHour = 3_600_000

/** The instants (UTC milliseconds) a Vilnius day starts at and ends at: the next day's start. */
export interface DayBounds {
  startMs: number
  endMs: number
}

// The start of a Vilnius day: midnight UTC less the offset. The offset is read 12 hours before that
// midnight, which falls on the same side of every clock change as the Vilnius midnight (the zone
// changes at 01:00 UTC, three hours or more from it).
const startOfDay = (utcMidnightMs: number): number =>
  utcMidnightMs - vilniusOffsetMinutes(utcMidnightMs - 12 * msPerHour) * msPerMinute

/** The bounds of a Vilnius day given as ISO text, or `undefined` when the text isn't a day. */
export const vilniusDayBounds = (day: string): DayBounds | undefined => {
  const parsed = parseIsoDay(day)
  if (parsed === undefined) {
    return undefined
  }
  const following = parseIsoDay(nextIsoDay(parsed))
  if (following === undefined) {
    return undefined
  }
  return {
    startMs: startOfDay(dayToUtcMs(parsed)),
    endMs: startOfDay(dayToUtcMs(following)),
  }
}

/** Whether a Vilnius day has 23 or 25 hours: the day of a clock change. */
export const isClockChangeDay = (day: string): boolean => {
  const bounds = vilniusDayBounds(day)
  return bounds !== undefined && bounds.endMs - bounds.startMs !== 24 * msPerHour
}

/** Whether a UTC instant is inside a range of Vilnius days, both ends included. */
export const vilniusRangeContains = (
  range: { from: string; to: string },
  startUtc: string,
): boolean => {
  const first = vilniusDayBounds(range.from)
  const last = vilniusDayBounds(range.to)
  const ms = new Date(startUtc).getTime()
  return first !== undefined && last !== undefined && ms >= first.startMs && ms < last.endMs
}

/**
 * The start of every slot of a Vilnius day, in UTC as ISO text with `Z`, oldest first. The day's
 * real length decides how many: a clock change day has 23 or 25 hours, so 92 or 100 quarters.
 */
const vilniusDaySlots = (day: string, resolutionMinutes: number): string[] => {
  const bounds = vilniusDayBounds(day)
  if (bounds === undefined) {
    return []
  }
  const slots: string[] = []
  for (let ms = bounds.startMs; ms < bounds.endMs; ms += resolutionMinutes * msPerMinute) {
    slots.push(new Date(ms).toISOString().replace('.000Z', 'Z'))
  }
  return slots
}

export default vilniusDaySlots
