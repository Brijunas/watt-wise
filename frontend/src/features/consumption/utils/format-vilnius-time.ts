// Times and days in Europe/Vilnius, in the language's format. Always through Intl with the zone:
// the browser's own zone and local `Date` getters are never used.
const zone = 'Europe/Vilnius'

/**
 * A UTC instant (ISO text) as a date and time in Vilnius, with the zone's short name: the repeated
 * hour of the October clock change reads 03:00 twice, and only the offset tells the two apart.
 */
export const formatVilniusSampleTime = (startUtc: string, language: string | undefined): string =>
  new Intl.DateTimeFormat(language, {
    timeZone: zone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(startUtc))

/** A UTC instant (ISO text) as the Vilnius day it falls on. */
export const formatVilniusDay = (startUtc: string, language: string | undefined): string =>
  new Intl.DateTimeFormat(language, { timeZone: zone, dateStyle: 'medium' }).format(
    new Date(startUtc),
  )
