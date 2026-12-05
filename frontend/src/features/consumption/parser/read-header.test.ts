// @vitest-environment node
import { describe, expect, it } from 'vitest'
import readHeader from './read-header.ts'

const header = (fields: string[], line = 1) => readHeader({ line, fields, malformed: false })
const required = ['Data, valanda', 'Energijos tipas', 'Suvartojimas', 'Kiekis, kWh']

describe('readHeader', () => {
  it('finds the four required columns by their index', () => {
    expect(header(required)).toStrictEqual({
      ok: true,
      columns: { fieldCount: 4, start: 0, energyType: 1, quality: 2, kwh: 3, permittedPower: -1 },
      removedColumns: [],
    })
  })

  it('finds them in any order', () => {
    const result = header(['Kiekis, kWh', 'Suvartojimas', 'Energijos tipas', 'Data, valanda'])
    expect(result).toMatchObject({
      columns: { fieldCount: 4, start: 3, energyType: 2, quality: 1, kwh: 0, permittedPower: -1 },
    })
  })

  it('finds the optional permitted power column', () => {
    const result = header([...required, 'Leistinoji galia, kW'])
    expect(result).toMatchObject({
      columns: { fieldCount: 5, permittedPower: 4 },
      removedColumns: [],
    })
  })

  it('matches names after trimming and lists the other names as the file wrote them', () => {
    const result = header([
      ' Data, valanda ',
      'Energijos tipas',
      'Suvartojimas',
      'Kiekis, kWh',
      ' Objekto nr. ',
      'Foo',
    ])
    expect(result).toMatchObject({
      columns: { start: 0, fieldCount: 6 },
      removedColumns: [' Objekto nr. ', 'Foo'],
    })
  })

  it('names a monthly export by its period column, on the header line', () => {
    expect(header(['Priskaitymo periodas', 'Kiekis, kWh'], 4)).toEqual({
      ok: false,
      errors: [{ kind: 'monthlyExport', count: 1, lines: [4] }],
    })
  })

  it('names a daily export by its product kind column', () => {
    expect(header([...required, 'Produkto rūšis'])).toEqual({
      ok: false,
      errors: [{ kind: 'dailyExport', count: 1, lines: [1] }],
    })
  })

  it('calls a file with both marker columns monthly', () => {
    expect(header(['Produkto rūšis', 'Priskaitymo periodas'])).toEqual({
      ok: false,
      errors: [{ kind: 'monthlyExport', count: 1, lines: [1] }],
    })
  })

  it('says a file with none of the required columns is not an ESO file', () => {
    expect(header(['Name', 'Age'])).toStrictEqual({
      ok: false,
      errors: [{ kind: 'notEsoFile', count: 1, lines: [1] }],
    })
  })

  it('does not take the permitted power column alone for an ESO file', () => {
    expect(header(['Leistinoji galia, kW'])).toMatchObject({ errors: [{ kind: 'notEsoFile' }] })
  })

  it('lists the missing required columns in their fixed order', () => {
    expect(header(['Kiekis, kWh'])).toEqual({
      ok: false,
      errors: [
        {
          kind: 'missingColumns',
          count: 1,
          lines: [1],
          columns: ['Data, valanda', 'Energijos tipas', 'Suvartojimas'],
        },
      ],
    })
  })

  it('names a repeated required column', () => {
    expect(header([...required, 'Kiekis, kWh'], 2)).toEqual({
      ok: false,
      errors: [{ kind: 'duplicateColumns', count: 1, lines: [2], columns: ['Kiekis, kWh'] }],
    })
  })

  it('catches a repeat that differs only by spaces', () => {
    expect(header([...required, ' Kiekis, kWh'])).toMatchObject({
      errors: [{ kind: 'duplicateColumns', columns: ['Kiekis, kWh'] }],
    })
  })

  it('names a repeated known export column', () => {
    expect(header([...required, 'Objekto nr.', 'Objekto nr.'])).toMatchObject({
      errors: [{ kind: 'duplicateColumns', columns: ['Objekto nr.'] }],
    })
  })

  it('does not name a repeated unknown column', () => {
    expect(header([...required, 'Stray', 'Stray'])).toEqual({
      ok: false,
      errors: [{ kind: 'duplicateColumns', count: 1, lines: [1], columns: [] }],
    })
  })

  it('reports missing columns before repeated ones', () => {
    expect(header(['Kiekis, kWh', 'Kiekis, kWh']).ok).toBe(false)
    expect(header(['Kiekis, kWh', 'Kiekis, kWh'])).toMatchObject({
      errors: [{ kind: 'missingColumns' }, { kind: 'duplicateColumns', columns: ['Kiekis, kWh'] }],
    })
  })

  it('fails a header with a broken quote as a malformed row', () => {
    expect(readHeader({ line: 1, fields: required, malformed: true })).toEqual({
      ok: false,
      errors: [{ kind: 'malformedRow', count: 1, lines: [1] }],
    })
  })
})
