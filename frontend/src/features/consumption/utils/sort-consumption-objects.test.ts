import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import sortConsumptionObjects from './sort-consumption-objects'

const object = (id: string, name: string) => ({ id, name, permittedPowerKw: null })
const namesIn = (items: { name: string }[]) => items.map((item) => item.name)

const creationOrder = [
  object('1', 'Namas 10'),
  object('2', 'Ysta'),
  object('3', 'Namas 2'),
  object('4', 'Jonas'),
  object('5', 'Ilgas'),
]

describe('sortConsumptionObjects', () => {
  it('sorts by the English collator with numbers by value', () => {
    expect(namesIn(sortConsumptionObjects(creationOrder, 'en'))).toEqual([
      'Ilgas',
      'Jonas',
      'Namas 2',
      'Namas 10',
      'Ysta',
    ])
  })

  it('sorts by the Lithuanian collator, where Y comes after I', () => {
    expect(namesIn(sortConsumptionObjects(creationOrder, 'lt'))).toEqual([
      'Ilgas',
      'Ysta',
      'Jonas',
      'Namas 2',
      'Namas 10',
    ])
  })

  it('puts Š after S and before T in Lithuanian', () => {
    const items = [object('1', 'Tvartas'), object('2', 'Šiltnamis'), object('3', 'Sodas')]
    expect(namesIn(sortConsumptionObjects(items, 'lt'))).toEqual(['Sodas', 'Šiltnamis', 'Tvartas'])
  })

  it('ignores letter case differences before the letters', () => {
    const items = [object('1', 'b'), object('2', 'A'), object('3', 'c')]
    expect(namesIn(sortConsumptionObjects(items, 'en'))).toEqual(['A', 'b', 'c'])
  })

  it('does not change the list it is given', () => {
    const input = [...creationOrder]
    sortConsumptionObjects(input, 'en')
    expect(input).toEqual(creationOrder)
  })

  it('returns an empty list for an empty list', () => {
    expect(sortConsumptionObjects([], 'en')).toEqual([])
  })

  it('keeps the creation order of names the collator treats as equal', () => {
    // Numeric collation reads "Meter 02" and "Meter 2" as the same number.
    const items = [object('a', 'Meter 2'), object('b', 'Meter 02'), object('c', 'Meter 1')]
    expect(sortConsumptionObjects(items, 'en').map((item) => item.id)).toEqual(['c', 'a', 'b'])
    const flipped = [object('b', 'Meter 02'), object('a', 'Meter 2'), object('c', 'Meter 1')]
    expect(sortConsumptionObjects(flipped, 'en').map((item) => item.id)).toEqual(['c', 'b', 'a'])
  })

  it('property: numbered names come out in numeric order', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.integer({ min: 0, max: 100000 })), (numbers) => {
        const items = numbers.map((n) => object(String(n), `Meter ${String(n)}`))
        const sorted = sortConsumptionObjects(items, 'en').map((item) => Number(item.id))
        expect(sorted).toEqual([...numbers].sort((a, b) => a - b))
      }),
    )
  })

  it('property: the order does not depend on the input order', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.stringMatching(/^[a-zA-Z]{1,8}$/), { maxLength: 12 }),
        fc.constantFrom('en', 'lt'),
        (names, language) => {
          const items = names.map((name) => object(name, name))
          const reversed = [...items].reverse()
          expect(sortConsumptionObjects(reversed, language)).toEqual(
            sortConsumptionObjects(items, language),
          )
        },
      ),
    )
  })

  it('property: nothing is lost or added', () => {
    fc.assert(
      fc.property(fc.array(fc.stringMatching(/^[a-z0-9 ]{0,8}$/), { maxLength: 12 }), (names) => {
        const items = names.map((name, index) => object(String(index), name))
        const sorted = sortConsumptionObjects(items, 'en')
        expect(sorted.map((item) => item.id).sort()).toEqual(items.map((item) => item.id).sort())
      }),
    )
  })
})
