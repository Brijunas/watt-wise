import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  consumptionObjectSchema,
  nameMaxLength,
  parsePermittedPower,
  toPermittedPowerKw,
} from './consumption-object-schema'

const parse = (name: string, permittedPowerKw = '') =>
  consumptionObjectSchema.safeParse({ name, permittedPowerKw })

const messagesOf = (name: string, permittedPowerKw = '') => {
  const result = parse(name, permittedPowerKw)
  return result.success ? [] : result.error.issues.map((issue) => issue.message)
}

describe('parsePermittedPower', () => {
  it.each([
    ['', null],
    ['7', 7],
    ['7.5', 7.5],
    ['7,5', 7.5],
    ['0.001', 0.001],
    ['0,001', 0.001],
    ['1234.567', 1234.567],
    ['999999999', 999999999],
    ['999999999.999', 999999999.999],
    ['007', 7],
    ['7.50', 7.5],
    ['7.5000', 7.5],
    ['1,2300', 1.23],
    ['7.50000', 7.5],
    ['1,200000', 1.2],
    ['0.5000000', 0.5],
  ])('accepts %j as %j', (text, value) => {
    expect(parsePermittedPower(text)).toEqual({ value })
  })

  it.each(['0', '0.0', '0,000', '000', '0.0000'])('rejects %j as not greater than 0', (text) => {
    expect(parsePermittedPower(text)).toEqual({ message: 'positive' })
  })

  it.each(['1.2345', '1,2345', '0.0001', '5.1234567', '1.00005'])(
    'rejects %j for its decimals',
    (text) => {
      expect(parsePermittedPower(text)).toEqual({ message: 'maxDecimals|{"count":3}' })
    },
  )

  it.each([
    'abc',
    '-1',
    '+1',
    '1e3',
    '.5',
    ',5',
    '5.',
    '5,',
    '1,2,3',
    '1.2.3',
    `1${String.fromCodePoint(0x20)}000`,
    '1000000000',
    '1234567890,5',
    `1${String.fromCodePoint(0xa0)}000`,
    '١٢٣',
  ])('rejects %j as no number', (text) => {
    expect(parsePermittedPower(text)).toEqual({ message: 'number' })
  })

  it('property: a comma and a dot give the same number', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 999999999 }),
        fc.integer({ min: 1, max: 999 }),
        (whole, fraction) => {
          const wholeText = String(whole)
          const digits = String(fraction).padStart(3, '0')
          const withDot = parsePermittedPower(`${wholeText}.${digits}`)
          const withComma = parsePermittedPower(`${wholeText},${digits}`)
          expect(withComma).toEqual(withDot)
          expect(withDot).toEqual({ value: Number(`${wholeText}.${digits}`) })
        },
      ),
    )
  })

  it('property: trailing zeros after the decimals change nothing', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 999999999 }),
        fc.integer({ min: 0, max: 999 }),
        fc.integer({ min: 0, max: 8 }),
        fc.constantFrom('.', ','),
        (whole, fraction, zeros, separator) => {
          const base = `${String(whole)}${separator}${String(fraction).padStart(3, '0')}`
          expect(parsePermittedPower(`${base}${'0'.repeat(zeros)}`)).toEqual(
            parsePermittedPower(base),
          )
        },
      ),
    )
  })

  it('property: a whole number of up to 9 digits above 0 is kept exactly', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999999999 }), (whole) => {
        expect(parsePermittedPower(String(whole))).toEqual({ value: whole })
      }),
    )
  })

  it('property: 10 or more whole digits are never a number', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[1-9][0-9]{9,14}$/), (text) => {
        expect(parsePermittedPower(text)).toEqual({ message: 'number' })
      }),
    )
  })

  it('property: more than 3 decimals are rejected for their decimals', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[1-9][0-9]{0,8}$/),
        fc.stringMatching(/^[0-9]{3,9}[1-9]$/),
        fc.constantFrom('.', ','),
        (whole, decimals, separator) => {
          expect(parsePermittedPower(`${whole}${separator}${decimals}`)).toEqual({
            message: 'maxDecimals|{"count":3}',
          })
        },
      ),
    )
  })

  it('property: text with a character other than digits and one separator is never a number', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[0-9]{0,4}$/),
        fc.constantFrom('a', '-', ' ', '+', 'e', ';', '/'),
        fc.stringMatching(/^[0-9]{0,4}$/),
        (before, bad, after) => {
          expect(parsePermittedPower(`${before}${bad}${after}`)).toEqual({ message: 'number' })
        },
      ),
    )
  })
})

