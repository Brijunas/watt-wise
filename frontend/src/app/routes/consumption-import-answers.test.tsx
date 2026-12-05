import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGate } from '@wattwise/core/testing'
import { redirectDelayMs } from '@/features/consumption/hooks/use-import-flow'
import parseEsoFileInWorker from '@/features/consumption/parser/parse-eso-file-in-worker'
import {
  cleanParsed,
  duplicateResult,
  removedParsed,
} from '@/features/consumption/parser/testing/import-fixtures'
import { installConsumptionApi } from '@/testing/consumption'
import {
  captureTimers,
  cleanDryRun,
  committed,
  conflictDryRun,
  importText,
  installImportsApi,
  pickFile,
  renderImport,
} from '@/testing/consumption-import'
import { namas2Id } from '@/testing/mocks/handlers/consumption-objects'
import { routes } from '../router'

vi.mock('@/features/consumption/parser/parse-eso-file-in-worker', () => ({ default: vi.fn() }))

const parse = vi.mocked(parseEsoFileInWorker)

const restores: (() => void)[] = []

beforeEach(() => {
  parse.mockReset()
})

afterEach(() => {
  for (const restore of restores.splice(0)) {
    restore()
  }
})

const languages = ['en', 'lt'] as const
type User = ReturnType<typeof userEvent.setup>

const status = () => screen.getByRole('status')

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

// Two clicks as a user's double click makes them, and two clicks handled before React re-renders.
const doubleClicks = [
  [
    'a double click',
    async (user: User, button: HTMLElement) => {
      await user.dblClick(button)
    },
  ],
  [
    'two clicks in the same tick',
    async (_user: User, button: HTMLElement) => {
      act(() => {
        button.click()
        button.click()
      })
      await Promise.resolve()
    },
  ],
] as const

describe.each(languages)('Import answers in %s', (language) => {
  const t = importText[language]
  const render = () => renderImport(routes, language)

  describe.each(doubleClicks)('%s on a question', (_name, click) => {
    it('on the duplicate question reads the file once more, not twice', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const api = installImportsApi(namas2Id)
      const gate = createGate()
      parse.mockResolvedValueOnce(duplicateResult).mockImplementation(async () => {
        await gate.wait
        return cleanParsed
      })
      render()
      await pickFile(user, language)
      const dialog = await screen.findByRole('dialog', { name: t.duplicateTitle })

      await click(user, within(dialog).getByRole('button', { name: t.continue }))
      await settle()
      gate.open()

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(parse).toHaveBeenCalledTimes(2)
      expect(api.requests.map((request) => request.body.dryRun)).toEqual([true, false])
    })

    it('on the removal notice sends one dry run and one save', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const gate = createGate()
      const api = installImportsApi(namas2Id, {
        dryRun: async () => {
          await gate.wait
          return HttpResponse.json(cleanDryRun)
        },
      })
      parse.mockResolvedValue(removedParsed)
      render()
      await pickFile(user, language)
      const dialog = await screen.findByRole('dialog', { name: t.removalTitle })

      await click(user, within(dialog).getByRole('button', { name: t.continue }))
      await waitFor(() => {
        expect(api.requests).toHaveLength(1)
      })
      await settle()
      expect(api.requests).toHaveLength(1)
      gate.open()

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(api.requests.map((request) => request.body.dryRun)).toEqual([true, false])
    })

    it('on the conflict question sends the save once', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const gate = createGate()
      const api = installImportsApi(namas2Id, {
        dryRun: conflictDryRun,
        commit: async () => {
          await gate.wait
          return HttpResponse.json(committed(2))
        },
      })
      parse.mockResolvedValue(cleanParsed)
      render()
      await pickFile(user, language)
      const dialog = await screen.findByRole('dialog', { name: t.conflictTitle })

      await click(user, within(dialog).getByRole('button', { name: t.import }))
      await waitFor(() => {
        expect(api.requests).toHaveLength(2)
      })
      await settle()
      expect(api.requests).toHaveLength(2)
      gate.open()

      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      expect(api.requests.map((request) => request.body.dryRun)).toEqual([true, false])
    })
  })

  describe('the permitted power the object page tells', () => {
    const power = {
      en: ' Permitted power changed from 7.5 kW to 12 kW.',
      lt: ' Leistinoji galia pakeista iš 7,5 kW į 12 kW.',
    } as const

    const redirectAfter = async (commitAnswer: ReturnType<typeof committed>) => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, { commit: commitAnswer })
      parse.mockResolvedValue(cleanParsed)
      const clock = captureTimers(redirectDelayMs)
      restores.push(clock.restore)
      render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(clock.timers).toHaveLength(1)
      })
      act(() => {
        clock.timers[0]?.callback()
      })
      await screen.findByRole('heading', { level: 1, name: 'Namas 2' })
    }

    it('tells nothing about it when the save answers no change, though the dry run did', async () => {
      await redirectAfter({ ...committed(0), permittedPowerChange: null })

      await waitFor(() => {
        expect(status().textContent).toBe(t.noneNotice)
      })
    })

    it('tells the change the save answers, not the one the dry run reported', async () => {
      await redirectAfter({
        ...committed(0),
        permittedPowerChange: { fromKw: 7.5, toKw: 12 },
      })

      await waitFor(() => {
        expect(status().textContent).toBe(t.noneNotice + power[language])
      })
    })
  })
})
