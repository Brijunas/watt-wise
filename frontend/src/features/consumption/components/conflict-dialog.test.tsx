import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ImportReadingsResponse } from '@wattwise/api-client'
import { conflictDryRun } from '@/testing/consumption-import'
import stubMatchMedia from '@/testing/match-media'
import renderWithProviders from '@/testing/test-utils'
import { cleanSummary } from '../parser/testing/import-fixtures'
import type { EsoSummary } from '../parser/types'
import ConflictDialog from './conflict-dialog'

const text = {
  en: {
    title: 'Some stored readings differ from the file',
    group: 'For the differing readings',
    range: 'The file covers Dec 20, 2024 to Jan 10, 2025.',
    overwrite: 'Overwrite',
    fillMissing: 'Keep stored, fill missing',
    import: 'Import',
    cancel: 'Cancel',
    samples: 'Examples of differing readings',
  },
  lt: {
    title: 'Kai kurie išsaugoti rodmenys skiriasi nuo failo',
    group: 'Besiskiriantiems rodmenims',
    range: 'Failas apima laikotarpį nuo 2024-12-20 iki 2025-01-10.',
    overwrite: 'Perrašyti',
    fillMissing: 'Palikti išsaugotus, užpildyti trūkstamus',
    import: 'Importuoti',
    cancel: 'Atšaukti',
    samples: 'Besiskiriančių rodmenų pavyzdžiai',
  },
} as const

// P+ lists the later range first and P- the earlier one, so neither the first nor the last series
// alone gives the whole range.
const counts = {
  resolutionMinutes: 60,
  readings: 2,
  missingSlots: 0,
  estimatedReadings: 0,
  totalKwh: 1,
}
const twoSeries: EsoSummary = {
  ...cleanSummary,
  series: [
    {
      ...counts,
      energyType: 'P+',
      firstStartUtc: '2025-01-01T00:00:00Z',
      lastStartUtc: '2025-01-10T00:00:00Z',
    },
    {
      ...counts,
      energyType: 'P-',
      firstStartUtc: '2024-12-20T00:00:00Z',
      lastStartUtc: '2025-01-05T00:00:00Z',
    },
  ],
}

const decimals: ImportReadingsResponse = {
  ...conflictDryRun,
  samples: [
    {
      energyType: 'P+',
      startUtc: '2025-01-01T00:00:00Z',
      resolutionMinutes: 60,
      storedKwh: 0.12345,
      fileKwh: 2.34567,
      storedSource: 'imported',
    },
  ],
}

describe.each(['en', 'lt'] as const)('ConflictDialog in %s', (language) => {
  const t = text[language]
  const renderDialog = (
    summary: EsoSummary,
    result: ImportReadingsResponse,
    onImport = vi.fn(),
    onCancel = vi.fn(),
  ) => {
    stubMatchMedia({ width: 900 })
    renderWithProviders(
      <ConflictDialog
        summary={summary}
        result={result}
        circleRef={{ current: null }}
        onImport={onImport}
        onCancel={onCancel}
      />,
      { language },
    )
    return screen.getByRole('dialog', { name: t.title })
  }

  it('shows the range from the earliest start to the latest end over all series', () => {
    const dialog = renderDialog(twoSeries, conflictDryRun)

    expect(within(dialog).getByText(t.range)).toBeTruthy()
  })

  it('names the group of choices for assistive technology', () => {
    const dialog = renderDialog(twoSeries, conflictDryRun)

    const group = within(dialog).getByRole('radiogroup', { name: t.group })

    expect(
      within(group)
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('value')),
    ).toEqual(['overwrite', 'fillMissing'])
  })

  it('puts the choice before the examples', () => {
    const dialog = renderDialog(twoSeries, conflictDryRun)

    const group = within(dialog).getByRole('radiogroup', { name: t.group })
    const examples = within(dialog).getByRole('region', { name: t.samples })

    expect(group.compareDocumentPosition(examples) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('names the examples table by its caption, which sits above the rows', () => {
    const dialog = renderDialog(twoSeries, conflictDryRun)

    const table = within(dialog).getByRole('table', { name: t.samples })

    const caption = table.querySelector('caption')

    expect([
      caption?.textContent,
      caption ? getComputedStyle(caption).captionSide : undefined,
    ]).toEqual([t.samples, 'top'])
  })

  it('shows kWh values with at most 3 decimals', () => {
    const dialog = renderDialog(twoSeries, decimals)

    const region = within(dialog).getByRole('region', { name: t.samples })
    const cells = within(region)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)

    expect([cells[2], cells[3]]).toEqual(
      language === 'en' ? ['0.123', '2.346'] : ['0,123', '2,346'],
    )
  })

  it('hands the chosen policy to onImport and calls onCancel on Cancel', async () => {
    const user = userEvent.setup()
    const onImport = vi.fn()
    const onCancel = vi.fn()
    const dialog = renderDialog(twoSeries, conflictDryRun, onImport, onCancel)

    await user.click(within(dialog).getByRole('radio', { name: t.fillMissing }))
    await user.click(within(dialog).getByRole('button', { name: t.import }))
    await user.click(within(dialog).getByRole('button', { name: t.cancel }))

    expect(onImport.mock.calls).toEqual([['fillMissing']])
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('shows no range for a summary without series', () => {
    const dialog = renderDialog({ ...cleanSummary, series: [] }, conflictDryRun)

    expect(within(dialog).queryByText(/The file covers|Failas apima/)).toBeNull()
  })
})
