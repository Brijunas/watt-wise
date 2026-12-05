import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { createGate, problemResponse } from '@wattwise/core/testing'
import parseEsoFileInWorker from '@/features/consumption/parser/parse-eso-file-in-worker'
import {
  cleanParsed,
  duplicateResult,
  failedResult,
} from '@/features/consumption/parser/testing/import-fixtures'
import { consumptionText, installConsumptionApi } from '@/testing/consumption'
import {
  cleanDryRun,
  committed,
  conflictDryRun,
  esoFile,
  findProgress,
  importText,
  installImportsApi,
  pickFile,
  renderImport,
} from '@/testing/consumption-import'
import { namas2Id } from '@/testing/mocks/handlers/consumption-objects'
import { routes } from '../router'

vi.mock('@/features/consumption/parser/parse-eso-file-in-worker', () => ({ default: vi.fn() }))

const parse = vi.mocked(parseEsoFileInWorker)

beforeEach(() => {
  parse.mockReset()
})

const languages = ['en', 'lt'] as const

const status = () => screen.getByRole('status')

// What the parser's error groups read like, written out by hand per language.
const parserTexts = {
  en: {
    badKwh: "Some rows have a kWh value that can't be read.",
    badKwhFound: 'Found 2 times. Lines: 3, 5',
    rows: 'Rows:',
    row: 'P+, 2025-01-01 00:00',
    missing: 'Columns are missing.',
    missingFound: 'Found 1 time. Lines: 1 Columns: Energijos tipas, Kiekis',
    daily: 'This is a daily export (Dieniniai), which has no hourly readings.',
    monthly: 'This is a monthly export (Suminiai), which has no hourly readings.',
    foundOnce: 'Found 1 time.',
  },
  lt: {
    badKwh: 'Kai kuriose eilutėse kWh reikšmės perskaityti nepavyksta.',
    badKwhFound: 'Rasta 2 kartus. Eilutės: 3, 5',
    rows: 'Eilutės:',
    row: 'P+, 2025-01-01 00:00',
    missing: 'Trūksta stulpelių.',
    missingFound: 'Rasta 1 kartą. Eilutės: 1 Stulpeliai: Energijos tipas, Kiekis',
    daily: 'Tai paros eksportas (Dieniniai), kuriame nėra valandinių rodmenų.',
    monthly: 'Tai mėnesio eksportas (Suminiai), kuriame nėra valandinių rodmenų.',
    foundOnce: 'Rasta 1 kartą.',
  },
} as const

const badKwhGroups = [
  {
    kind: 'badKwh' as const,
    count: 2,
    lines: [3, 5],
    rows: [{ energyType: 'P+' as const, localTime: '2025-01-01 00:00' }],
  },
  {
    kind: 'missingColumns' as const,
    count: 1,
    lines: [1],
    columns: ['Energijos tipas', 'Kiekis'],
  },
]

