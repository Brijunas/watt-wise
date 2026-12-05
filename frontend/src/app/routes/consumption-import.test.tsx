import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { createGate } from '@wattwise/core/testing'
import parseEsoFileInWorker from '@/features/consumption/parser/parse-eso-file-in-worker'
import {
  cleanParsed,
  fixesOnlyParsed,
  removedParsed,
} from '@/features/consumption/parser/testing/import-fixtures'
import { consumptionText, installConsumptionApi } from '@/testing/consumption'
import {
  cleanDryRun,
  committed,
  esoFile,
  findImportHeading,
  findProgress,
  importText,
  installImportsApi,
  pickFile,
  renderImport,
} from '@/testing/consumption-import'
import { namas2Id } from '@/testing/mocks/handlers/consumption-objects'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

vi.mock('@/features/consumption/parser/parse-eso-file-in-worker', () => ({ default: vi.fn() }))

const parse = vi.mocked(parseEsoFileInWorker)

beforeEach(() => {
  parse.mockReset()
})

const languages = ['en', 'lt'] as const

// The series of the canned clean file, written out by hand: what the Api must receive.
const expectedSeries = [
  {
    energyType: 'P+',
    resolutionMinutes: 60,
    startUtc: '2024-12-31T22:00:00Z',
    values: [0.5, 0.25, null],
    estimated: [1],
  },
]

const status = () => screen.getByRole('status')

