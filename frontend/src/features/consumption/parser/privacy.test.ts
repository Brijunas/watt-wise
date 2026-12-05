// @vitest-environment node
import { describe, expect, it } from 'vitest'
import parseEsoFile from './parse-eso-file.ts'
import expectStatus from './testing/expect-status.ts'
import readEsoFixture from './testing/read-eso-fixture.ts'

// One marker per identity column of corpus/privacy-identity.csv; each holds letters, so it can't
// be mistaken for a number or a date.
const MARKERS = [
  'VKODASQZX', // Vartotojo kodas
  'OBJNRQZX', // Objekto nr.
  'ASMKODQZX', // Asmens / įmonės kodas
  'Zebulonas', // Asmens vardas pavardė (first name)
  'Qzxwerty', // Asmens vardas pavardė (surname)
  'OBJPAVQZX', // Objekto pavadinimas
  'OBJTIPQZX', // Objekto tipas
  'Qzxplunge', // Objekto adresas
  'VISOQZX', // Viso skaitiklių
  'SKNRQZX', // Skaitiklio nr.
]

const file = new TextDecoder().decode(readEsoFixture('corpus/privacy-identity.csv'))
const encode = (text: string) => new TextEncoder().encode(text)
const leaked = (value: unknown) => {
  const json = JSON.stringify(value)
  return MARKERS.filter((marker) => json.includes(marker))
}

// The same file with a second row for 00:00 whose kWh differs (a duplicate slot), and with a comma kWh.
const duplicateWithOtherKwh = `${file}${(file.split('\n')[1] ?? '').replace('"0.269"', '"0.999"')}\n`
const badKwhVariant = file.replace('"0.226"', '"0,226"')

describe('privacy', () => {
  it('has every marker in the fixture, so the checks below are not vacuous', () => {
    expect(MARKERS.filter((marker) => !file.includes(marker))).toEqual([])
  })

  it('keeps every identity value out of the import payload', () => {
    const result = expectStatus(parseEsoFile(encode(file)), 'parsed')
    expect(leaked(result.payload)).toEqual([])
  })

  it('keeps every identity value out of the summary', () => {
    const result = expectStatus(parseEsoFile(encode(file)), 'parsed')
    expect(leaked(result.summary)).toEqual([])
  })

  it('keeps every identity value out of a question', () => {
    const result = expectStatus(parseEsoFile(encode(duplicateWithOtherKwh)), 'questions')
    expect(leaked(result)).toEqual([])
  })

  it('keeps every identity value out of an error result', () => {
    const result = expectStatus(parseEsoFile(encode(badKwhVariant)), 'failed')
    expect(leaked(result)).toEqual([])
  })

  it('still reports the bad kWh row of that variant by type and time only', () => {
    const result = expectStatus(parseEsoFile(encode(badKwhVariant)), 'failed')
    expect(result.errors).toEqual([
      {
        kind: 'badKwh',
        count: 1,
        lines: [3],
        rows: [{ energyType: 'P+', localTime: '2025-01-15T01:00:00+02:00' }],
      },
    ])
  })

  it('names no column of a file that repeats one with identity-like names', () => {
    const repeated = file
      .replace('"Objekto tipas"', '"VKODASQZX"')
      .replace('"Objekto adresas"', '"VKODASQZX"')
    expect(leaked(parseEsoFile(encode(repeated)))).toEqual([])
  })
})
