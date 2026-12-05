import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import type { EsoImportPayload } from '../parser/types'
import buildImportBody from './build-import-body'

const payload: EsoImportPayload = {
  series: [
    {
      energyType: 'P+',
      resolutionMinutes: 60,
      startUtc: '2024-12-31T22:00:00Z',
      values: [0.5, null],
      estimated: [1],
    },
  ],
  permittedPowerKw: 11,
}

describe('buildImportBody', () => {
  it('builds the four fields of the request', () => {
    expect(buildImportBody(payload, 'fillMissing', true)).toEqual({
      series: [
        {
          energyType: 'P+',
          resolutionMinutes: 60,
          startUtc: '2024-12-31T22:00:00Z',
          values: [0.5, null],
          estimated: [1],
        },
      ],
      permittedPowerKw: 11,
      conflictPolicy: 'fillMissing',
      dryRun: true,
    })
  })

  it('keeps a missing permitted power as null', () => {
    expect(buildImportBody({ ...payload, permittedPowerKw: null }, 'overwrite', false)).toEqual({
      series: payload.series,
      permittedPowerKw: null,
      conflictPolicy: 'overwrite',
      dryRun: false,
    })
  })

  it('sends only the schema fields, whatever else the payload carries', () => {
    fc.assert(
      fc.property(
        fc.dictionary(fc.string(), fc.anything()),
        fc.double({ noNaN: true, noDefaultInfinity: true }),
        fc.constantFrom('overwrite' as const, 'fillMissing' as const),
        fc.boolean(),
        (extras, power, policy, dryRun) => {
          const withExtras = {
            ...extras,
            series: payload.series,
            permittedPowerKw: power,
          } as EsoImportPayload

          const body = buildImportBody(withExtras, policy, dryRun)

          expect(Object.keys(body).sort()).toEqual([
            'conflictPolicy',
            'dryRun',
            'permittedPowerKw',
            'series',
          ])
          expect(body.series).toBe(payload.series)
          expect(body.permittedPowerKw).toBe(power)
          expect(body.conflictPolicy).toBe(policy)
          expect(body.dryRun).toBe(dryRun)
        },
      ),
    )
  })
})