describe.each(languages)('Import page in %s', (language) => {
  const t = importText[language]
  const c = consumptionText[language]
  const render = (options?: Parameters<typeof renderImport>[2]) =>
    renderImport(routes, language, options)

  it('opens idle: the heading has the focus and the circle reads not started', async () => {
    installConsumptionApi()
    render()

    const heading = await findImportHeading(language)
    await waitFor(() => {
      expect(document.activeElement).toBe(heading)
    })
    const circle = await findProgress(language)
    expect(circle.getAttribute('aria-valuemin')).toBe('0')
    expect(circle.getAttribute('aria-valuemax')).toBe('4')
    expect(circle.getAttribute('aria-valuenow')).toBe('0')
    expect(circle.getAttribute('aria-valuetext')).toBe(t.idle)
    expect(screen.getByText('Namas 2')).toBeTruthy()
    expect(screen.getByText(t.dropHere)).toBeTruthy()
    expect(screen.getByText(t.dropHint)).toBeTruthy()
    expect(screen.getByRole('button', { name: t.choose })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('has a labelled file input limited to .csv and .zip', async () => {
    installConsumptionApi()
    render()
    await findImportHeading(language)

    const input = screen.getByLabelText(t.fileInput)

    expect(input.getAttribute('type')).toBe('file')
    expect(input.getAttribute('accept')).toBe('.csv,.zip')
  })

  it('opens the file picker, the hidden input, when Choose file is clicked', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const click = vi.spyOn(HTMLInputElement.prototype, 'click')
    render()
    await findImportHeading(language)
    const input = screen.getByLabelText(t.fileInput)

    await user.click(screen.getByRole('button', { name: t.choose }))

    expect(click).toHaveBeenCalledTimes(1)
    expect(click.mock.contexts[0]).toBe(input)
    click.mockRestore()
  })

  it('shows the step and its number in the circle while it runs, and Stopped after a failure', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const compareGate = createGate()
    const api = installImportsApi(namas2Id, {
      dryRun: async () => {
        await compareGate.wait
        return HttpResponse.json({ ...cleanDryRun })
      },
      commit: () => HttpResponse.error(),
    })
    parse.mockResolvedValue(cleanParsed)
    render()

    await pickFile(user, language)
    await waitFor(() => {
      expect(api.requests).toHaveLength(1)
    })
    const circle = await findProgress(language)
    expect(within(circle).getByText(t.compare)).toBeTruthy()
    expect(within(circle).getByText(t.stepOf(3))).toBeTruthy()
    expect(within(circle).queryByText(t.dropHere)).toBeNull()

    compareGate.open()
    await screen.findByRole('heading', { level: 2, name: t.failedTitle })

    expect(within(circle).getByText(t.stopped)).toBeTruthy()
    expect(within(circle).queryByText(t.stepOf(4))).toBeNull()
  })

  it('shows step 1 in the circle while the file is read', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const gate = createGate()
    parse.mockImplementation(async () => {
      await gate.wait
      return cleanParsed
    })
    render()

    await pickFile(user, language)

    const circle = await findProgress(language)
    await waitFor(() => {
      expect(within(circle).getByText(t.read)).toBeTruthy()
    })
    expect(within(circle).getByText(t.stepOf(1))).toBeTruthy()
    gate.open()
  })

  it('announces step 2 only while the removal notice is open', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    parse.mockResolvedValue(removedParsed)
    render()

    await pickFile(user, language)
    await screen.findByRole('dialog', { name: t.removalTitle })

    expect(screen.getByRole('status', { hidden: true }).textContent).toBe(t.step2Announce)
  })

  it('never announces step 2 for a clean file', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    installImportsApi(namas2Id)
    parse.mockResolvedValue(cleanParsed)
    render()
    await findImportHeading(language)
    const region = screen.getByRole('status')
    const seen: string[] = []
    const observer = new MutationObserver(() => {
      seen.push(region.textContent)
    })
    observer.observe(region, { childList: true, characterData: true, subtree: true })

    await pickFile(user, language, esoFile())
    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })
    observer.disconnect()

    expect(seen).toContain(t.stepValue(3, t.compare))
    expect(seen).not.toContain(t.step2Announce)
  })

  it('has no accessibility violations on the not found page', async () => {
    installConsumptionApi()
    render({ id: 'nope' })
    await screen.findByRole('heading', { level: 1, name: c.notFoundTitle })

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })

  it('reads a clean file, compares it, saves it and announces the result', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const api = installImportsApi(namas2Id)
    parse.mockResolvedValue(cleanParsed)
    render()

    const file = await pickFile(user, language)

    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(parse).toHaveBeenCalledTimes(1)
    expect(parse).toHaveBeenCalledWith(file, undefined)
    const circle = await findProgress(language)
    expect(circle.getAttribute('aria-valuenow')).toBe('4')
    expect(circle.getAttribute('aria-valuetext')).toBe(t.done)
    expect(api.requests.map((request) => request.body)).toEqual([
      { series: expectedSeries, permittedPowerKw: 11, conflictPolicy: 'overwrite', dryRun: true },
      { series: expectedSeries, permittedPowerKw: 11, conflictPolicy: 'overwrite', dryRun: false },
    ])
  })

  it('sends exactly the four fields of the schema, in both requests', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const api = installImportsApi(namas2Id)
    parse.mockResolvedValue({
      ...cleanParsed,
      payload: { ...cleanParsed.payload, fileName: 'private.csv' },
    } as typeof cleanParsed)
    render()

    await pickFile(user, language)
    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })

    expect(api.requests.map((request) => Object.keys(request.body).sort())).toEqual([
      ['conflictPolicy', 'dryRun', 'permittedPowerKw', 'series'],
      ['conflictPolicy', 'dryRun', 'permittedPowerKw', 'series'],
    ])
  })

  it('goes straight to the save when only fixes and the file name were left out of the file', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const api = installImportsApi(namas2Id)
    parse.mockResolvedValue(fixesOnlyParsed)
    render()

    await pickFile(user, language)

    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.requests).toHaveLength(2)
    expect(screen.getByText(t.fixByteOrderMark)).toBeTruthy()
  })

  it('shows what the file holds and the permitted power change after the dry run', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    installImportsApi(namas2Id)
    parse.mockResolvedValue(cleanParsed)
    render()

    await pickFile(user, language)
    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })

    expect(screen.getByRole('heading', { name: t.summaryTitle })).toBeTruthy()
    expect(screen.getByText(t.seriesLine)).toBeTruthy()
    expect(screen.getByText(t.seriesDetail)).toBeTruthy()
    expect(screen.getByText(t.powerLine)).toBeTruthy()
    expect(screen.getByText(t.powerChanged)).toBeTruthy()
  })

  it('says the permitted power was set, in the past tense, when the object had none', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    installImportsApi(namas2Id, {
      commit: { ...committed(2), permittedPowerChange: { fromKw: null, toKw: 11 } },
    })
    parse.mockResolvedValue(cleanParsed)
    render()

    await pickFile(user, language)
    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })

    expect(screen.getByText(t.powerWasSet)).toBeTruthy()
  })

  it('shows no permitted power change when the save answers none, though the dry run reported one', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    installImportsApi(namas2Id, {
      dryRun: cleanDryRun,
      commit: { ...committed(2), permittedPowerChange: null },
    })
    parse.mockResolvedValue(cleanParsed)
    render()

    await pickFile(user, language)
    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })

    expect(screen.queryByText(t.powerChanged)).toBeNull()
    expect(screen.queryByText(t.powerWasSet)).toBeNull()
  })

  it('tells the power change in the present tense while the save has not answered', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const gate = createGate()
    const api = installImportsApi(namas2Id, {
      dryRun: cleanDryRun,
      commit: async () => {
        await gate.wait
        return HttpResponse.json(committed(2))
      },
    })
    parse.mockResolvedValue(cleanParsed)
    render()

    await pickFile(user, language)
    await waitFor(() => {
      expect(api.requests).toHaveLength(2)
    })

    expect(screen.getByText(t.powerChange)).toBeTruthy()
    expect(screen.queryByText(t.powerChanged)).toBeNull()
    gate.open()
    await waitFor(() => {
      expect(screen.getByText(t.powerChanged)).toBeTruthy()
    })
  })

  it('shows the save answer change, not the dry run one, when they differ', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    installImportsApi(namas2Id, {
      dryRun: cleanDryRun,
      commit: { ...committed(2), permittedPowerChange: { fromKw: 7.5, toKw: 12 } },
    })
    parse.mockResolvedValue(cleanParsed)
    render()

    await pickFile(user, language)
    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })

    expect(
      screen.getByText(
        language === 'en'
          ? 'Permitted power changed from 7.5 kW to 12 kW.'
          : 'Leistinoji galia pakeista iš 7,5 kW į 12 kW.',
      ),
    ).toBeTruthy()
    expect(screen.queryByText(t.powerChanged)).toBeNull()
  })

  it('reports the step it is at while it waits: reading, comparing and saving', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const readGate = createGate()
    const compareGate = createGate()
    const saveGate = createGate()
    const api = installImportsApi(namas2Id, {
      dryRun: async () => {
        await compareGate.wait
        return HttpResponse.json(cleanDryRun)
      },
      commit: async () => {
        await saveGate.wait
        return HttpResponse.json(committed(2))
      },
    })
    parse.mockImplementation(async () => {
      await readGate.wait
      return cleanParsed
    })
    render()

    await pickFile(user, language)
    const circle = await findProgress(language)
    await waitFor(() => {
      expect(circle.getAttribute('aria-valuetext')).toBe(t.stepValue(1, t.read))
    })
    expect(circle.getAttribute('aria-valuenow')).toBe('0')
    expect(status().textContent).toBe(t.stepValue(1, t.read))
    expect(document.activeElement).toBe(circle)

    readGate.open()
    await waitFor(() => {
      expect(api.requests).toHaveLength(1)
    })
    expect(circle.getAttribute('aria-valuetext')).toBe(t.stepValue(3, t.compare))
    expect(circle.getAttribute('aria-valuenow')).toBe('2')
    expect(status().textContent).toBe(t.stepValue(3, t.compare))

    compareGate.open()
    await waitFor(() => {
      expect(api.requests).toHaveLength(2)
    })
    expect(circle.getAttribute('aria-valuetext')).toBe(t.stepValue(4, t.save))
    expect(circle.getAttribute('aria-valuenow')).toBe('3')
    expect(status().textContent).toBe(t.stepValue(4, t.save))

    saveGate.open()
    await waitFor(() => {
      expect(circle.getAttribute('aria-valuetext')).toBe(t.done)
    })
  })

  it('fills the ring a quarter per finished step and fully when done', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const compareGate = createGate()
    const api = installImportsApi(namas2Id, {
      dryRun: async () => {
        await compareGate.wait
        return HttpResponse.json(cleanDryRun)
      },
    })
    parse.mockResolvedValue(cleanParsed)
    render()

    await pickFile(user, language)
    await waitFor(() => {
      expect(api.requests).toHaveLength(1)
    })
    // The arc is the second circle of the ring; the ring's circumference is 2 * pi * 114.
    const arc = () => document.querySelectorAll('svg circle')[1]
    expect(Number(arc()?.getAttribute('stroke-dasharray'))).toBeCloseTo(716.28, 1)
    expect(Number(arc()?.getAttribute('stroke-dashoffset'))).toBeCloseTo(358.14, 1)

    compareGate.open()
    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })
    expect(Number(arc()?.getAttribute('stroke-dashoffset'))).toBeCloseTo(0, 5)
  })

  it('parses one dropped file', async () => {
    installConsumptionApi()
    installImportsApi(namas2Id)
    parse.mockResolvedValue(cleanParsed)
    render()
    const circle = await findProgress(language)
    const file = esoFile('dropped.csv')

    fireEvent.drop(circle, { dataTransfer: { files: [file] } })

    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })
    expect(parse).toHaveBeenCalledWith(file, undefined)
  })

  it('refuses several dropped files with an alert and parses nothing', async () => {
    installConsumptionApi()
    render()
    const circle = await findProgress(language)

    fireEvent.drop(circle, { dataTransfer: { files: [esoFile('a.csv'), esoFile('b.csv')] } })

    expect((await screen.findByRole('alert')).textContent).toBe(t.dropOne)
    expect(parse).not.toHaveBeenCalled()
    expect(circle.getAttribute('aria-valuetext')).toBe(t.idle)
  })

  it('refuses an empty drop the same way', async () => {
    installConsumptionApi()
    render()
    const circle = await findProgress(language)

    fireEvent.drop(circle, { dataTransfer: { files: [] } })

    expect((await screen.findByRole('alert')).textContent).toBe(t.dropOne)
    expect(parse).not.toHaveBeenCalled()
  })

  it('shows not found for an unknown object and no way to import', async () => {
    installConsumptionApi()
    render({ id: 'nope' })

    expect(await screen.findByRole('heading', { level: 1, name: c.notFoundTitle })).toBeTruthy()
    expect(screen.queryByRole('button', { name: t.choose })).toBeNull()
  })

  it('sends a signed-out visitor to the sign-in page', async () => {
    const { router } = renderRoutesAt(routes, `/consumption/${namas2Id}/import`, {
      session: 'signedOut',
      language,
    })

    expect(await screen.findByRole('heading', { level: 1, name: c.signInTitle })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/sign-in')
  })

  describe.each([360, 900])('at %i px', (width) => {
    it('has no accessibility violations while idle', async () => {
      installConsumptionApi()
      render({ width })
      await findImportHeading(language)

      expect((await axe(screen.getByRole('main'))).violations).toEqual([])
    })

    it('has no accessibility violations while it runs', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const gate = createGate()
      parse.mockImplementation(async () => {
        await gate.wait
        return cleanParsed
      })
      render({ width })
      await pickFile(user, language)
      const circle = await findProgress(language)
      await waitFor(() => {
        expect(circle.getAttribute('aria-valuetext')).toBe(t.stepValue(1, t.read))
      })

      expect((await axe(screen.getByRole('main'))).violations).toEqual([])
      await act(async () => {
        gate.open()
        await Promise.resolve()
      })
    })

    it('has no accessibility violations when the import is done', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id)
      parse.mockResolvedValue(cleanParsed)
      render({ width })
      await pickFile(user, language)
      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })

      expect((await axe(screen.getByRole('main'))).violations).toEqual([])
    })
  })

  it.each(['light', 'dark'] as const)('finishes an import in the %s theme', async (mode) => {
    const user = userEvent.setup()
    installConsumptionApi()
    installImportsApi(namas2Id)
    parse.mockResolvedValue(cleanParsed)
    render({ mode })

    await pickFile(user, language)

    await waitFor(() => {
      expect(status().textContent).toBe(t.complete(2))
    })
    expect(document.documentElement.classList.contains('dark')).toBe(mode === 'dark')
    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })
})

