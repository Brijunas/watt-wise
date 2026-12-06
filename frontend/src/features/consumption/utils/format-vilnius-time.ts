// Times and days in Europe/Vilnius, in the language's format. Always through Intl with the zone:
// the browser's own zone and local `Date` getters are never used.
import { dayToUtcMs, parseIsoDay } from './iso-day'

const zone = 'Europe/Vilnius'

// Formats with the zone's name, but joins it to the time with a plain space: Lithuanian puts a
// semicolon between them ("03:00; GMT+3"). Built from the parts, so the rest stays the language's.
const formatWithZoneName = (formatter: Intl.DateTimeFormat, date: Date): string => {
  const parts = formatter.formatToParts(date)
  return parts
    .map((part, index) =>
      part.type === 'literal' && parts[index + 1]?.type === 'timeZoneName' ? ' ' : part.value,
    )
    .join('')
}

/**
 * A UTC instant (ISO text) as a date and time in Vilnius, with the zone's short name: the repeated
 * hour of the October clock change reads 03:00 twice, and only the offset tells the two apart.
 */
export const formatVilniusSampleTime = (startUtc: string, language: string | undefined): string =>
  formatWithZoneName(
    new Intl.DateTimeFormat(language, {
      timeZone: zone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }),
    new Date(startUtc),
  )

/** The clock time of a UTC instant in Vilnius (`03:00`), with the zone's short name on request. */
export const formatVilniusTime = (
  startUtc: string,
  language: string | undefined,
  withZone: boolean,
): string =>
  formatWithZoneName(
    new Intl.DateTimeFormat(language, {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      ...(withZone ? { timeZoneName: 'short' as const } : {}),
    }),
    new Date(startUtc),
  )

/** A UTC instant as its Vilnius day with the weekday ("Sun, 26 Oct 2025"), for a day header. */
export const formatVilniusDayLong = (startUtc: string, language: string | undefined): string =>
  new Intl.DateTimeFormat(language, {
    timeZone: zone,
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(startUtc))

/** An ISO day (`2025-10-26`) as a date in the language's format; the day has no zone. */
export const formatIsoDay = (day: string, language: string | undefined): string => {
  const parsed = parseIsoDay(day)
  return parsed === undefined
    ? day
    : new Intl.DateTimeFormat(language, { timeZone: 'UTC', dateStyle: 'medium' }).format(
        dayToUtcMs(parsed),
      )
}

/** The ISO day (`2025-10-26`) a UTC instant (ISO text or milliseconds) falls on in Vilnius. */
export const vilniusDayOf = (instant: string | number): string => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(instant))
  const part = (type: 'year' | 'month' | 'day') =>
    parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`
}

/** Today in Vilnius, as an ISO day. */
export const vilniusToday = (): string => vilniusDayOf(Date.now())

/** A UTC instant (ISO text) as the Vilnius day it falls on. */
export const formatVilniusDay = (startUtc: string, language: string | undefined): string =>
  new Intl.DateTimeFormat(language, { timeZone: zone, dateStyle: 'medium' }).format(
    new Date(startUtc),
  )