describe.each(languages)('Import failures in %s', (language) => {
  const t = importText[language]
  const c = consumptionText[language]
  const p = parserTexts[language]
  const render = (options?: Parameters<typeof renderImport>[2]) =>
    renderImport(routes, language, options)

  const errorHeading = (name: string) => screen.findByRole('heading', { level: 2, name })

  describe('a file the parser refuses', () => {
    it('lists each kind once with its count, lines, columns and rows, and focuses the heading', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const api = installImportsApi(namas2Id)
      parse.mockResolvedValue(failedResult(badKwhGroups))
      render()

      await pickFile(user, language)

      const heading = await errorHeading(t.fileErrorTitle)
      await waitFor(() => {
        expect(document.activeElement).toBe(heading)
      })
      expect(screen.getByText(p.badKwh)).toBeTruthy()
      expect(screen.getByText(p.badKwhFound)).toBeTruthy()
      expect(screen.getByText(p.rows)).toBeTruthy()
      expect(screen.getByText(p.row)).toBeTruthy()
      expect(screen.getByText(p.missing)).toBeTruthy()
      expect(screen.getByText(p.missingFound)).toBeTruthy()
      expect(screen.queryByText(t.exportHint)).toBeNull()
      expect(api.requests).toEqual([])
    })

    it('stops the circle and offers New file and a Cancel link to the object', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockResolvedValue(failedResult(badKwhGroups))
      render()

      await pickFile(user, language)
      await errorHeading(t.fileErrorTitle)

      const circle = await findProgress(language)
      expect(circle.getAttribute('aria-valuetext')).toBe(t.stopped)
      expect(circle.getAttribute('aria-valuenow')).toBe('0')
      expect(screen.getByRole('button', { name: t.newFile })).toBeTruthy()
      expect(screen.queryByRole('button', { name: t.retry })).toBeNull()
      expect(screen.getByRole('link', { name: t.errorCancel }).getAttribute('href')).toBe(
        `/consumption/${namas2Id}`,
      )
      expect(screen.queryByRole('button', { name: t.choose })).toBeNull()
      expect(status().textContent).toBe('')
    })

    it.each([
      ['a daily export', 'dailyExport', 'daily'],
      ['a monthly export', 'monthlyExport', 'monthly'],
    ] as const)('says how to export "Valandiniai" for %s', async (_name, kind, key) => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockResolvedValue(failedResult([{ kind, count: 1, lines: [] }]))
      render()

      await pickFile(user, language)
      await errorHeading(t.fileErrorTitle)

      expect(screen.getByText(p[key])).toBeTruthy()
      expect(screen.getByText(p.foundOnce)).toBeTruthy()
      expect(screen.getByText(t.exportHint)).toBeTruthy()
    })

    it('goes back to idle on a double click on New file, without an error', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockResolvedValueOnce(failedResult(badKwhGroups))
      render()
      await pickFile(user, language, esoFile('first.csv'))
      await errorHeading(t.fileErrorTitle)

      await user.dblClick(screen.getByRole('button', { name: t.newFile }))

      const choose = await screen.findByRole('button', { name: t.choose })
      await waitFor(() => {
        expect(document.activeElement).toBe(choose)
      })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
      expect((await findProgress(language)).getAttribute('aria-valuetext')).toBe(t.idle)
    })

    it('goes back to idle with New file, focuses Choose file and takes another file', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id)
      parse.mockResolvedValueOnce(failedResult(badKwhGroups)).mockResolvedValueOnce(cleanParsed)
      render()
      await pickFile(user, language, esoFile('first.csv'))
      await errorHeading(t.fileErrorTitle)

      await user.click(screen.getByRole('button', { name: t.newFile }))

      const choose = await screen.findByRole('button', { name: t.choose })
      await waitFor(() => {
        expect(document.activeElement).toBe(choose)
      })
      expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
      expect((await findProgress(language)).getAttribute('aria-valuetext')).toBe(t.idle)
      const second = esoFile('second.csv')
      await user.upload(screen.getByLabelText(t.fileInput), second)
      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(parse).toHaveBeenLastCalledWith(second, undefined)
    })

    it('leaves with Cancel: the object page, its heading focused and no notice', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockResolvedValue(failedResult(badKwhGroups))
      const { router } = render()
      await pickFile(user, language)
      await errorHeading(t.fileErrorTitle)

      await user.click(screen.getByRole('link', { name: t.errorCancel }))

      const heading = await screen.findByRole('heading', { level: 1, name: 'Namas 2' })
      expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
      await waitFor(() => {
        expect(document.activeElement).toBe(heading)
      })
      expect(status().textContent).toBe('')
    })
  })

  describe('a worker that fails', () => {
    it('says the import stopped with the generic text and has no New file', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockRejectedValue(new Error('worker crashed'))
      render()

      await pickFile(user, language)

      const heading = await errorHeading(t.failedTitle)
      await waitFor(() => {
        expect(document.activeElement).toBe(heading)
      })
      expect(
        screen.getByText(
          language === 'en'
            ? 'Something went wrong. Try again.'
            : 'Kažkas nepavyko. Bandykite dar kartą.',
        ),
      ).toBeTruthy()
      expect(screen.getByRole('button', { name: t.retry })).toBeTruthy()
      expect(screen.queryByRole('button', { name: t.newFile })).toBeNull()
      expect((await findProgress(language)).getAttribute('aria-valuetext')).toBe(t.stopped)
    })

    it('tries the same file again, with the focus back on the circle', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id)
      const gate = createGate()
      parse.mockRejectedValueOnce(new Error('worker crashed')).mockImplementationOnce(async () => {
        await gate.wait
        return cleanParsed
      })
      render()
      const file = await pickFile(user, language)
      await errorHeading(t.failedTitle)

      await user.click(screen.getByRole('button', { name: t.retry }))

      const circle = await findProgress(language)
      await waitFor(() => {
        expect(document.activeElement).toBe(circle)
      })
      expect(screen.queryByRole('heading', { level: 2, name: t.failedTitle })).toBeNull()
      gate.open()
      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(parse).toHaveBeenCalledTimes(2)
      expect(parse).toHaveBeenLastCalledWith(file, undefined)
    })

    it('keeps the duplicate answer when it tries again', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id)
      parse
        .mockResolvedValueOnce(duplicateResult)
        .mockRejectedValueOnce(new Error('worker crashed'))
        .mockResolvedValueOnce(cleanParsed)
      render()
      const file = await pickFile(user, language)
      const dialog = await screen.findByRole('dialog', { name: t.duplicateTitle })
      await user.click(screen.getByRole('radio', { name: t.earlier }))
      await user.click(screen.getByRole('button', { name: t.continue }))
      await errorHeading(t.failedTitle)
      expect(dialog.isConnected).toBe(false)

      await user.click(screen.getByRole('button', { name: t.retry }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(parse).toHaveBeenNthCalledWith(2, file, { duplicateSlots: 'earlier' })
      expect(parse).toHaveBeenNthCalledWith(3, file, { duplicateSlots: 'earlier' })
    })
  })

  describe('an Api that fails', () => {
    it.each([
      [
        'a server error',
        () => problemResponse({ status: 500, code: 'General.Unexpected' }),
        c.unexpected,
      ],
      [
        'a missing object',
        () => problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' }),
        c.gone,
      ],
      [
        'a validation error',
        () => problemResponse({ status: 400, code: 'Validation.Failed' }),
        c.validationFailed,
      ],
      ['a network error', () => HttpResponse.error(), c.network],
    ])(
      'shows %s on the dry run, with the circle stopped at step 3',
      async (_name, answer, text) => {
        const user = userEvent.setup()
        installConsumptionApi()
        const api = installImportsApi(namas2Id, { dryRun: answer })
        parse.mockResolvedValue(cleanParsed)
        render()

        await pickFile(user, language)

        const heading = await errorHeading(t.failedTitle)
        await waitFor(() => {
          expect(document.activeElement).toBe(heading)
        })
        expect(screen.getByText(text)).toBeTruthy()
        const circle = await findProgress(language)
        expect(circle.getAttribute('aria-valuetext')).toBe(t.stopped)
        expect(circle.getAttribute('aria-valuenow')).toBe('2')
        expect(screen.queryByRole('heading', { name: t.summaryTitle })).toBeNull()
        expect(api.requests.map((request) => request.body.dryRun)).toEqual([true])
      },
    )

    it('runs the dry run again on Try again, without reading the file again', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      let calls = 0
      const api = installImportsApi(namas2Id, {
        dryRun: () => {
          calls += 1
          return calls === 1
            ? problemResponse({ status: 500, code: 'General.Unexpected' })
            : HttpResponse.json(cleanDryRun)
        },
      })
      parse.mockResolvedValue(cleanParsed)
      render()
      await pickFile(user, language)
      await errorHeading(t.failedTitle)

      await user.click(screen.getByRole('button', { name: t.retry }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(parse).toHaveBeenCalledTimes(1)
      expect(api.requests.map((request) => request.body.dryRun)).toEqual([true, true, false])
      expect(api.requests[1]?.body).toEqual(api.requests[0]?.body)
    })

    it('shows a failed save with the circle stopped at step 4', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const api = installImportsApi(namas2Id, {
        commit: () => problemResponse({ status: 500, code: 'General.Unexpected' }),
      })
      parse.mockResolvedValue(cleanParsed)
      render()

      await pickFile(user, language)

      await errorHeading(t.failedTitle)
      expect(screen.getByText(c.unexpected)).toBeTruthy()
      const circle = await findProgress(language)
      expect(circle.getAttribute('aria-valuetext')).toBe(t.stopped)
      expect(circle.getAttribute('aria-valuenow')).toBe('3')
      expect(api.requests.map((request) => request.body.dryRun)).toEqual([true, false])
    })

    it('saves again, not the dry run, on Try again, with the policy that was chosen', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      let commits = 0
      const api = installImportsApi(namas2Id, {
        dryRun: conflictDryRun,
        commit: () => {
          commits += 1
          return commits === 1
            ? problemResponse({ status: 500, code: 'General.Unexpected' })
            : HttpResponse.json(committed(2))
        },
      })
      parse.mockResolvedValue(cleanParsed)
      render()
      await pickFile(user, language)
      await screen.findByRole('dialog', { name: t.conflictTitle })
      await user.click(screen.getByRole('radio', { name: t.fillMissing }))
      await user.click(screen.getByRole('button', { name: t.import }))
      await errorHeading(t.failedTitle)

      await user.click(screen.getByRole('button', { name: t.retry }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(
        api.requests.map((request) => [request.body.dryRun, request.body.conflictPolicy]),
      ).toEqual([
        [true, 'overwrite'],
        [false, 'fillMissing'],
        [false, 'fillMissing'],
      ])
    })

    it('sends one save on a double click on Try again after a failed save', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const gate = createGate()
      let commits = 0
      const api = installImportsApi(namas2Id, {
        commit: async () => {
          commits += 1
          if (commits === 1) {
            return problemResponse({ status: 500, code: 'General.Unexpected' })
          }
          await gate.wait
          return HttpResponse.json(committed(2))
        },
      })
      parse.mockResolvedValue(cleanParsed)
      render()
      await pickFile(user, language)
      await errorHeading(t.failedTitle)

      await user.dblClick(screen.getByRole('button', { name: t.retry }))
      await waitFor(() => {
        expect(api.requests).toHaveLength(3)
      })
      gate.open()

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(api.requests.map((request) => request.body.dryRun)).toEqual([true, false, false])
    })

    it('sends one dry run on a double click on Try again after a failed dry run', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const gate = createGate()
      let dryRuns = 0
      const api = installImportsApi(namas2Id, {
        dryRun: async () => {
          dryRuns += 1
          if (dryRuns === 1) {
            return problemResponse({ status: 500, code: 'General.Unexpected' })
          }
          await gate.wait
          return HttpResponse.json(cleanDryRun)
        },
      })
      parse.mockResolvedValue(cleanParsed)
      render()
      await pickFile(user, language)
      await errorHeading(t.failedTitle)

      await user.dblClick(screen.getByRole('button', { name: t.retry }))
      await waitFor(() => {
        expect(api.requests).toHaveLength(2)
      })
      gate.open()

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(api.requests.map((request) => request.body.dryRun)).toEqual([true, true, false])
    })

    it('leaves with Cancel after a failed save: the object page with its heading focused', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, {
        commit: () => problemResponse({ status: 500, code: 'General.Unexpected' }),
      })
      parse.mockResolvedValue(cleanParsed)
      const { router } = render()
      await pickFile(user, language)
      await errorHeading(t.failedTitle)

      await user.click(screen.getByRole('link', { name: t.errorCancel }))

      const heading = await screen.findByRole('heading', { level: 1, name: 'Namas 2' })
      expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
      await waitFor(() => {
        expect(document.activeElement).toBe(heading)
      })
      expect(status().textContent).toBe('')
    })
  })

  describe.each([360, 900])('at %i px', (width) => {
    it.each(['light', 'dark'] as const)(
      'has no accessibility violations on a parser error in the %s theme',
      async (mode) => {
        const user = userEvent.setup()
        installConsumptionApi()
        parse.mockResolvedValue(failedResult(badKwhGroups))
        render({ width, mode })
        await pickFile(user, language)
        await errorHeading(t.fileErrorTitle)

        expect((await axe(screen.getByRole('main'))).violations).toEqual([])
      },
    )

    it('has no accessibility violations on a failed step', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, {
        dryRun: () => problemResponse({ status: 500, code: 'General.Unexpected' }),
      })
      parse.mockResolvedValue(cleanParsed)
      render({ width })
      await pickFile(user, language)
      await errorHeading(t.failedTitle)

      expect((await axe(screen.getByRole('main'))).violations).toEqual([])
    })
  })
})
