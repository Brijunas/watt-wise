import type { CsvRecord, EsoFix } from './types.ts'

export interface CsvRecords {
  records: CsvRecord[]
  fixes: EsoFix[]
}

// Where the scanner is inside a field: before it, in plain text, inside quotes, after the closing quote.
type FieldState = 'start' | 'plain' | 'quoted' | 'closed'

/** Splits `;`-separated text into records with real quote handling, dropping blank lines. */
const readCsvRecords = (text: string): CsvRecords => {
  const records: CsvRecord[] = []
  let fields: string[] = []
  let field = ''
  let state: FieldState = 'start'
  let malformed = false
  let line = 1
  let recordLine = 1
  let blankLines = 0
  let crLineEndings = false

  const endField = () => {
    fields.push(field)
    field = ''
    state = 'start'
  }

  const endRecord = () => {
    if (fields.length === 0 && field === '' && state === 'start') {
      blankLines += 1
    } else {
      endField()
      records.push({ line: recordLine, fields, malformed })
    }
    fields = []
    malformed = false
  }

  for (let i = 0; i < text.length; i += 1) {
    const char = text.charAt(i)
    if (state === 'quoted') {
      if (char === '"') {
        if (text.charAt(i + 1) === '"') {
          field += '"'
          i += 1
        } else {
          state = 'closed'
        }
        continue
      }
      field += char
      if (char === '\n' || (char === '\r' && text.charAt(i + 1) !== '\n')) line += 1
      continue
    }
    if (char === ';') {
      endField()
    } else if (char === '\n' || char === '\r') {
      if (char === '\r') {
        crLineEndings = true
        if (text.charAt(i + 1) === '\n') i += 1
      }
      endRecord()
      line += 1
      recordLine = line
    } else if (char === '"' && state === 'start') {
      state = 'quoted'
    } else {
      // Text after a closing quote, or a quote inside plain text, is not a valid field.
      if (state === 'closed' || char === '"') malformed = true
      field += char
      if (state !== 'closed') state = 'plain'
    }
  }

  if (state === 'quoted') malformed = true
  if (state !== 'start' || fields.length > 0) endRecord()

  const fixes: EsoFix[] = []
  if (crLineEndings) fixes.push({ kind: 'lineEndings' })
  if (blankLines > 0) fixes.push({ kind: 'blankLines', count: blankLines })
  return { records, fixes }
}

export default readCsvRecords
