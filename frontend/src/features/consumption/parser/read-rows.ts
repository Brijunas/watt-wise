import type { EnergyType } from '@wattwise/api-client'
import { addError, type ErrorTally } from './error-groups.ts'
import type { EsoColumns } from './read-header.ts'
import type { CsvRecord, EsoErrorKind, EsoRow } from './types.ts'
import vilniusOffsetMinutes from './vilnius-offset.ts'

export interface ReadRows {
  rows: EsoRow[]
  reactiveRows: { 'Q+': number; 'Q-': number }
}

const MS_PER_MINUTE = 60_000
const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?([+-])(\d{2}):(\d{2})$/
const KWH = /^\d{1,9}(\.\d{1,3})?$/
// Permitted power has no upper bound in the Api; 12 integer digits keep it exact as a JSON number.
const POWER = /^\d{1,12}(\.\d{1,3})?$/

/** `12.5` as 12500: a decimal number with 1 to 3 decimals, as integer thousandths. */
const toThousandths = (text: string) => {
  const [whole = '', fraction = ''] = text.split('.')
  return Number(whole) * 1000 + Number(fraction.padEnd(3, '0'))
}

interface Timestamp {
  utcMs: number
  offsetMinutes: number
  aligned: boolean
}

const parseTimestamp = (text: string): Timestamp | null => {
  const match = TIMESTAMP.exec(text)
  if (!match) return null
  const [year, month, day, hour, minute, second, offsetHour, offsetMinute] = [
    match[1],
    match[2],
    match[3],
    match[4],
    match[5],
    match[6] ?? '0',
    match[8],
    match[9],
  ].map(Number) as [number, number, number, number, number, number, number, number]
  if (year < 1 || year > 9000 || month < 1 || month > 12) return null
  if (hour > 23 || minute > 59 || second > 59 || offsetHour > 23 || offsetMinute > 59) return null

  const local = new Date(0)
  local.setUTCFullYear(year, month - 1, day)
  local.setUTCHours(hour, minute, second, 0)
  if (local.getUTCDate() !== day) return null

  const offsetMinutes = (match[7] === '-' ? -1 : 1) * (offsetHour * 60 + offsetMinute)
  const utcMs = local.getTime() - offsetMinutes * MS_PER_MINUTE
  return {
    utcMs,
    offsetMinutes,
    // Also the UTC start: before 1920 the zone's offset isn't a multiple of 15 minutes.
    aligned: second === 0 && minute % 15 === 0 && utcMs % (15 * MS_PER_MINUTE) === 0,
  }
}

const isEnergyType = (value: string): value is EnergyType => value === 'P+' || value === 'P-'

/**
 * Checks every record after the header, counting each failed rule once per row, and keeps the
 * `P+` and `P-` rows that passed them all. The reactive `Q+` and `Q-` rows are counted and dropped.
 */
const readRows = (records: CsvRecord[], columns: EsoColumns, tally: ErrorTally): ReadRows => {
  const rows: EsoRow[] = []
  const reactiveRows = { 'Q+': 0, 'Q-': 0 }

  for (const { line, fields, malformed } of records) {
    if (malformed || fields.length !== columns.fieldCount) {
      addError(tally, 'malformedRow', line)
      continue
    }
    const energyType = fields[columns.energyType] ?? ''
    if (energyType === 'Q+' || energyType === 'Q-') {
      reactiveRows[energyType] += 1
      continue
    }
    const failed: EsoErrorKind[] = []
    const reject = (kind: EsoErrorKind) => failed.push(kind)

    if (!isEnergyType(energyType)) reject('badEnergyType')

    const timestamp = parseTimestamp(fields[columns.start] ?? '')
    if (timestamp === null) {
      reject('badTimestamp')
    } else {
      if (timestamp.offsetMinutes !== vilniusOffsetMinutes(timestamp.utcMs)) reject('wrongOffset')
      if (!timestamp.aligned) reject('misalignedTime')
    }

    const quality = fields[columns.quality]
    if (quality !== 'Faktinis' && quality !== 'Prognozuotas') reject('badQuality')

    const kwh = fields[columns.kwh] ?? ''
    if (!KWH.test(kwh)) reject('badKwh')

    let powerThousandths: number | null = null
    const power = columns.permittedPower < 0 ? '' : (fields[columns.permittedPower] ?? '')
    if (power !== '') {
      if (POWER.test(power)) powerThousandths = toThousandths(power) || null
      else reject('badPermittedPower')
    }

    // A `badKwh` row is named by its type and time, but only when both passed their own checks, so
    // no free text from the file is repeated.
    const rowRef =
      timestamp !== null && isEnergyType(energyType)
        ? { energyType, localTime: fields[columns.start] ?? '' }
        : undefined
    for (const kind of failed) addError(tally, kind, line, kind === 'badKwh' ? rowRef : undefined)
    if (failed.length === 0 && timestamp !== null && isEnergyType(energyType)) {
      rows.push({
        line,
        energyType,
        startMs: timestamp.utcMs,
        thousandths: toThousandths(kwh),
        estimated: quality === 'Prognozuotas',
        powerThousandths,
      })
    }
  }
  return { rows, reactiveRows }
}

export default readRows
