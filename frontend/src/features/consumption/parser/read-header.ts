import type { CsvRecord, EsoErrorGroup } from './types.ts'

/** The index of each column the parser reads. `permittedPower` is -1 when the file has none. */
export interface EsoColumns {
  fieldCount: number
  start: number
  energyType: number
  quality: number
  kwh: number
  permittedPower: number
}

export type EsoHeader =
  | { ok: true; columns: EsoColumns; removedColumns: string[] }
  | { ok: false; errors: EsoErrorGroup[] }

const START = 'Data, valanda'
const ENERGY_TYPE = 'Energijos tipas'
const QUALITY = 'Suvartojimas'
const KWH = 'Kiekis, kWh'
const PERMITTED_POWER = 'Leistinoji galia, kW'
const REQUIRED = [START, ENERGY_TYPE, QUALITY, KWH]
const ALLOW_LIST = [...REQUIRED, PERMITTED_POWER]

// Every column of the `Valandiniai` export. Only these names may appear in an error, so a stray
// header cell never reaches the screen.
const KNOWN = new Set([
  ...ALLOW_LIST,
  'Vartotojo kodas',
  'Objekto nr.',
  'Asmens / įmonės kodas',
  'Asmens vardas pavardė / įmonės pavadinimas',
  'Objekto pavadinimas',
  'Objekto tipas',
  'Objekto adresas',
  'Viso skaitiklių',
  'Skaitiklio nr.',
])

const fail = (record: CsvRecord, kind: EsoErrorGroup['kind'], columns?: string[]): EsoErrorGroup =>
  columns === undefined
    ? { kind, count: 1, lines: [record.line] }
    : { kind, count: 1, lines: [record.line], columns }

/** Reads the header by trimmed column name, in any order. */
const readHeader = (record: CsvRecord): EsoHeader => {
  if (record.malformed) return { ok: false, errors: [fail(record, 'malformedRow')] }
  const names = record.fields.map((name) => name.trim())

  // The monthly export has both columns, so its own comes first.
  if (names.includes('Priskaitymo periodas')) {
    return { ok: false, errors: [fail(record, 'monthlyExport')] }
  }
  if (names.includes('Produkto rūšis')) return { ok: false, errors: [fail(record, 'dailyExport')] }
  if (!REQUIRED.some((name) => names.includes(name))) {
    return { ok: false, errors: [fail(record, 'notEsoFile')] }
  }

  const errors: EsoErrorGroup[] = []
  const missing = REQUIRED.filter((name) => !names.includes(name))
  if (missing.length > 0) errors.push(fail(record, 'missingColumns', missing))
  const repeated = [
    ...new Set(names.filter((name, index) => names.indexOf(name) !== index && KNOWN.has(name))),
  ]
  if (repeated.length > 0 || new Set(names).size < names.length) {
    errors.push(fail(record, 'duplicateColumns', repeated))
  }
  if (errors.length > 0) return { ok: false, errors }

  return {
    ok: true,
    columns: {
      fieldCount: names.length,
      start: names.indexOf(START),
      energyType: names.indexOf(ENERGY_TYPE),
      quality: names.indexOf(QUALITY),
      kwh: names.indexOf(KWH),
      permittedPower: names.indexOf(PERMITTED_POWER),
    },
    removedColumns: record.fields.filter((_, index) => !ALLOW_LIST.includes(names[index] ?? '')),
  }
}

export default readHeader
