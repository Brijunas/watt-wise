import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import stubMatchMedia from '@/testing/match-media'
import renderWithProviders from '@/testing/test-utils'
import { removedParsed } from '../parser/testing/import-fixtures'
import type { EsoSummary } from '../parser/types'
import RemovalNoticeDialog from './removal-notice-dialog'

const text = {
  en: {
    title: 'Some of the file stays out of the import',
    intro:
      'The file holds data Watt-Wise does not keep. It is read in your browser and none of it is sent.',
    columns: 'Columns left out: Objekto adresas, Vartotojo kodas',
    reactive: 'Reactive energy rows left out: Q+ 3, Q- 2',
    reactiveMinusOnly: 'Reactive energy rows left out: Q+ 0, Q- 1',
    reactivePlusOnly: 'Reactive energy rows left out: Q+ 4, Q- 0',
    fileName: "The file's name is not kept either.",
    continue: 'Continue',
    cancel: 'Cancel',
  },
  lt: {
    title: 'Dalis failo į importą nepateks',
    intro:
      'Faile yra duomenų, kurių Watt-Wise nesaugo. Failas skaitomas jūsų naršyklėje, o šių duomenų niekur nesiunčiame.',
    columns: 'Praleisti stulpeliai: Objekto adresas, Vartotojo kodas',
    reactive: 'Praleistos reaktyviosios energijos eilutės: Q+ 3, Q- 2',
    reactiveMinusOnly: 'Praleistos reaktyviosios energijos eilutės: Q+ 0, Q- 1',
    reactivePlusOnly: 'Praleistos reaktyviosios energijos eilutės: Q+ 4, Q- 0',
    fileName: 'Failo pavadinimas taip pat nesaugomas.',
    continue: 'Tęsti',
    cancel: 'Atšaukti',
  },
} as const

const removed = (change: Partial<EsoSummary['removed']>): EsoSummary => ({
  ...removedParsed.summary,
  fixes: [],
  removed: { ...removedParsed.summary.removed, ...change },
})

describe.each(['en', 'lt'] as const)('RemovalNoticeDialog in %s', (language) => {
  const t = text[language]
  const renderDialog = (summary: EsoSummary, onContinue = vi.fn(), onCancel = vi.fn()) => {
    stubMatchMedia({ width: 900 })
    renderWithProviders(
      <RemovalNoticeDialog
        summary={summary}
        circleRef={{ current: null }}
        onContinue={onContinue}
        onCancel={onCancel}
      />,
      { language },
    )
    return screen.getByRole('dialog', { name: t.title })
  }

  it('says what the notice is about, then lists the columns, the reactive rows and the file name', () => {
    const dialog = renderDialog(removed({}))

    expect(within(dialog).getByText(t.intro)).toBeTruthy()
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([t.columns, t.reactive, t.fileName])
  })

  it('leaves out the reactive line when only columns were removed', () => {
    const dialog = renderDialog(removed({ reactiveRows: { 'Q+': 0, 'Q-': 0 } }))

    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([t.columns, t.fileName])
  })

  it('leaves out the columns line when no column was removed', () => {
    const dialog = renderDialog(removed({ columns: [] }))

    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([t.reactive, t.fileName])
  })

  it('shows the reactive line for Q+ rows alone, with a zero for Q-', () => {
    const dialog = renderDialog(removed({ columns: [], reactiveRows: { 'Q+': 4, 'Q-': 0 } }))

    expect(within(dialog).getByText(t.reactivePlusOnly)).toBeTruthy()
  })

  it('shows the reactive line for Q- rows alone, with a zero for Q+', () => {
    const dialog = renderDialog(removed({ columns: [], reactiveRows: { 'Q+': 0, 'Q-': 1 } }))

    expect(within(dialog).getByText(t.reactiveMinusOnly)).toBeTruthy()
  })

  it('calls onContinue on Continue and onCancel on Cancel', async () => {
    const user = userEvent.setup()
    const onContinue = vi.fn()
    const onCancel = vi.fn()
    const dialog = renderDialog(removedParsed.summary, onContinue, onCancel)

    await user.click(within(dialog).getByRole('button', { name: t.continue }))
    expect([onContinue.mock.calls.length, onCancel.mock.calls.length]).toEqual([1, 0])
    await user.click(within(dialog).getByRole('button', { name: t.cancel }))

    expect([onContinue.mock.calls.length, onCancel.mock.calls.length]).toEqual([1, 1])
  })
})
