// @vitest-environment node
import { describe, expect, it } from 'vitest'
import readCsvRecords from './read-csv-records.ts'

const rec = (line: number, fields: string[], malformed = false) => ({ line, fields, malformed })

describe('readCsvRecords', () => {
  it('splits records on newlines and fields on semicolons', () => {
    expect(readCsvRecords('a;b\nc;d')).toEqual({
      records: [rec(1, ['a', 'b']), rec(2, ['c', 'd'])],
      fixes: [],
    })
  })

  it('does not add a record for the final newline', () => {
    expect(readCsvRecords('a;b\n')).toEqual({ records: [rec(1, ['a', 'b'])], fixes: [] })
  })

  it('keeps empty fields', () => {
    expect(readCsvRecords(';;\na;').records).toEqual([rec(1, ['', '', '']), rec(2, ['a', ''])])
  })

  it('keeps a semicolon inside quotes', () => {
    expect(readCsvRecords('"a;b";c').records).toEqual([rec(1, ['a;b', 'c'])])
  })

  it('reads a doubled quote inside quotes as one quote', () => {
    expect(readCsvRecords('"say ""hi""";x').records).toEqual([rec(1, ['say "hi"', 'x'])])
  })

  it('keeps a newline inside quotes and counts it in the next record line', () => {
    expect(readCsvRecords('"a\nb";c\nd;e').records).toEqual([
      rec(1, ['a\nb', 'c']),
      rec(3, ['d', 'e']),
    ])
  })

  it('counts a CRLF inside quotes as one line', () => {
    expect(readCsvRecords('"a\r\nb";c\nd;e').records[1]?.line).toBe(3)
  })

  it('counts a lone CR inside quotes as one line', () => {
    expect(readCsvRecords('"a\rb";c\nd;e').records[1]?.line).toBe(3)
  })

  it('reads CRLF line ends and reports the fix', () => {
    expect(readCsvRecords('a;b\r\nc;d\r\n')).toEqual({
      records: [rec(1, ['a', 'b']), rec(2, ['c', 'd'])],
      fixes: [{ kind: 'lineEndings' }],
    })
  })

  it('reads CR line ends and reports the fix', () => {
    expect(readCsvRecords('a;b\rc;d')).toEqual({
      records: [rec(1, ['a', 'b']), rec(2, ['c', 'd'])],
      fixes: [{ kind: 'lineEndings' }],
    })
  })

  it('reports no line ending fix for LF', () => {
    expect(readCsvRecords('a\nb\n').fixes).toEqual([])
  })

  it('drops blank lines, keeps the real line numbers and counts them', () => {
    expect(readCsvRecords('a\n\nb\n\n\nc\n')).toEqual({
      records: [rec(1, ['a']), rec(3, ['b']), rec(6, ['c'])],
      fixes: [{ kind: 'blankLines', count: 3 }],
    })
  })

  it('reports the line ending fix before the blank line fix', () => {
    expect(readCsvRecords('\r\n\r\na').fixes).toEqual([
      { kind: 'lineEndings' },
      { kind: 'blankLines', count: 2 },
    ])
  })

  it('keeps a line with a quoted empty field', () => {
    expect(readCsvRecords('""\n').records).toEqual([rec(1, [''])])
  })

  it('keeps a line with only a space', () => {
    expect(readCsvRecords(' \n').records).toEqual([rec(1, [' '])])
  })

  it('marks an unterminated quote as malformed and keeps the rest as its text', () => {
    expect(readCsvRecords('a;"b\nc').records).toEqual([rec(1, ['a', 'b\nc'], true)])
  })

  it('marks text after a closing quote as malformed', () => {
    expect(readCsvRecords('"a"b;c').records).toEqual([rec(1, ['ab', 'c'], true)])
  })

  it('marks a quote inside plain text as malformed', () => {
    expect(readCsvRecords('a"b;c').records).toEqual([rec(1, ['a"b', 'c'], true)])
  })

  it('does not carry a malformed mark to the next record', () => {
    expect(readCsvRecords('"a"b\nc').records).toEqual([rec(1, ['ab'], true), rec(2, ['c'])])
  })

  it('gives no records for empty text', () => {
    expect(readCsvRecords('')).toEqual({ records: [], fixes: [] })
  })
})
