// The expected result of every ESO fixture and corpus file, as plain data. It imports types only and
// nothing Vite-specific, so a Playwright suite can import it too. `file` is relative to this folder.
// Adding a file and its entry here adds a test in `parser/corpus.test.ts` and a case in the
// Playwright suite `e2e/import-corpus.spec.ts`.
import type { EsoErrorGroup, EsoFix } from '../../parser/types.ts'

export interface SeriesExpect {
  energyType: 'P+' | 'P-'
  resolutionMinutes: 15 | 60
  readings: number
  missingSlots: number
  estimatedReadings: number
  /** Checked when given. */
  totalKwh?: number
  firstStartUtc: string
  lastStartUtc: string
}

export interface ParsedExpect {
  status: 'parsed'
  series: SeriesExpect[]
  permittedPowerKw: number | null
  fixes: EsoFix[]
  reactiveRows?: { 'Q+': number; 'Q-': number }
}

export interface FailedExpect {
  status: 'failed'
  errors: EsoErrorGroup[]
}

export interface QuestionsExpect {
  status: 'questions'
  questions: { kind: 'duplicateSlots'; count: number }[]
  /** The result of parsing again with each answer. */
  answered: { later: ParsedExpect; earlier: ParsedExpect }
}

export interface CorpusEntry {
  file: string
  expect: ParsedExpect | FailedExpect | QuestionsExpect
}

const failed = (
  kind: EsoErrorGroup['kind'],
  lines: number[],
  count = lines.length,
): CorpusEntry['expect'] => ({
  status: 'failed',
  errors: [{ kind, count, lines }],
})

// Three hourly P+ rows, the last one an estimate: the content of the encoding and ZIP files.
const baseSeries: SeriesExpect = {
  energyType: 'P+',
  resolutionMinutes: 60,
  readings: 3,
  missingSlots: 0,
  estimatedReadings: 1,
  firstStartUtc: '2025-01-14T22:00:00Z',
  lastStartUtc: '2025-01-15T00:00:00Z',
  totalKwh: 0.995,
}
const baseParsed = (fixes: EsoFix[]): ParsedExpect => ({
  status: 'parsed',
  series: [baseSeries],
  permittedPowerKw: null,
  fixes,
})

// Three hourly P+ rows that are all measured; the total depends on the file's values.
const measuredParsed = (fixes: EsoFix[], totalKwh: number): ParsedExpect => ({
  status: 'parsed',
  series: [{ ...baseSeries, estimatedReadings: 0, totalKwh }],
  permittedPowerKw: null,
  fixes,
})

const hourlyDst = (energyType: 'P+' | 'P-'): SeriesExpect => ({
  energyType,
  resolutionMinutes: 60,
  readings: 95,
  missingSlots: 4993,
  estimatedReadings: 0,
  firstStartUtc: '2025-03-28T22:00:00Z',
  lastStartUtc: '2025-10-26T21:00:00Z',
})

const hourlyDstParsed: ParsedExpect = {
  status: 'parsed',
  series: [hourlyDst('P+'), hourlyDst('P-')],
  permittedPowerKw: 18,
  fixes: [],
}

const quarterlyDst = (energyType: 'P+' | 'P-'): SeriesExpect => ({
  energyType,
  resolutionMinutes: 15,
  readings: 188,
  missingSlots: 20068,
  estimatedReadings: 0,
  firstStartUtc: '2025-03-29T22:00:00Z',
  lastStartUtc: '2025-10-26T21:45:00Z',
})

const oneDay = (
  energyType: 'P+' | 'P-',
  resolutionMinutes: 15 | 60,
  readings: number,
  first: string,
  last: string,
  estimatedReadings = 0,
): SeriesExpect => ({
  energyType,
  resolutionMinutes,
  readings,
  missingSlots: 0,
  estimatedReadings,
  firstStartUtc: first,
  lastStartUtc: last,
})

