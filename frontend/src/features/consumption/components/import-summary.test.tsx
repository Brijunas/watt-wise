import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import renderWithProviders from '@/testing/test-utils'
import { cleanSummary, removedParsed } from '../parser/testing/import-fixtures'
import type { EsoSummary } from '../parser/types'
import ImportSummary from './import-summary'

const series = cleanSummary.series[0]

const withSeries = (...changes: Partial<EsoSummary['series'][number]>[]): EsoSummary => ({
  ...cleanSummary,
  series: changes.map((change) => ({ ...series, ...change }) as EsoSummary['series'][number]),
})

const text = {
  en: {
    title: 'What the file holds',
    plusLine: 'P+: Jan 1, 2025 to Jan 1, 2025, 2 readings',
    minusLine: 'P-: Dec 20, 2024 to Jan 5, 2025, 5 readings',
    resolutionOnly: 'every 60 min',
    missingOnly: 'every 60 min, 3 missing slots',
    estimatedOnly: 'every 60 min, 2 estimated readings',
    quarter: 'every 15 min',
    varied: 'The permitted power changes in the file; the latest value is used.',
    power: 'Permitted power: 11 kW',
    changes: 'Permitted power changes from 7.5 kW to 11 kW.',
    changed: 'Permitted power changed from 7.5 kW to 11 kW.',
    set: 'Permitted power is set to 11 kW.',
    wasSet: 'Permitted power was set to 11 kW.',
    fixes: 'Fixed automatically',
    lineEndings: 'Normalised the line endings.',
  },
  lt: {
    title: 'Kas yra faile',
    plusLine: 'P+: nuo 2025-01-01 iki 2025-01-01, 2 rodmenys',
    minusLine: 'P-: nuo 2024-12-20 iki 2025-01-05, 5 rodmenys',
    resolutionOnly: 'kas 60 min.',
    missingOnly: 'kas 60 min., trūksta 3 laiko tarpų',
    estimatedOnly: 'kas 60 min., 2 įvertinti rodmenys',
    quarter: 'kas 15 min.',
    varied: 'Leistinoji galia faile kinta; naudojama vėliausia reikšmė.',
    power: 'Leistinoji galia: 11 kW',
    changes: 'Leistinoji galia keisis iš 7,5 kW į 11 kW.',
    changed: 'Leistinoji galia pakeista iš 7,5 kW į 11 kW.',
    set: 'Leistinoji galia bus nustatyta: 11 kW.',
    wasSet: 'Leistinoji galia nustatyta: 11 kW.',
    fixes: 'Pataisyta automatiškai',
    lineEndings: 'Suvienodintos eilučių pabaigos.',
  },
} as const

describe.each(['en', 'lt'] as const)('ImportSummary in %s', (language) => {
  const t = text[language]
  const render = (
    summary: EsoSummary,
    props: { powerChange?: { fromKw: number | null; toKw: number }; done?: boolean } = {},
  ) =>
    renderWithProviders(
      <ImportSummary
        summary={summary}
        powerChange={props.powerChange ?? null}
        done={props.done ?? false}
      />,
      { language },
    )

  it('shows the heading, the series line, and only the resolution when nothing is missing or estimated', () => {
    render(withSeries({ missingSlots: 0, estimatedReadings: 0 }))

    expect(screen.getByRole('heading', { name: t.title })).toBeTruthy()
    expect(screen.getByText(t.plusLine)).toBeTruthy()
    expect(screen.getByText(t.resolutionOnly)).toBeTruthy()
  })

  it('adds the missing slots to the resolution', () => {
    render(withSeries({ missingSlots: 3, estimatedReadings: 0 }))

    expect(screen.getByText(t.missingOnly)).toBeTruthy()
  })

  it('adds the estimated readings to the resolution', () => {
    render(withSeries({ missingSlots: 0, estimatedReadings: 2 }))

    expect(screen.getByText(t.estimatedOnly)).toBeTruthy()
  })

  it('shows a 15-minute resolution as it is', () => {
    render(withSeries({ resolutionMinutes: 15, missingSlots: 0, estimatedReadings: 0 }))

    expect(screen.getByText(t.quarter)).toBeTruthy()
  })

  it('shows one line per series for a file with P+ and P-', () => {
    render(
      withSeries(
        { energyType: 'P+', missingSlots: 0, estimatedReadings: 0 },
        {
          energyType: 'P-',
          firstStartUtc: '2024-12-20T10:00:00Z',
          lastStartUtc: '2025-01-05T10:00:00Z',
          readings: 5,
          missingSlots: 0,
          estimatedReadings: 0,
        },
      ),
    )

    expect(screen.getByText(t.plusLine)).toBeTruthy()
    expect(screen.getByText(t.minusLine)).toBeTruthy()
    expect(screen.getAllByText(t.resolutionOnly)).toHaveLength(2)
  })

  it('shows the permitted power of the file, and not when the file has none', () => {
    const { unmount } = render(cleanSummary)
    expect(screen.getByText(t.power)).toBeTruthy()
    unmount()

    render({ ...cleanSummary, permittedPowerKw: null })

    expect(screen.queryByText(/Permitted power|Leistinoji galia/)).toBeNull()
  })

  it('says the permitted power varies only when it does', () => {
    const { unmount } = render({ ...cleanSummary, permittedPowerVaried: true })
    expect(screen.getByText(t.varied)).toBeTruthy()
    unmount()

    render(cleanSummary)

    expect(screen.queryByText(t.varied)).toBeNull()
  })

  // The tense table itself is pinned in use-power-change-text.test.tsx; this is the wiring.
  it('shows the power change it is given, in the past tense once done', () => {
    render(cleanSummary, { powerChange: { fromKw: 7.5, toKw: 11 }, done: true })

    expect(screen.getByText(t.changed)).toBeTruthy()
  })

  it('lists the fixes when nothing was removed, and leaves them to the removal notice otherwise', () => {
    const fixes = { ...cleanSummary, fixes: [{ kind: 'lineEndings' as const }] }
    const { unmount } = render(fixes)
    expect(screen.getByText(t.lineEndings)).toBeTruthy()
    unmount()

    render({ ...removedParsed.summary, fixes: [{ kind: 'lineEndings' }] })

    expect(screen.queryByText(t.lineEndings)).toBeNull()
    expect(screen.queryByText(t.fixes)).toBeNull()
  })
})
