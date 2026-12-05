import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import renderWithProviders from '@/testing/test-utils'
import type { ImportFailure } from '../hooks/use-import-flow'
import ImportError from './import-error'

const text = {
  en: {
    fileTitle: 'The file could not be imported',
    failedTitle: 'The import stopped',
    hint: 'Export “Valandiniai” (hourly or 15-minute) in Mano ESO and import that file.',
    newFile: 'New file',
    retry: 'Try again',
    cancel: 'Cancel',
    generic: 'Something went wrong. Try again.',
  },
  lt: {
    fileTitle: 'Failo importuoti nepavyko',
    failedTitle: 'Importavimas sustojo',
    hint: 'Mano ESO eksportuokite „Valandiniai“ (valandinius arba 15 minučių) duomenis ir importuokite tą failą.',
    newFile: 'Naujas failas',
    retry: 'Bandyti dar kartą',
    cancel: 'Atšaukti',
    generic: 'Kažkas nepavyko. Bandykite dar kartą.',
  },
} as const

describe.each(['en', 'lt'] as const)('ImportError in %s', (language) => {
  const t = text[language]
  const renderError = (failure: ImportFailure, onNewFile = vi.fn(), onRetry = vi.fn()) =>
    renderWithProviders(
      <MemoryRouter>
        <ImportError
          failure={failure}
          cancelPath="/consumption/x"
          onNewFile={onNewFile}
          onRetry={onRetry}
        />
      </MemoryRouter>,
      { language },
    )

  it('shows the Valandiniai hint when a daily export is one of several errors', () => {
    renderError({
      kind: 'parser',
      errors: [
        { kind: 'badKwh', count: 1, lines: [3] },
        { kind: 'dailyExport', count: 1, lines: [] },
      ],
    })

    expect(screen.getByText(t.hint)).toBeTruthy()
  })

  it('shows the hint for a monthly export among other errors', () => {
    renderError({
      kind: 'parser',
      errors: [
        { kind: 'monthlyExport', count: 1, lines: [] },
        { kind: 'badKwh', count: 1, lines: [3] },
      ],
    })

    expect(screen.getByText(t.hint)).toBeTruthy()
  })

  it('shows no hint for errors that are not about the export kind', () => {
    renderError({ kind: 'parser', errors: [{ kind: 'badKwh', count: 1, lines: [3] }] })

    expect(screen.queryByText(t.hint)).toBeNull()
  })

  it('takes the focus on its heading', () => {
    renderError({ kind: 'parser', errors: [{ kind: 'badKwh', count: 1, lines: [3] }] })

    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 2, name: t.fileTitle }),
    )
  })

  it('calls onNewFile after a parser failure and onRetry after a failed step, never both', async () => {
    const user = userEvent.setup()
    const onNewFile = vi.fn()
    const onRetry = vi.fn()
    const parser = renderError(
      { kind: 'parser', errors: [{ kind: 'noReadings', count: 1, lines: [] }] },
      onNewFile,
      onRetry,
    )
    await user.click(screen.getByRole('button', { name: t.newFile }))
    parser.unmount()
    renderError({ kind: 'retry', error: new Error('x'), retry: vi.fn() }, onNewFile, onRetry)
    await user.click(screen.getByRole('button', { name: t.retry }))

    expect([onNewFile.mock.calls.length, onRetry.mock.calls.length]).toEqual([1, 1])
    expect(screen.getByRole('heading', { level: 2, name: t.failedTitle })).toBeTruthy()
    expect(screen.getByText(t.generic)).toBeTruthy()
    expect(screen.getByRole('link', { name: t.cancel }).getAttribute('href')).toBe('/consumption/x')
  })
})