const corpus: CorpusEntry[] = [
  // Errors before the header
  { file: 'corpus/empty.csv', expect: failed('empty', [], 1) },
  { file: 'corpus/zip-two-csv.zip', expect: failed('zipNotOneCsv', [], 1) },
  { file: 'corpus/zip-csv-and-txt.zip', expect: failed('zipNotOneCsv', [], 1) },
  { file: 'corpus/zip-no-csv.zip', expect: failed('zipNotOneCsv', [], 1) },
  { file: 'corpus/zip-empty.zip', expect: failed('zipNotOneCsv', [], 1) },
  { file: 'corpus/zip-corrupt.zip', expect: failed('badZip', [], 1) },

  // Header errors
  { file: 'corpus/not-eso.csv', expect: failed('notEsoFile', [1]) },
  {
    file: 'corpus/missing-kwh-column.csv',
    expect: {
      status: 'failed',
      errors: [{ kind: 'missingColumns', count: 1, lines: [1], columns: ['Kiekis, kWh'] }],
    },
  },
  {
    file: 'corpus/duplicate-column.csv',
    expect: {
      status: 'failed',
      errors: [{ kind: 'duplicateColumns', count: 1, lines: [1], columns: ['Kiekis, kWh'] }],
    },
  },
  {
    file: 'corpus/duplicate-unknown-header.csv',
    expect: {
      status: 'failed',
      errors: [{ kind: 'duplicateColumns', count: 1, lines: [1], columns: [] }],
    },
  },
  { file: 'dieniniai.csv', expect: failed('dailyExport', [1]) },
  { file: 'suminiai.csv', expect: failed('monthlyExport', [1]) },

  // Row errors
  { file: 'corpus/wrong-field-count.csv', expect: failed('malformedRow', [3]) },
  { file: 'corpus/unterminated-quote.csv', expect: failed('malformedRow', [3]) },
  { file: 'corpus/bad-timestamp.csv', expect: failed('badTimestamp', [2, 3]) },
  { file: 'corpus/wrong-offset.csv', expect: failed('wrongOffset', [2, 3]) },
  { file: 'corpus/misaligned-time.csv', expect: failed('misalignedTime', [2]) },
  { file: 'corpus/misaligned-utc-1910.csv', expect: failed('misalignedTime', [2]) },
  { file: 'corpus/unknown-energy-type.csv', expect: failed('badEnergyType', [2, 3]) },
  { file: 'corpus/unknown-quality.csv', expect: failed('badQuality', [2, 3]) },
  {
    file: 'corpus/bad-kwh.csv',
    expect: {
      status: 'failed',
      errors: [
        {
          kind: 'badKwh',
          count: 4,
          lines: [2, 3, 4, 5],
          rows: [
            { energyType: 'P+', localTime: '2025-01-15T00:00:00+02:00' },
            { energyType: 'P+', localTime: '2025-01-15T01:00:00+02:00' },
            { energyType: 'P-', localTime: '2025-01-15T02:00:00+02:00' },
            { energyType: 'P+', localTime: '2025-01-15T03:00+02:00' },
          ],
        },
      ],
    },
  },
  { file: 'corpus/bad-permitted-power.csv', expect: failed('badPermittedPower', [2, 3, 4]) },
  {
    file: 'corpus/several-errors.csv',
    expect: {
      status: 'failed',
      errors: [
        { kind: 'badTimestamp', count: 1, lines: [2] },
        {
          kind: 'badKwh',
          count: 1,
          lines: [3],
          rows: [{ energyType: 'P+', localTime: '2025-01-15T01:00:00+02:00' }],
        },
        { kind: 'badQuality', count: 2, lines: [4, 5] },
      ],
    },
  },

  // Series errors
  { file: 'corpus/header-only.csv', expect: failed('noReadings', [1]) },
  { file: 'corpus/reactive-only.csv', expect: failed('noReadings', [1]) },
  { file: 'corpus/mixed-resolution.csv', expect: failed('mixedResolution', [6]) },
  { file: 'corpus/span-too-long.csv', expect: failed('spanTooLong', [3]) },

  // Duplicates
  {
    file: 'corpus/duplicate-slots.csv',
    expect: {
      status: 'questions',
      questions: [{ kind: 'duplicateSlots', count: 1 }],
      // later keeps 0.9 for 01:00, earlier keeps 0.2: 0.1 + 0.9 + 0.3 and 0.1 + 0.2 + 0.3
      answered: { later: measuredParsed([], 1.3), earlier: measuredParsed([], 0.6) },
    },
  },
  {
    file: 'corpus/duplicate-rows-exact.csv',
    expect: measuredParsed([{ kind: 'duplicateRows', count: 1 }], 0.795),
  },

  // Fixes
  { file: 'corpus/crlf.csv', expect: baseParsed([{ kind: 'lineEndings' }]) },
  { file: 'corpus/no-bom.csv', expect: baseParsed([{ kind: 'byteOrderMark' }]) },
  { file: 'corpus/double-bom.csv', expect: baseParsed([{ kind: 'byteOrderMark' }]) },
  {
    file: 'corpus/windows-1257.csv',
    expect: baseParsed([{ kind: 'encoding', from: 'windows-1257' }]),
  },
  { file: 'corpus/utf16le.csv', expect: baseParsed([{ kind: 'encoding', from: 'utf-16le' }]) },
  { file: 'corpus/utf16be.csv', expect: baseParsed([{ kind: 'encoding', from: 'utf-16be' }]) },
  {
    file: 'corpus/blank-lines.csv',
    expect: measuredParsed([{ kind: 'blankLines', count: 3 }], 0.6),
  },

  // ZIPs that hold one CSV
  { file: 'corpus/zip-one-csv.zip', expect: baseParsed([]) },
  { file: 'corpus/zip-with-macosx.zip', expect: baseParsed([]) },

  // Valid files
  {
    file: 'corpus/15min-missing-hour.csv',
    expect: {
      status: 'parsed',
      series: [
        {
          energyType: 'P+',
          resolutionMinutes: 15,
          readings: 8,
          missingSlots: 4,
          estimatedReadings: 0,
          firstStartUtc: '2025-01-14T22:00:00Z',
          lastStartUtc: '2025-01-15T00:45:00Z',
        },
      ],
      permittedPowerKw: null,
      fixes: [],
    },
  },
  {
    file: 'corpus/privacy-identity.csv',
    expect: {
      status: 'parsed',
      series: [
        {
          energyType: 'P+',
          resolutionMinutes: 60,
          readings: 2,
          missingSlots: 0,
          estimatedReadings: 0,
          firstStartUtc: '2025-01-14T22:00:00Z',
          lastStartUtc: '2025-01-14T23:00:00Z',
        },
      ],
      permittedPowerKw: 18,
      fixes: [],
    },
  },

  // The S7.1 fixtures
  { file: 'valandiniai-hourly-dst.csv', expect: hourlyDstParsed },
  { file: 'EE_suvartojimo_duomenys[2025-03-29-2025-10-26].zip', expect: hourlyDstParsed },
  {
    file: 'valandiniai-15min-dst.csv',
    expect: {
      status: 'parsed',
      series: [quarterlyDst('P+'), quarterlyDst('P-')],
      permittedPowerKw: 18,
      fixes: [],
    },
  },
  {
    file: 'valandiniai-15min-reactive.csv',
    expect: {
      status: 'parsed',
      series: [
        oneDay('P+', 15, 96, '2025-07-02T21:00:00Z', '2025-07-03T20:45:00Z'),
        oneDay('P-', 15, 96, '2025-07-02T21:00:00Z', '2025-07-03T20:45:00Z'),
      ],
      permittedPowerKw: 18,
      fixes: [],
      reactiveRows: { 'Q+': 96, 'Q-': 96 },
    },
  },
  {
    file: 'valandiniai-hourly-estimated.csv',
    expect: {
      status: 'parsed',
      series: [
        oneDay('P+', 60, 24, '2025-01-14T22:00:00Z', '2025-01-15T21:00:00Z', 3),
        oneDay('P-', 60, 24, '2025-01-14T22:00:00Z', '2025-01-15T21:00:00Z'),
      ],
      permittedPowerKw: 18,
      fixes: [],
    },
  },
  {
    file: 'valandiniai-hourly-pplus-only.csv',
    expect: {
      status: 'parsed',
      series: [oneDay('P+', 60, 48, '2025-01-12T22:00:00Z', '2025-01-14T21:00:00Z')],
      permittedPowerKw: 18,
      fixes: [],
    },
  },
]

export default corpus
