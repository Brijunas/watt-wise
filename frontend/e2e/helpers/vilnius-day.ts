const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Vilnius',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** The Europe/Vilnius calendar day of an instant, as `YYYY-MM-DD` (the Api's `from` and `to`). */
const vilniusDay = (ms: number): string => {
  const part = (type: Intl.DateTimeFormatPartTypes): string => {
    const found = formatter.formatToParts(ms).find((candidate) => candidate.type === type)
    if (found === undefined) {
      throw new Error(`No ${type} in the formatted date`)
    }
    return found.value
  }
  return [part('year'), part('month'), part('day')].join('-')
}

export default vilniusDay
