import type { EsoErrorGroup, EsoParseResult, EsoQuestion, EsoSummary } from '../types'

type ParsedResult = Extract<EsoParseResult, { status: 'parsed' }>

/** A summary of one hourly P+ series (2 readings, 1 missing, 1 estimated), with nothing removed. */
export const cleanSummary: EsoSummary = {
  series: [
    {
      energyType: 'P+',
      resolutionMinutes: 60,
      firstStartUtc: '2024-12-31T22:00:00Z',
      lastStartUtc: '2025-01-01T00:00:00Z',
      readings: 2,
      missingSlots: 1,
      estimatedReadings: 1,
      totalKwh: 0.75,
    },
  ],
  permittedPowerKw: 11,
  permittedPowerVaried: false,
  removed: { columns: [], reactiveRows: { 'Q+': 0, 'Q-': 0 }, fileName: true },
  fixes: [],
}

/** What the parser hands over for a clean file: the import body's two data fields and the summary. */
export const cleanParsed: ParsedResult = {
  status: 'parsed',
  payload: {
    series: [
      {
        energyType: 'P+',
        resolutionMinutes: 60,
        startUtc: '2024-12-31T22:00:00Z',
        values: [0.5, 0.25, null],
        estimated: [1],
      },
    ],
    permittedPowerKw: 11,
  },
  summary: cleanSummary,
}

/** A file with personal columns and reactive rows left out, and two fixes. */
export const removedParsed: ParsedResult = {
  ...cleanParsed,
  summary: {
    ...cleanSummary,
    removed: {
      columns: ['Objekto adresas', 'Vartotojo kodas'],
      reactiveRows: { 'Q+': 3, 'Q-': 2 },
      fileName: true,
    },
    fixes: [{ kind: 'lineEndings' }, { kind: 'blankLines', count: 2 }],
  },
}

/** Only fixes and the file name: the file name alone never shows the removal notice. */
export const fixesOnlyParsed: ParsedResult = {
  ...cleanParsed,
  summary: { ...cleanSummary, fixes: [{ kind: 'byteOrderMark' }] },
}

export const duplicateQuestion: EsoQuestion = {
  kind: 'duplicateSlots',
  count: 2,
  samples: [
    {
      energyType: 'P+',
      startUtc: '2024-12-31T22:00:00Z',
      earlier: { kwh: 0.5, quality: 'measured', line: 2 },
      later: { kwh: 0.75, quality: 'estimated', line: 3 },
    },
  ],
}

export const duplicateResult: EsoParseResult = {
  status: 'questions',
  questions: [duplicateQuestion],
}

export const failedResult = (errors: EsoErrorGroup[]): EsoParseResult => ({
  status: 'failed',
  errors,
})
