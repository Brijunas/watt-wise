import buildSeries from './build-series.ts'
import decodeText from './decode-text.ts'
import { toErrorGroups, type ErrorTally } from './error-groups.ts'
import readCsvRecords from './read-csv-records.ts'
import readHeader from './read-header.ts'
import readRows from './read-rows.ts'
import type { EsoAnswers, EsoErrorKind, EsoFix, EsoParseResult } from './types.ts'
import unpackFile from './unpack-file.ts'

const failed = (kind: EsoErrorKind): EsoParseResult => ({
  status: 'failed',
  errors: [{ kind, count: 1, lines: [] }],
})

/**
 * Reads a Mano ESO export (a `.csv`, or a `.zip` holding exactly one) into the body of the import
 * endpoint. Pure and synchronous; it never throws and never reads the file's name. A file with
 * errors fails as a whole; a file with only duplicate slots comes back as a question, which the
 * caller answers by parsing again with `answers`.
 */
const parseEsoFile = (bytes: Uint8Array, answers: EsoAnswers = {}): EsoParseResult => {
  try {
    return parse(bytes, answers)
  } catch {
    // The platform has no decoder, or something else unforeseen: the file can't be read.
    return failed('unreadableText')
  }
}

const parse = (bytes: Uint8Array, answers: EsoAnswers): EsoParseResult => {
  const unpacked = unpackFile(bytes)
  if (!unpacked.ok) return failed(unpacked.kind)

  const decoded = decodeText(unpacked.bytes)
  const { records, fixes: csvFixes } = readCsvRecords(decoded.text)
  const [headerRecord, ...dataRecords] = records
  if (headerRecord === undefined) return failed('empty')

  const header = readHeader(headerRecord)
  if (!header.ok) return { status: 'failed', errors: header.errors }

  const tally: ErrorTally = new Map()
  const { rows, reactiveRows } = readRows(dataRecords, header.columns, tally)
  if (tally.size > 0) return { status: 'failed', errors: toErrorGroups(tally) }

  const built = buildSeries(rows, answers)
  if (built.status === 'failed') return built
  if (built.status === 'questions') return built

  const fixes: EsoFix[] = [...decoded.fixes, ...csvFixes]
  if (built.duplicateRows > 0) fixes.push({ kind: 'duplicateRows', count: built.duplicateRows })

  return {
    status: 'parsed',
    payload: { series: built.series, permittedPowerKw: built.permittedPowerKw },
    summary: {
      series: built.summaries,
      permittedPowerKw: built.permittedPowerKw,
      permittedPowerVaried: built.permittedPowerVaried,
      removed: { columns: header.removedColumns, reactiveRows, fileName: true },
      fixes,
    },
  }
}

export default parseEsoFile
