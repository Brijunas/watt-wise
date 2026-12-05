import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { createGate } from '@wattwise/core/testing'
import parseEsoFileInWorker from '@/features/consumption/parser/parse-eso-file-in-worker'
import {
  cleanParsed,
  duplicateResult,
  removedParsed,
} from '@/features/consumption/parser/testing/import-fixtures'
import { installConsumptionApi } from '@/testing/consumption'
import {
  cleanDryRun,
  committed,
  conflictDryRun,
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
type Language = (typeof languages)[number]
type Text = (typeof importText)[Language]

const dialogNamed = (name: string) => screen.findByRole('dialog', { name })

const focusIsIn = async (element: HTMLElement) => {
  await waitFor(() => {
    expect(element.contains(document.activeElement)).toBe(true)
  })
}

const status = () => screen.getByRole('status')

const radio = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole<HTMLInputElement>('radio', { name })

interface Stage {
  name: string
  title: (t: Text) => string
  confirm: (t: Text) => string
  /** Installs the parser and the Api for a run that stops at this question; what follows the answer waits on `gate`. */
  arrange: (gate: ReturnType<typeof createGate>) => ReturnType<typeof installImportsApi>
  /** The requests the Api has seen when the question is open. */
  requestsAtQuestion: number
}

const stages: Stage[] = [
  {
    name: 'the duplicate question',
    title: (t) => t.duplicateTitle,
    confirm: (t) => t.continue,
    arrange: (gate) => {
      parse.mockResolvedValueOnce(duplicateResult).mockImplementationOnce(async () => {
        await gate.wait
        return cleanParsed
      })
      return installImportsApi(namas2Id)
    },
    requestsAtQuestion: 0,
  },
  {
    name: 'the removal notice',
    title: (t) => t.removalTitle,
    confirm: (t) => t.continue,
    arrange: (gate) => {
      parse.mockResolvedValue(removedParsed)
      return installImportsApi(namas2Id, {
        dryRun: async () => {
          await gate.wait
          return HttpResponse.json(cleanDryRun)
        },
      })
    },
    requestsAtQuestion: 0,
  },
  {
    name: 'the conflict question',
    title: (t) => t.conflictTitle,
    confirm: (t) => t.import,
    arrange: (gate) => {
      parse.mockResolvedValue(cleanParsed)
      return installImportsApi(namas2Id, {
        dryRun: conflictDryRun,
        commit: async () => {
          await gate.wait
          return HttpResponse.json(committed(2))
        },
      })
    },
    requestsAtQuestion: 1,
  },
]

describe.each(languages)('Import questions in %s', (language) => {
  const t = importText[language]
  const render = (options?: Parameters<typeof renderImport>[2]) =>
    renderImport(routes, language, options)

  describe('the removal notice', () => {
    it('lists the columns, the reactive rows, the file name and the fixes, and asks for Continue or Cancel', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const api = installImportsApi(namas2Id)
      parse.mockResolvedValue(removedParsed)
      render()

      await pickFile(user, language)
      const dialog = await dialogNamed(t.removalTitle)

      expect(within(dialog).getByText(t.removalColumns)).toBeTruthy()
      expect(within(dialog).getByText(t.removalReactive)).toBeTruthy()
      expect(within(dialog).getByText(t.removalFileName)).toBeTruthy()
      expect(within(dialog).getByRole('heading', { name: t.fixesTitle })).toBeTruthy()
      expect(within(dialog).getByText(t.fixLineEndings)).toBeTruthy()
      expect(within(dialog).getByText(t.fixBlankLines)).toBeTruthy()
      expect(
        within(dialog)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual([t.cancel, t.continue])
      expect(api.requests).toEqual([])
    })

    it('reads step 2 of the circle while it is open', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockResolvedValue(removedParsed)
      render()

      await pickFile(user, language)
      await dialogNamed(t.removalTitle)
      const circle = await findProgress(language, { hidden: true })

      expect(circle.getAttribute('aria-valuetext')).toBe(t.stepValue(2, t.check))
      expect(circle.getAttribute('aria-valuenow')).toBe('1')
    })

    it.each([
      [
        'only columns',
        {
          ...removedParsed.summary.removed,
          reactiveRows: { 'Q+': 0, 'Q-': 0 },
        },
      ],
      [
        'only Q+ rows',
        { ...removedParsed.summary.removed, columns: [], reactiveRows: { 'Q+': 4, 'Q-': 0 } },
      ],
      [
        'only Q- rows',
        { ...removedParsed.summary.removed, columns: [], reactiveRows: { 'Q+': 0, 'Q-': 1 } },
      ],
    ])('is shown for a file with %s removed', async (_name, removed) => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id)
      parse.mockResolvedValue({
        ...removedParsed,
        summary: { ...removedParsed.summary, removed },
      })
      render()

      await pickFile(user, language)

      expect(await dialogNamed(t.removalTitle)).toBeTruthy()
    })

    it('leaves out the lines of what was not removed', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockResolvedValue({
        ...removedParsed,
        summary: {
          ...removedParsed.summary,
          removed: { columns: [], reactiveRows: { 'Q+': 0, 'Q-': 1 }, fileName: true },
        },
      })
      render()

      await pickFile(user, language)
      const dialog = await dialogNamed(t.removalTitle)

      expect(within(dialog).queryByText(/Objekto adresas/)).toBeNull()
      expect(
        within(dialog).getByText(t.removalReactive.replace('Q+ 3, Q- 2', 'Q+ 0, Q- 1')),
      ).toBeTruthy()
    })

    it('continues with the dry run and the save, and keeps the fixes out of the summary', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const api = installImportsApi(namas2Id)
      parse.mockResolvedValue(removedParsed)
      render()

      await pickFile(user, language)
      const dialog = await dialogNamed(t.removalTitle)
      await user.click(within(dialog).getByRole('button', { name: t.continue }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(api.requests.map((request) => request.body.dryRun)).toEqual([true, false])
      expect(screen.queryByText(t.fixLineEndings)).toBeNull()
    })
  })

  describe('the duplicate question', () => {
    it('shows the count, an example and the later row as the default', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockResolvedValue(duplicateResult)
      render()

      await pickFile(user, language)
      const dialog = await dialogNamed(t.duplicateTitle)

      expect(within(dialog).getByText(t.duplicateBody)).toBeTruthy()
      const example =
        language === 'en'
          ? /^P\+, Jan 1, 2025, 12:00\sAM GMT\+2: earlier row 0\.5 kWh \(measured\), later row 0\.75 kWh \(estimated\)$/
          : /^P\+, 2025-01-01 00:00\W+GMT\+2: ankstesnė eilutė 0,5 kWh \(išmatuotas\), vėlesnė eilutė 0,75 kWh \(įvertintas\)$/
      expect(within(dialog).getByText(example)).toBeTruthy()
      expect(radio(dialog, t.later).checked).toBe(true)
      expect(radio(dialog, t.earlier).checked).toBe(false)
      expect(
        within(dialog)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual([t.cancel, t.continue])
    })

    it.each([
      ['keeps the later row by default', undefined, 'later'],
      ['takes the earlier row when chosen', 'earlier', 'earlier'],
      ['takes the later row when it is chosen again', 'later', 'later'],
    ] as const)('%s and reads the file again with the answer', async (_name, choice, expected) => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id)
      parse.mockResolvedValueOnce(duplicateResult).mockResolvedValueOnce(cleanParsed)
      render()

      const file = await pickFile(user, language)
      const dialog = await dialogNamed(t.duplicateTitle)
      if (choice === 'later') {
        await user.click(within(dialog).getByRole('radio', { name: t.earlier }))
      }
      if (choice !== undefined) {
        await user.click(within(dialog).getByRole('radio', { name: t[choice] }))
      }
      await user.click(within(dialog).getByRole('button', { name: t.continue }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(parse).toHaveBeenCalledTimes(2)
      expect(parse).toHaveBeenNthCalledWith(1, file, undefined)
      expect(parse).toHaveBeenNthCalledWith(2, file, { duplicateSlots: expected })
    })
  })

  describe('the conflict question', () => {
    const headers: Record<Language, string[]> = {
      en: ['Energy type', 'Time (Vilnius)', 'Stored, kWh', 'File, kWh'],
      lt: ['Energijos tipas', 'Laikas (Vilnius)', 'Išsaugota, kWh', 'Faile, kWh'],
    }
    const times: Record<Language, RegExp[]> = {
      en: [/^Jan 1, 2025, 12:00\sAM GMT\+2$/, /^Jan 1, 2025, 2:00\sAM GMT\+2$/],
      lt: [/^2025-01-01 00:00\W+GMT\+2$/, /^2025-01-01 02:00\W+GMT\+2$/],
    }
    const numbers: Record<Language, string[][]> = {
      en: [
        ['0.4 (manual edit)', '0.5'],
        ['1.5', '2.25'],
      ],
      lt: [
        ['0,4 (pakeista rankiniu būdu)', '0,5'],
        ['1,5', '2,25'],
      ],
    }

    const lines: Record<Language, string[]> = {
      en: ['Stored 0.4 kWh (manual edit), file 0.5 kWh', 'Stored 1.5 kWh, file 2.25 kWh'],
      lt: [
        'Išsaugota 0,4 kWh (pakeista rankiniu būdu), faile 0,5 kWh',
        'Išsaugota 1,5 kWh, faile 2,25 kWh',
      ],
    }

    const openConflict = async (width = 900) => {
      const user = userEvent.setup()
      installConsumptionApi()
      const api = installImportsApi(namas2Id, { dryRun: conflictDryRun })
      parse.mockResolvedValue(cleanParsed)
      render({ width })
      await pickFile(user, language)
      const dialog = await dialogNamed(t.conflictTitle)
      return { user, api, dialog }
    }

    it('shows the range, the four counts and the permitted power change', async () => {
      const { dialog } = await openConflict()

      expect(within(dialog).getByText(t.conflictRange)).toBeTruthy()
      expect(
        within(dialog)
          .getAllByRole('term')
          .map((term) => term.textContent),
      ).toEqual([t.newReadings, t.identicalReadings, t.differingReadings, t.manualReadings])
      expect(
        within(dialog)
          .getAllByRole('definition')
          .map((definition) => definition.textContent),
      ).toEqual(['2', '5', '4', '1'])
      expect(within(dialog).getByText(t.powerChange)).toBeTruthy()
    })

    it('shows the samples as a stacked list under 600 px, with the manual edit marked', async () => {
      const { dialog } = await openConflict(360)

      const list = within(dialog).getByRole('list', { name: t.samples })
      expect(
        within(list)
          .getAllByRole('listitem')
          // ICU puts a narrow no-break space before AM/PM; compare with plain spaces.
          .map((item) => item.textContent.replace(/\s/g, ' ')),
      ).toEqual(
        [
          `P+, ${language === 'en' ? 'Jan 1, 2025, 12:00 AM GMT+2' : '2025-01-01 00:00; GMT+2'}${lines[language][0] ?? ''}`,
          `P+, ${language === 'en' ? 'Jan 1, 2025, 2:00 AM GMT+2' : '2025-01-01 02:00; GMT+2'}${lines[language][1] ?? ''}`,
        ].map((text) => text.replace(/\s/g, ' ')),
      )
      expect(within(dialog).queryByRole('table')).toBeNull()
    })

    it('has no accessibility violations with the stacked samples at 360 px', async () => {
      const { dialog } = await openConflict(360)

      expect((await axe(dialog)).violations).toEqual([])
    })

    it('puts the policy choice before the samples', async () => {
      const { dialog } = await openConflict()

      const group = within(dialog).getByRole('radiogroup')
      const region = within(dialog).getByRole('region', { name: t.samples })

      expect(group.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
    })

    it('shows the samples in a focusable table with the manual edit marked', async () => {
      const { dialog } = await openConflict()

      const region = within(dialog).getByRole('region', { name: t.samples })
      expect(region.tabIndex).toBe(0)
      expect(
        within(region)
          .getAllByRole('columnheader')
          .map((header) => header.textContent),
      ).toEqual(headers[language])
      const rows = within(region).getAllByRole('row').slice(1)
      expect(rows).toHaveLength(2)
      rows.forEach((row, index) => {
        const cells = within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent)
        expect(cells[0]).toBe('P+')
        expect(cells[1]).toMatch(times[language][index] ?? /^$/)
        expect([cells[2], cells[3]]).toEqual(numbers[language][index])
      })
    })

    it('offers Overwrite as the default and Keep stored, fill missing', async () => {
      const { dialog } = await openConflict()

      expect(radio(dialog, t.overwrite).checked).toBe(true)
      expect(radio(dialog, t.fillMissing).checked).toBe(false)
      expect(
        within(dialog)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual([t.cancel, t.import])
    })

    it('saves with overwrite by default', async () => {
      const { user, api, dialog } = await openConflict()

      await user.click(within(dialog).getByRole('button', { name: t.import }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(
        api.requests.map((request) => [request.body.dryRun, request.body.conflictPolicy]),
      ).toEqual([
        [true, 'overwrite'],
        [false, 'overwrite'],
      ])
    })

    it('saves with fillMissing when that is chosen', async () => {
      const { user, api, dialog } = await openConflict()

      await user.click(within(dialog).getByRole('radio', { name: t.fillMissing }))
      await user.click(within(dialog).getByRole('button', { name: t.import }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(
        api.requests.map((request) => [request.body.dryRun, request.body.conflictPolicy]),
      ).toEqual([
        [true, 'overwrite'],
        [false, 'fillMissing'],
      ])
    })

    it('saves with overwrite when fill missing was chosen and then changed back', async () => {
      const { user, api, dialog } = await openConflict()

      await user.click(within(dialog).getByRole('radio', { name: t.fillMissing }))
      await user.click(within(dialog).getByRole('radio', { name: t.overwrite }))
      await user.click(within(dialog).getByRole('button', { name: t.import }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(api.requests[1]?.body.conflictPolicy).toBe('overwrite')
    })

    it('is not asked when no stored reading differs: the save follows the dry run', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const api = installImportsApi(namas2Id, {
        dryRun: { ...cleanDryRun, identicalReadings: 2, newReadings: 0 },
      })
      parse.mockResolvedValue(cleanParsed)
      render()

      await pickFile(user, language)

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(api.requests.map((request) => request.body.conflictPolicy)).toEqual([
        'overwrite',
        'overwrite',
      ])
    })

    it.each([360, 900])('shows no samples when the dry run lists none, at %i px', async (width) => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, { dryRun: { ...conflictDryRun, samples: [] } })
      parse.mockResolvedValue(cleanParsed)
      render({ width })

      await pickFile(user, language)
      const dialog = await dialogNamed(t.conflictTitle)

      expect(within(dialog).queryByRole('region', { name: t.samples })).toBeNull()
      expect(within(dialog).queryByRole('table')).toBeNull()
      expect(within(dialog).queryByRole('list', { name: t.samples })).toBeNull()
      expect(within(dialog).queryByText(t.samples)).toBeNull()
    })

    it('shows no permitted power change when the dry run has none', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, {
        dryRun: { ...conflictDryRun, permittedPowerChange: null },
      })
      parse.mockResolvedValue(cleanParsed)
      render()

      await pickFile(user, language)
      const dialog = await dialogNamed(t.conflictTitle)

      expect(within(dialog).queryByText(t.powerChange)).toBeNull()
    })
  })

  describe.each(stages)('$name', (stage) => {
    it.each([
      [
        'Cancel',
        async (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) => {
          await user.click(within(dialog).getByRole('button', { name: t.cancel }))
        },
      ],
      [
        'Escape',
        async (user: ReturnType<typeof userEvent.setup>) => {
          await user.keyboard('{Escape}')
        },
      ],
    ])(
      'leaves for the object with %s: heading focused, no notice and nothing saved',
      async (_name, cancel) => {
        const user = userEvent.setup()
        installConsumptionApi()
        const api = stage.arrange(createGate())
        const { router } = render()

        await pickFile(user, language)
        const dialog = await dialogNamed(stage.title(t))
        await cancel(user, dialog)

        const heading = await screen.findByRole('heading', { level: 1, name: 'Namas 2' })
        expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
        await waitFor(() => {
          expect(document.activeElement).toBe(heading)
        })
        expect(status().textContent).toBe('')
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(api.requests.map((request) => request.body.dryRun)).toEqual(
          stage.requestsAtQuestion === 0 ? [] : [true],
        )
      },
    )

    it('ignores a click on the backdrop', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      stage.arrange(createGate())
      const { router } = render()

      await pickFile(user, language)
      const dialog = await dialogNamed(stage.title(t))
      // The dialog's full-screen container takes the clicks beside the paper.
      const container = dialog.closest('[role="presentation"]')
      expect(container).not.toBe(dialog)
      await user.click(container ?? dialog)

      expect(screen.getByRole('dialog', { name: stage.title(t) })).toBe(dialog)
      expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}/import`)
    })

    describe.each([360, 900])('at %i px', (width) => {
      it('moves the focus into the dialog, and back to the circle after the answer', async () => {
        const user = userEvent.setup()
        installConsumptionApi()
        const gate = createGate()
        stage.arrange(gate)
        render({ width })

        await pickFile(user, language)
        const dialog = await dialogNamed(stage.title(t))
        await focusIsIn(dialog)
        expect(dialog.className.includes('MuiDialog-paperFullScreen')).toBe(width === 360)
        await user.click(within(dialog).getByRole('button', { name: stage.confirm(t) }))

        const circle = await findProgress(language)
        await waitFor(() => {
          expect(document.activeElement).toBe(circle)
        })
        expect(screen.queryByRole('dialog')).toBeNull()
        gate.open()
        await waitFor(() => {
          expect(status().textContent).toBe(t.complete(2))
        })
      })

      it.each(['light', 'dark'] as const)(
        'has no accessibility violations in the %s theme',
        async (mode) => {
          const user = userEvent.setup()
          installConsumptionApi()
          stage.arrange(createGate())
          render({ width, mode })

          await pickFile(user, language)
          const dialog = await dialogNamed(stage.title(t))
          await focusIsIn(dialog)

          expect((await axe(document.body)).violations).toEqual([])
        },
      )
    })
  })
})
