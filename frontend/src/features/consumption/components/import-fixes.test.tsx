import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import renderWithProviders from '@/testing/test-utils'
import type { EsoFix } from '../parser/types'
import ImportFixes from './import-fixes'

const heading = { en: 'Fixed automatically', lt: 'Pataisyta automatiškai' } as const

const cases: Record<'en' | 'lt', [string, EsoFix, string][]> = {
  en: [
    [
      'windows-1257',
      { kind: 'encoding', from: 'windows-1257' },
      'Converted the text from windows-1257.',
    ],
    ['utf-16le', { kind: 'encoding', from: 'utf-16le' }, 'Converted the text from utf-16le.'],
    ['utf-16be', { kind: 'encoding', from: 'utf-16be' }, 'Converted the text from utf-16be.'],
    ['a byte order mark', { kind: 'byteOrderMark' }, "Corrected the file's byte order mark."],
    ['line endings', { kind: 'lineEndings' }, 'Normalised the line endings.'],
    ['1 blank line', { kind: 'blankLines', count: 1 }, 'Skipped 1 blank line.'],
    ['3 blank lines', { kind: 'blankLines', count: 3 }, 'Skipped 3 blank lines.'],
    ['1 duplicate row', { kind: 'duplicateRows', count: 1 }, 'Merged 1 identical duplicate row.'],
    ['4 duplicate rows', { kind: 'duplicateRows', count: 4 }, 'Merged 4 identical duplicate rows.'],
  ],
  lt: [
    [
      'windows-1257',
      { kind: 'encoding', from: 'windows-1257' },
      'Tekstas konvertuotas iš windows-1257.',
    ],
    ['utf-16le', { kind: 'encoding', from: 'utf-16le' }, 'Tekstas konvertuotas iš utf-16le.'],
    ['utf-16be', { kind: 'encoding', from: 'utf-16be' }, 'Tekstas konvertuotas iš utf-16be.'],
    ['a byte order mark', { kind: 'byteOrderMark' }, 'Pataisytas failo baitų tvarkos ženklas.'],
    ['line endings', { kind: 'lineEndings' }, 'Suvienodintos eilučių pabaigos.'],
    ['1 blank line', { kind: 'blankLines', count: 1 }, 'Praleista 1 tuščia eilutė.'],
    ['3 blank lines', { kind: 'blankLines', count: 3 }, 'Praleistos 3 tuščios eilutės.'],
    ['10 blank lines', { kind: 'blankLines', count: 10 }, 'Praleista 10 tuščių eilučių.'],
    [
      '1 duplicate row',
      { kind: 'duplicateRows', count: 1 },
      'Sujungta 1 identiška pasikartojanti eilutė.',
    ],
    [
      '4 duplicate rows',
      { kind: 'duplicateRows', count: 4 },
      'Sujungtos 4 identiškos pasikartojančios eilutės.',
    ],
    [
      '10 duplicate rows',
      { kind: 'duplicateRows', count: 10 },
      'Sujungta 10 identiškų pasikartojančių eilučių.',
    ],
  ],
}

describe.each(['en', 'lt'] as const)('ImportFixes in %s', (language) => {
  it.each(cases[language])('tells about %s', (_name, fix, text) => {
    renderWithProviders(<ImportFixes fixes={[fix]} />, { language })

    expect(screen.getByRole('heading', { level: 3, name: heading[language] })).toBeTruthy()
    expect(screen.getByRole('listitem').textContent).toBe(text)
  })

  it('lists several fixes, one line each', () => {
    renderWithProviders(
      <ImportFixes fixes={[{ kind: 'lineEndings' }, { kind: 'byteOrderMark' }]} />,
      { language },
    )

    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('shows nothing, not even the heading, for a clean file', () => {
    const { container } = renderWithProviders(<ImportFixes fixes={[]} />, { language })

    expect(screen.queryByRole('heading')).toBeNull()
    expect(container.textContent).toBe('')
  })
})
