// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { toErrorGroups, type ErrorTally } from './error-groups.ts'
import readRows from './read-rows.ts'
import type { CsvRecord, EsoErrorGroup } from './types.ts'

const columns = { fieldCount: 5, start: 0, energyType: 1, quality: 2, kwh: 3, permittedPower: 4 }
const noPower = { fieldCount: 4, start: 0, energyType: 1, quality: 2, kwh: 3, permittedPower: -1 }

const GOOD = ['2025-01-15T00:00:00+02:00', 'P+', 'Faktinis', '0.269', '']
const record = (fields: string[], line = 2, malformed = false): CsvRecord => ({
  line,
  fields,
  malformed,
})
const withField = (index: number, value: string) => GOOD.map((v, i) => (i === index ? value : v))

const run = (records: CsvRecord[], used = columns) => {
  const tally: ErrorTally = new Map()
  const result = readRows(records, used, tally)
  return { ...result, errors: toErrorGroups(tally) }
}
const kinds = (errors: EsoErrorGroup[]) => errors.map((group) => group.kind)

describe('readRows', () => {
  it('keeps a valid row with its start, thousandths and no power', () => {
    expect(run([record(GOOD, 7)])).toEqual({
      rows: [
        {
          line: 7,
          energyType: 'P+',
          startMs: Date.UTC(2025, 0, 14, 22, 0),
          thousandths: 269,
          estimated: false,
          powerThousandths: null,
        },
      ],
      reactiveRows: { 'Q+': 0, 'Q-': 0 },
      errors: [],
    })
  })

  it('marks Prognozuotas as estimated', () => {
    expect(run([record(withField(2, 'Prognozuotas'))]).rows[0]?.estimated).toBe(true)
  })

  it('keeps a P- row', () => {
    expect(run([record(withField(1, 'P-'))]).rows[0]?.energyType).toBe('P-')
  })

  it('reads the columns where the header put them', () => {
    const shuffled = {
      fieldCount: 5,
      start: 4,
      energyType: 3,
      quality: 2,
      kwh: 1,
      permittedPower: 0,
    }
    const row = ['18', '0.5', 'Prognozuotas', 'P-', '2025-01-15T00:00:00+02:00']
    expect(run([record(row)], shuffled).rows).toEqual([
      {
        line: 2,
        energyType: 'P-',
        startMs: Date.UTC(2025, 0, 14, 22, 0),
        thousandths: 500,
        estimated: true,
        powerThousandths: 18000,
      },
    ])
  })

  it('counts and drops reactive rows, checking only their field count', () => {
    const result = run([
      record(['x', 'Q+', 'y', 'z', 'w'], 2),
      record(['x', 'Q-', 'y', 'z', 'w'], 3),
      record(['x', 'Q+', 'y', 'z', 'w'], 4),
    ])
    expect({ rows: result.rows, reactive: result.reactiveRows, errors: result.errors }).toEqual({
      rows: [],
      reactive: { 'Q+': 2, 'Q-': 1 },
      errors: [],
    })
  })

  it('fails a reactive row with the wrong field count as malformed', () => {
    const result = run([record(['x', 'Q+'], 5)])
    expect(result).toMatchObject({
      reactiveRows: { 'Q+': 0, 'Q-': 0 },
      errors: [{ kind: 'malformedRow', count: 1, lines: [5] }],
    })
  })

  it('fails a row with the wrong field count as malformed and no other error', () => {
    expect(run([record(['2025-01-15T00:00:00+02:00', 'X+'], 9)]).errors).toEqual([
      { kind: 'malformedRow', count: 1, lines: [9] },
    ])
  })

  it('fails a row with a broken quote as malformed', () => {
    expect(run([record(GOOD, 4, true)]).errors).toEqual([
      { kind: 'malformedRow', count: 1, lines: [4] },
    ])
  })

  it.each(['X+', 'p+', '', 'P', 'P+ '])('fails the energy type %j', (type) => {
    expect(run([record(withField(1, type))]).errors).toEqual([
      { kind: 'badEnergyType', count: 1, lines: [2] },
    ])
  })

  it.each([
    '2025-01-15T00:00:00+02:00',
    '2025-01-15T00:00+02:00',
    '2025-10-26T03:00:00+02:00',
    '2025-10-26T03:00:00+03:00',
    '2025-03-30T04:00:00+03:00',
    '9000-01-01T00:00:00+02:00',
  ])('accepts the timestamp %s', (text) => {
    expect(run([record(withField(0, text))]).errors).toEqual([])
  })

  it.each([
    '2025-01-15T00:00:00',
    '2025-01-15T00:00:00Z',
    '2025-01-15 00:00:00+02:00',
    '2025-01-15T00:00:00+2:00',
    ' 2025-01-15T00:00:00+02:00',
    '2025-01-15t00:00:00+02:00',
    '2025-13-15T00:00:00+02:00',
    '2025-00-15T00:00:00+02:00',
    '2025-02-30T00:00:00+02:00',
    '2025-02-29T00:00:00+02:00',
    '2025-01-15T24:00:00+02:00',
    '2025-01-15T00:60:00+02:00',
    '2025-01-15T00:00:60+02:00',
    '2025-01-15T00:00:00+24:00',
    '2025-01-15T00:00:00+02:60',
    '2025-01-15T00:00:00+02:00x',
    '2025-01-15T00:00:00+02:00Z',
    '0000-01-15T00:00:00+02:00',
    '9001-01-01T00:00:00+02:00',
    '',
  ])('fails the timestamp %j as bad', (text) => {
    expect(kinds(run([record(withField(0, text))]).errors)).toEqual(['badTimestamp'])
  })

  it('accepts year 1 as a timestamp and fails its offset instead', () => {
    expect(kinds(run([record(withField(0, '0001-01-01T00:00:00+02:00'))]).errors)).toEqual([
      'wrongOffset',
    ])
  })

  it.each([
    '2025-07-15T00:00:00+02:00',
    '2025-01-15T00:00:00+03:00',
    '2025-01-15T00:00:00-02:00',
    '2025-03-30T03:30:00+02:00',
    '2025-10-26T04:00:00+03:00',
    '2025-01-15T00:00:00+23:00',
    '2025-01-15T00:00:00+02:45',
  ])('fails the offset of %s as wrong', (text) => {
    expect(kinds(run([record(withField(0, text))]).errors)).toEqual(['wrongOffset'])
  })

  it('fails an offset of +02:59 as wrong, and its UTC start as not a quarter', () => {
    expect(kinds(run([record(withField(0, '2025-01-15T00:00:00+02:59'))]).errors)).toEqual([
      'wrongOffset',
      'misalignedTime',
    ])
  })

  it.each([
    '2025-01-15T00:07:00+02:00',
    '2025-01-15T00:14:00+02:00',
    '2025-01-15T00:00:30+02:00',
    '2025-01-15T00:16:00+02:00',
    '2025-01-15T00:59:00+02:00',
    '2025-01-15T00:00:59+02:00',
    '1910-06-01T00:09:00+01:24',
  ])('fails the time of %s as misaligned', (text) => {
    expect(kinds(run([record(withField(0, text))]).errors)).toEqual(['misalignedTime'])
  })

  it.each(['00:15', '00:30', '00:45'])('accepts the quarter %s', (time) => {
    expect(run([record(withField(0, `2025-01-15T${time}:00+02:00`))]).errors).toEqual([])
  })

  it('counts a wrong offset and a misaligned time of one row as two errors', () => {
    expect(run([record(withField(0, '2025-07-15T00:07:00+02:00'), 6)]).errors).toEqual([
      { kind: 'wrongOffset', count: 1, lines: [6] },
      { kind: 'misalignedTime', count: 1, lines: [6] },
    ])
  })

  it('fails a UTC start that is not a quarter of an hour, as in 1910', () => {
    expect(kinds(run([record(withField(0, '1910-06-01T00:00:00+01:24'))]).errors)).toEqual([
      'misalignedTime',
    ])
  })

  it.each(['faktinis', '', ' Faktinis', 'Matuotas'])('fails the quality %j', (quality) => {
    expect(run([record(withField(2, quality))]).errors).toEqual([
      { kind: 'badQuality', count: 1, lines: [2] },
    ])
  })

  it.each([
    ['0', 0],
    ['0.5', 500],
    ['0.269', 269],
    ['12.05', 12050],
    ['0.001', 1],
    ['123456789', 123456789000],
    ['999999999.999', 999999999999],
  ])('reads the kWh %s as %d thousandths', (text, thousandths) => {
    expect(run([record(withField(3, text))]).rows[0]?.thousandths).toBe(thousandths)
  })

  it.each([
    '',
    '0,5',
    '-0.1',
    '-0',
    '+0.1',
    '0.1234',
    '1234567890',
    '.5',
    '5.',
    '1e3',
    ' 1',
    '1 ',
    'abc',
    '٣',
  ])('fails the kWh %j', (text) => {
    expect(kinds(run([record(withField(3, text))]).errors)).toEqual(['badKwh'])
  })

  it('names a bad kWh row by its energy type and local time, as the file gives them', () => {
    const row = ['2025-01-15T03:00+02:00', 'P-', 'Faktinis', '0,5', '']
    expect(run([record(row, 8)]).errors).toEqual([
      {
        kind: 'badKwh',
        count: 1,
        lines: [8],
        rows: [{ energyType: 'P-', localTime: '2025-01-15T03:00+02:00' }],
      },
    ])
  })

  it('names a bad kWh row whose offset is wrong, because its timestamp parses', () => {
    const row = ['2025-07-15T00:00:00+02:00', 'P+', 'Faktinis', '', '']
    expect(run([record(row)]).errors[1]).toEqual({
      kind: 'badKwh',
      count: 1,
      lines: [2],
      rows: [{ energyType: 'P+', localTime: '2025-07-15T00:00:00+02:00' }],
    })
  })

  it('does not name a bad kWh row with an unknown energy type', () => {
    const row = ['2025-01-15T00:00:00+02:00', 'X+', 'Faktinis', '', '']
    expect(run([record(row)]).errors).toEqual([
      { kind: 'badEnergyType', count: 1, lines: [2] },
      { kind: 'badKwh', count: 1, lines: [2] },
    ])
  })

  it('does not name a bad kWh row with a bad timestamp', () => {
    const row = ['free text', 'P+', 'Faktinis', '', '']
    expect(run([record(row)]).errors).toEqual([
      { kind: 'badTimestamp', count: 1, lines: [2] },
      { kind: 'badKwh', count: 1, lines: [2] },
    ])
  })

  it.each([
    ['', null],
    ['0', null],
    ['0.0', null],
    ['18', 18000],
    ['18.5', 18500],
    ['0.001', 1],
    ['999999999999.999', 999999999999999],
  ])('reads the permitted power %j as %j thousandths', (text, thousandths) => {
    expect(run([record(withField(4, text))]).rows[0]?.powerThousandths).toBe(thousandths)
  })

  it.each(['abc', '-5', '+5', '1.2345', '1,5', '1000000000000', ' 5'])(
    'fails the permitted power %j',
    (text) => {
      expect(run([record(withField(4, text))]).errors).toEqual([
        { kind: 'badPermittedPower', count: 1, lines: [2] },
      ])
    },
  )

  it('reads no permitted power when the file has no such column', () => {
    const row = GOOD.slice(0, 4)
    expect(run([record(row)], noPower).rows[0]?.powerThousandths).toBeNull()
  })

  it('keeps no row that has an error, and counts each kind once per row', () => {
    const result = run([record(withField(3, ''), 2), record(GOOD, 3), record(withField(3, ''), 4)])
    expect({ lines: result.rows.map((row) => row.line), errors: result.errors }).toEqual({
      lines: [3],
      errors: [
        {
          kind: 'badKwh',
          count: 2,
          lines: [2, 4],
          rows: [
            { energyType: 'P+', localTime: '2025-01-15T00:00:00+02:00' },
            { energyType: 'P+', localTime: '2025-01-15T00:00:00+02:00' },
          ],
        },
      ],
    })
  })
})