describe('toPermittedPowerKw', () => {
  it.each([
    ['', null],
    ['7,5', 7.5],
    ['7.5', 7.5],
    ['12', 12],
  ])('sends %j as %j', (text, expected) => {
    expect(toPermittedPowerKw(text)).toBe(expected)
  })

  it('sends no power for a text the schema rejects', () => {
    expect(toPermittedPowerKw('abc')).toBeNull()
  })
})

describe('consumptionObjectSchema', () => {
  it('trims the name', () => {
    expect(parse('  Namas  ').data).toEqual({ name: 'Namas', permittedPowerKw: '' })
  })

  it('trims the power text', () => {
    expect(parse('Namas', ' 7,5 ').data).toEqual({ name: 'Namas', permittedPowerKw: '7,5' })
  })

  it('accepts an empty power', () => {
    expect(parse('Namas', '').success).toBe(true)
  })

  it('accepts a whitespace-only power as empty', () => {
    expect(parse('Namas', '   ').data).toEqual({ name: 'Namas', permittedPowerKw: '' })
  })

  it.each(['', '   ', '\t'])('rejects the name %j as required', (name) => {
    expect(messagesOf(name)).toEqual(['required'])
  })

  it('accepts a name of exactly 60 characters', () => {
    expect(nameMaxLength).toBe(60)
    expect(parse('a'.repeat(60)).success).toBe(true)
  })

  it('rejects a name of 61 characters with the limit', () => {
    expect(messagesOf('a'.repeat(61))).toEqual(['tooLong|{"count":60}'])
  })

  it('counts the trimmed name: 60 characters between spaces pass', () => {
    expect(parse(`  ${'a'.repeat(60)}  `).success).toBe(true)
  })

  it('counts UTF-16 code units like the server: 30 surrogate pairs pass', () => {
    expect(parse('😀'.repeat(30)).success).toBe(true)
  })

  it('counts UTF-16 code units like the server: 31 surrogate pairs fail', () => {
    expect(messagesOf('😀'.repeat(31))).toEqual(['tooLong|{"count":60}'])
  })

  it('counts a Lithuanian letter as one unit', () => {
    expect(parse('Ž'.repeat(60)).success).toBe(true)
  })

  it('reports the power message with the name valid', () => {
    expect(messagesOf('Namas', '0')).toEqual(['positive'])
  })

  it('reports name and power problems together', () => {
    expect(messagesOf('', 'x')).toEqual(['required', 'number'])
  })

  it('property: a name of 1 to 60 letters between spaces is accepted, trimmed', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-zA-ZąčęėįšųūžĄČĘĖĮŠŲŪŽ0-9]{1,60}$/),
        fc.stringMatching(/^ {0,5}$/),
        fc.stringMatching(/^ {0,5}$/),
        (core, left, right) => {
          expect(parse(`${left}${core}${right}`).data?.name).toBe(core)
        },
      ),
    )
  })

  it('property: a name of 61 or more letters is always too long', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z]{61,120}$/), (name) => {
        expect(messagesOf(name)).toEqual(['tooLong|{"count":60}'])
      }),
    )
  })

  it('property: a name of only spaces is always required', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^ {0,100}$/), (name) => {
        expect(messagesOf(name)).toEqual(['required'])
      }),
    )
  })
})
