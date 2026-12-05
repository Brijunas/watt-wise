// @vitest-environment node
import { describe, expect, it } from 'vitest'
import parseEsoFile from './parse-eso-file.ts'
import BYTE_ORDER_MARK from './testing/byte-order-mark.ts'
import expectStatus from './testing/expect-status.ts'

const HEADER = '"Data, valanda";"Energijos tipas";"Suvartojimas";"Kiekis, kWh"'
const csv = (...lines: string[]) =>
  new TextEncoder().encode(`${BYTE_ORDER_MARK}${[HEADER, ...lines].join('\n')}\n`)

describe('parseEsoFile', () => {
  it('parses a small file into the exact import body and summary', () => {
    const header =
      '"Objekto nr.";"Data, valanda";"Energijos tipas";"Suvartojimas";"Kiekis, kWh";"Leistinoji galia, kW"'
    const rows = [
      '"SECRET";2025-01-15T00:00:00+02:00;P+;Faktinis;0.269;18',
      '"SECRET";2025-01-15T01:00:00+02:00;P+;Prognozuotas;0.5;18',
      '"SECRET";2025-01-15T00:00:00+02:00;P-;Faktinis;1.25;18',
      '"SECRET";2025-01-15T00:00:00+02:00;Q+;Faktinis;9;18',
    ]
    const bytes = new TextEncoder().encode(`${BYTE_ORDER_MARK}${[header, ...rows].join('\n')}\n`)
    expect(parseEsoFile(bytes)).toEqual({
      status: 'parsed',
      payload: {
        permittedPowerKw: 18,
        series: [
          {
            energyType: 'P+',
            resolutionMinutes: 60,
            startUtc: '2025-01-14T22:00:00Z',
            values: [0.269, 0.5],
            estimated: [1],
          },
          {
            energyType: 'P-',
            resolutionMinutes: 60,
            startUtc: '2025-01-14T22:00:00Z',
            values: [1.25],
            estimated: [],
          },
        ],
      },
      summary: {
        series: [
          {
            energyType: 'P+',
            resolutionMinutes: 60,
            firstStartUtc: '2025-01-14T22:00:00Z',
            lastStartUtc: '2025-01-14T23:00:00Z',
            readings: 2,
            missingSlots: 0,
            estimatedReadings: 1,
            totalKwh: 0.769,
          },
          {
            energyType: 'P-',
            resolutionMinutes: 60,
            firstStartUtc: '2025-01-14T22:00:00Z',
            lastStartUtc: '2025-01-14T22:00:00Z',
            readings: 1,
            missingSlots: 0,
            estimatedReadings: 0,
            totalKwh: 1.25,
          },
        ],
        permittedPowerKw: 18,
        permittedPowerVaried: false,
        removed: { columns: ['Objekto nr.'], reactiveRows: { 'Q+': 1, 'Q-': 0 }, fileName: true },
        fixes: [],
      },
    })
  })

  it('always gives payload.permittedPowerKw, null when the file has none', () => {
    const result = expectStatus(
      parseEsoFile(csv('2025-01-15T00:00:00+02:00;P+;Faktinis;1')),
      'parsed',
    )
    expect(result.payload).toHaveProperty('permittedPowerKw', null)
  })

  it('reports the fixes in order: encoding or mark, line ends, blank lines, duplicate rows', () => {
    const text = [
      HEADER,
      '',
      '2025-01-15T00:00:00+02:00;P+;Faktinis;1',
      '2025-01-15T00:00:00+02:00;P+;Faktinis;1',
    ].join('\r\n')
    const result = expectStatus(parseEsoFile(new TextEncoder().encode(text)), 'parsed')
    expect(result.summary.fixes).toEqual([
      { kind: 'byteOrderMark' },
      { kind: 'lineEndings' },
      { kind: 'blankLines', count: 1 },
      { kind: 'duplicateRows', count: 1 },
    ])
  })

  it('fails an error in the file even when a duplicate slot would raise a question', () => {
    const result = parseEsoFile(
      csv(
        '2025-01-15T00:00:00+02:00;P+;Faktinis;1',
        '2025-01-15T00:00:00+02:00;P+;Faktinis;2',
        '2025-01-15T01:00:00+02:00;P+;Faktinis;1,5',
      ),
    )
    expect(result).toEqual({
      status: 'failed',
      errors: [
        {
          kind: 'badKwh',
          count: 1,
          lines: [4],
          rows: [{ energyType: 'P+', localTime: '2025-01-15T01:00:00+02:00' }],
        },
      ],
    })
  })

  it('fails a series error even when a duplicate slot would raise a question', () => {
    const result = parseEsoFile(
      csv(
        '2025-01-15T00:00:00+02:00;P+;Faktinis;1',
        '2025-01-15T00:15:00+02:00;P+;Faktinis;1',
        '2025-01-15T00:15:00+02:00;P+;Faktinis;2',
        '2025-01-15T01:00:00+02:00;P+;Faktinis;1',
        '2025-01-15T02:00:00+02:00;P+;Faktinis;1',
      ),
    )
    expect(result).toEqual({
      status: 'failed',
      errors: [{ kind: 'mixedResolution', count: 1, lines: [5] }],
    })
  })

  it('asks a question for differing duplicates and parses once answered', () => {
    const bytes = csv(
      '2025-01-15T00:00:00+02:00;P+;Faktinis;1',
      '2025-01-15T00:00:00+02:00;P+;Faktinis;2',
    )
    expect([
      parseEsoFile(bytes).status,
      expectStatus(parseEsoFile(bytes, { duplicateSlots: 'later' }), 'parsed').payload.series[0]
        ?.values,
      expectStatus(parseEsoFile(bytes, { duplicateSlots: 'earlier' }), 'parsed').payload.series[0]
        ?.values,
    ]).toEqual(['questions', [2], [1]])
  })

  it('ignores an answer for a question the file does not raise', () => {
    const bytes = csv('2025-01-15T00:00:00+02:00;P+;Faktinis;1')
    expect(parseEsoFile(bytes, { duplicateSlots: 'earlier' })).toEqual(parseEsoFile(bytes))
  })

  it('fails a file with only a header as no readings on line 1', () => {
    expect(parseEsoFile(csv())).toEqual({
      status: 'failed',
      errors: [{ kind: 'noReadings', count: 1, lines: [1] }],
    })
  })

  it('fails a file of blank lines as empty', () => {
    expect(parseEsoFile(new TextEncoder().encode('\n\n'))).toEqual({
      status: 'failed',
      errors: [{ kind: 'empty', count: 1, lines: [] }],
    })
  })

  it('reports a header error without reading any row', () => {
    const bytes = new TextEncoder().encode('Name;Age\nx;y;z\n')
    expect(parseEsoFile(bytes)).toEqual({
      status: 'failed',
      errors: [{ kind: 'notEsoFile', count: 1, lines: [1] }],
    })
  })

  it('reports a mixed resolution once the rows are clean', () => {
    const result = parseEsoFile(
      csv(
        '2025-01-15T00:00:00+02:00;P+;Faktinis;1',
        '2025-01-15T00:15:00+02:00;P+;Faktinis;1',
        '2025-01-15T01:00:00+02:00;P+;Faktinis;1',
        '2025-01-15T02:00:00+02:00;P+;Faktinis;1',
      ),
    )
    expect(result).toEqual({
      status: 'failed',
      errors: [{ kind: 'mixedResolution', count: 1, lines: [4] }],
    })
  })
})
