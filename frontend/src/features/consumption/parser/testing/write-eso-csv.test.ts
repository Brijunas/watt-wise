// @vitest-environment node
import { describe, expect, it } from 'vitest'
import BYTE_ORDER_MARK from './byte-order-mark.ts'
import writeEsoCsv, { euVilniusOffsetMinutes, toVilniusText } from './write-eso-csv.ts'

describe('toVilniusText', () => {
  it.each([
    ['winter', Date.UTC(2025, 0, 15, 0, 0), '2025-01-15T02:00:00+02:00'],
    ['summer', Date.UTC(2025, 6, 15, 0, 0), '2025-07-15T03:00:00+03:00'],
    [
      'the minute before the 2025 spring change',
      Date.UTC(2025, 2, 30, 0, 59),
      '2025-03-30T02:59:00+02:00',
    ],
    ['the 2025 spring change', Date.UTC(2025, 2, 30, 1, 0), '2025-03-30T04:00:00+03:00'],
    [
      'the minute before the 2025 autumn change',
      Date.UTC(2025, 9, 26, 0, 59),
      '2025-10-26T03:59:00+03:00',
    ],
    ['the 2025 autumn change', Date.UTC(2025, 9, 26, 1, 0), '2025-10-26T03:00:00+02:00'],
    ['the 2024 spring change', Date.UTC(2024, 2, 31, 1, 0), '2024-03-31T04:00:00+03:00'],
    ['the 2024 autumn change', Date.UTC(2024, 9, 27, 1, 0), '2024-10-27T03:00:00+02:00'],
    ['the 2026 spring change', Date.UTC(2026, 2, 29, 1, 0), '2026-03-29T04:00:00+03:00'],
    ['the 2026 autumn change', Date.UTC(2026, 9, 25, 1, 0), '2026-10-25T03:00:00+02:00'],
  ])('writes %s', (_name, utcMs, text) => {
    expect(toVilniusText(utcMs)).toBe(text)
  })

  it('gives the offset in minutes', () => {
    expect([
      euVilniusOffsetMinutes(Date.UTC(2025, 0, 1)),
      euVilniusOffsetMinutes(Date.UTC(2025, 5, 1)),
    ]).toEqual([120, 180])
  })
})

describe('writeEsoCsv', () => {
  it('writes a BOM, the header, and a row per non-null value, with estimated flags and power', () => {
    const csv = writeEsoCsv(
      [
        {
          energyType: 'P+',
          resolutionMinutes: 60,
          startUtc: '2025-01-14T22:00:00Z',
          values: [0.269, null, 1.5],
          estimated: [2],
        },
        {
          energyType: 'P-',
          resolutionMinutes: 15,
          startUtc: '2025-07-02T21:00:00Z',
          values: [0.1, 0.25],
          estimated: [],
        },
      ],
      18.5,
    )
    expect(csv).toBe(
      `${BYTE_ORDER_MARK}"Data, valanda";"Energijos tipas";"Suvartojimas";"Kiekis, kWh";"Leistinoji galia, kW"\n` +
        '2025-01-15T00:00:00+02:00;P+;Faktinis;0.269;18.500\n' +
        '2025-01-15T02:00:00+02:00;P+;Prognozuotas;1.500;18.500\n' +
        '2025-07-03T00:00:00+03:00;P-;Faktinis;0.100;18.500\n' +
        '2025-07-03T00:15:00+03:00;P-;Faktinis;0.250;18.500\n',
    )
  })

  it('leaves the power column empty when there is no permitted power', () => {
    const csv = writeEsoCsv(
      [
        {
          energyType: 'P+',
          resolutionMinutes: 60,
          startUtc: '2025-01-14T22:00:00Z',
          values: [1],
          estimated: [],
        },
      ],
      null,
    )
    expect(csv.split('\n')[1]).toBe('2025-01-15T00:00:00+02:00;P+;Faktinis;1.000;')
  })
})