// The completion text per number of readings, written out by hand for the plural rules of each
// language (Lithuanian: 1, 21 and 101 are "one"; 2 and 22 are "few"; 10, 11, 12 and 20 are "other").
const completions = {
  en: {
    1: 'Import complete: 1 reading saved',
    2: 'Import complete: 2 readings saved',
    10: 'Import complete: 10 readings saved',
    11: 'Import complete: 11 readings saved',
    12: 'Import complete: 12 readings saved',
    20: 'Import complete: 20 readings saved',
    21: 'Import complete: 21 readings saved',
    22: 'Import complete: 22 readings saved',
    101: 'Import complete: 101 readings saved',
  },
  lt: {
    1: 'Importavimas baigtas: išsaugotas 1 rodmuo',
    2: 'Importavimas baigtas: išsaugoti 2 rodmenys',
    10: 'Importavimas baigtas: išsaugota 10 rodmenų',
    11: 'Importavimas baigtas: išsaugota 11 rodmenų',
    12: 'Importavimas baigtas: išsaugota 12 rodmenų',
    20: 'Importavimas baigtas: išsaugota 20 rodmenų',
    21: 'Importavimas baigtas: išsaugotas 21 rodmuo',
    22: 'Importavimas baigtas: išsaugoti 22 rodmenys',
    101: 'Importavimas baigtas: išsaugotas 101 rodmuo',
  },
} as const

describe.each(languages)('Import completion text in %s', (language) => {
  it.each([1, 2, 10, 11, 12, 20, 21, 22, 101] as const)(
    'announces %i readings with the right plural form',
    async (count) => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, { commit: committed(count) })
      parse.mockResolvedValue(cleanParsed)
      renderImport(routes, language)

      await pickFile(user, language)

      await waitFor(() => {
        expect(status().textContent).toBe(completions[language][count])
      })
    },
  )
})
