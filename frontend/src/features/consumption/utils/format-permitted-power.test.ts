import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import formatPermittedPower from './format-permitted-power'

// The literals are what ICU gives Node's `Intl` for "en" and "lt" (the Lithuanian thousands
// separator is a no-break space, U+00A0): they depend on it.
describe('formatPermittedPower', () => {
  it.each([
    [7.5, 'en', '7.5'],
    [7.5, 'lt', '7,5'],
    [11, 'en', '11'],
    [11, 'lt', '11'],
    [1234.5678, 'en', '1,234.568'],
    [1234.5678, 'lt', '1 234,568'],
    [0.001, 'en', '0.001'],
    // characterization: format-permitted-power.ts:4 (maximumFractionDigits 3 rounds 0.0004 to 0)
    [0.0004, 'en', '0'],
    [999999999.999, 'en', '999,999,999.999'],
  ] as const)('formats %s in %s as %j', (value, language, expected) => {
    expect(formatPermittedPower(value, language)).toBe(expected)
  })

  it.each([
    [7.5, 'en', '7.5'],
    [7.5, 'lt', '7,5'],
    [1234.5678, 'en', '1234.568'],
    [1234.5678, 'lt', '1234,568'],
    [1000, 'lt', '1000'],
  ] as const)('formats %s in %s without grouping as %j', (value, language, expected) => {
    expect(formatPermittedPower(value, language, false)).toBe(expected)
  })

  it('property: a power with up to 3 decimals keeps every digit in English', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999999999999 }), (thousandths) => {
        const text = formatPermittedPower(thousandths / 1000, 'en').replaceAll(',', '')
        expect(Number(text)).toBe(thousandths / 1000)
      }),
    )
  })

  it('property: Lithuanian uses a comma and never a dot', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999999999999 }), (thousandths) => {
        expect(formatPermittedPower(thousandths / 1000, 'lt')).not.toContain('.')
      }),
    )
  })
})
