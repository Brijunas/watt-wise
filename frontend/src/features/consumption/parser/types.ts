import type { EnergyType, ImportReadingsRequest } from '@wattwise/api-client'

// The parser's contract: see "Parser (S7.6)" in backend/docs/features/consumption.md.

export interface EsoAnswers {
  duplicateSlots?: 'later' | 'earlier'
}

/** The message the page sends to the parser's Web Worker; the worker answers with an `EsoParseResult`. */
export interface EsoWorkerRequest {
  bytes: Uint8Array
  answers?: EsoAnswers
}

export type EsoImportPayload = Pick<ImportReadingsRequest, 'series' | 'permittedPowerKw'>

export type EsoErrorKind =
  | 'empty'
  | 'tooLarge'
  | 'badZip'
  | 'zipNotOneCsv'
  | 'unreadableText'
  | 'dailyExport'
  | 'monthlyExport'
  | 'notEsoFile'
  | 'missingColumns'
  | 'duplicateColumns'
  | 'malformedRow'
  | 'badEnergyType'
  | 'badTimestamp'
  | 'wrongOffset'
  | 'misalignedTime'
  | 'badQuality'
  | 'badKwh'
  | 'badPermittedPower'
  | 'mixedResolution'
  | 'spanTooLong'
  | 'noReadings'

/** A row named by allow-listed fields as the file gives them: its `Energijos tipas` and `Data, valanda`. */
export interface EsoRowRef {
  energyType: EnergyType
  localTime: string
}

export interface EsoErrorGroup {
  kind: EsoErrorKind
  count: number
  /** The first 5 lines (1-based) the error was found on. */
  lines: number[]
  /** `badKwh` only: the first 5 rows by energy type and local time, for rows with a valid type and timestamp. */
  rows?: EsoRowRef[]
  /** Fixed column names, for `missingColumns` and `duplicateColumns`. */
  columns?: string[]
}

export type EsoFix =
  | { kind: 'encoding'; from: 'windows-1257' | 'utf-16le' | 'utf-16be' }
  | { kind: 'byteOrderMark' }
  | { kind: 'lineEndings' }
  | { kind: 'blankLines'; count: number }
  | { kind: 'duplicateRows'; count: number }

export interface EsoSlotRow {
  kwh: number
  quality: 'measured' | 'estimated'
  line: number
}

export interface EsoQuestion {
  kind: 'duplicateSlots'
  count: number
  /** The first 3 slots with differing duplicate rows. */
  samples: { energyType: EnergyType; startUtc: string; earlier: EsoSlotRow; later: EsoSlotRow }[]
}

export interface EsoSeriesSummary {
  energyType: EnergyType
  resolutionMinutes: number
  firstStartUtc: string
  lastStartUtc: string
  readings: number
  missingSlots: number
  estimatedReadings: number
  totalKwh: number
}

export interface EsoSummary {
  series: EsoSeriesSummary[]
  permittedPowerKw: number | null
  permittedPowerVaried: boolean
  removed: {
    /** Header names outside the allow-list, as written in the file. */
    columns: string[]
    reactiveRows: { 'Q+': number; 'Q-': number }
    fileName: true
  }
  fixes: EsoFix[]
}

export type EsoParseResult =
  | { status: 'parsed'; payload: EsoImportPayload; summary: EsoSummary }
  | { status: 'questions'; questions: EsoQuestion[] }
  | { status: 'failed'; errors: EsoErrorGroup[] }

/** One CSV record with the line it starts on. `malformed` marks an unterminated or misplaced quote. */
export interface CsvRecord {
  line: number
  fields: string[]
  malformed: boolean
}

/** A row that passed every check. The kWh is in integer thousandths. */
export interface EsoRow {
  line: number
  energyType: EnergyType
  startMs: number
  thousandths: number
  estimated: boolean
  /** Permitted power in integer thousandths, `null` for none. */
  powerThousandths: number | null
}
