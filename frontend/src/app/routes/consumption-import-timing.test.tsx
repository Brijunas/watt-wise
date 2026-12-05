import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGate } from '@wattwise/core/testing'
import { redirectDelayMs } from '@/features/consumption/hooks/use-import-flow'
import parseEsoFileInWorker from '@/features/consumption/parser/parse-eso-file-in-worker'
import { cleanParsed, failedResult } from '@/features/consumption/parser/testing/import-fixtures'
import { installConsumptionApi, leaveCases } from '@/testing/consumption'
import {
  captureTimers,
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

const removeListeners: (() => void)[] = []

/** Records unhandled rejections for the test; the listener is removed after it, pass or fail. */
const watchUnhandledRejections = () => {
  const unhandled = vi.fn()
  process.on('unhandledRejection', unhandled)
  removeListeners.push(() => process.off('unhandledRejection', unhandled))
  return unhandled
}

beforeEach(() => {
  parse.mockReset()
})

/** Takes over the 1500 ms redirect timer for the test; it is given back after it. */
const startClock = () => {
  const clock = captureTimers(redirectDelayMs)
  removeListeners.push(clock.restore)
  return clock
}

afterEach(() => {
  for (const remove of removeListeners.splice(0)) {
    remove()
  }
})

const languages = ['en', 'lt'] as const

describe('the redirect delay', () => {
  // The timer tests below capture the timer by this value, so the value itself is pinned here.
  it('is 1500 ms', () => {
    expect(redirectDelayMs).toBe(1500)
  })
})

const status = () => screen.getByRole('status')

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

// The Emotion rules of an element's own generated classes, as CSS text.
const cssOf = (element: Element) => {
  const classes = Array.from(element.classList).filter((name) => name.startsWith('css-'))
  return Array.from(document.querySelectorAll('style'))
    .map((tag) => tag.textContent)
    .filter((text) => classes.some((name) => text.startsWith(`.${name}{`)))
    .join('\n')
}

describe.each(languages)('Import timing in %s', (language) => {
  const t = importText[language]
  const render = (options?: Parameters<typeof renderImport>[2]) =>
    renderImport(routes, language, options)

  /** Runs a clean file up to the save, whose answer waits on the returned gate. */
  const runToSave = () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const commitGate = createGate()
    const api = installImportsApi(namas2Id, {
      commit: async () => {
        await commitGate.wait
        return HttpResponse.json(committed(2))
      },
    })
    parse.mockResolvedValue(cleanParsed)
    return { user, commitGate, api }
  }

  describe('the redirect', () => {
    it('opens the object page 1500 ms after the save, with the notice and the heading focused', async () => {
      const { user, commitGate, api } = runToSave()
      const { router } = render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(2)
      })
      const clock = startClock()

      commitGate.open()
      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })
      // Exactly one timer of 1500 ms was set, and until it fires the screen stays.
      await waitFor(() => {
        expect(clock.timers).toHaveLength(1)
      })
      expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}/import`)
      act(() => {
        clock.timers[0]?.callback()
      })

      const heading = await screen.findByRole('heading', { level: 1, name: 'Namas 2' })
      expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
      await waitFor(() => {
        expect(status().textContent).toBe(t.importedNotice(2))
      })
      expect(document.activeElement).toBe(heading)
    })

    it('does not redirect when the user left before the 1500 ms were over', async () => {
      const { user, commitGate, api } = runToSave()
      const { router } = render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(2)
      })
      const clock = startClock()
      commitGate.open()
      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })

      await act(async () => {
        await router.navigate('/about')
      })

      await waitFor(() => {
        expect(clock.timers.map((timer) => timer.cleared)).toEqual([true])
      })
      act(() => {
        clock.timers[0]?.callback()
      })
      expect(router.state.location.pathname).toBe('/about')
    })

    it('announces that nothing new was saved when the Api wrote 0 readings', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, { commit: committed(0) })
      parse.mockResolvedValue(cleanParsed)
      render()

      await pickFile(user, language)

      await waitFor(() => {
        expect(status().textContent).toBe(t.noneAnnounce)
      })
    })

    it('announces that the stored readings were kept when fill missing wrote 0 over a conflict, and tells the object page', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, { dryRun: conflictDryRun, commit: committed(0) })
      parse.mockResolvedValue(cleanParsed)
      const clock = startClock()
      const { router } = render()
      await pickFile(user, language)
      const dialog = await screen.findByRole('dialog', { name: t.conflictTitle })
      await user.click(within(dialog).getByRole('radio', { name: t.fillMissing }))
      await user.click(within(dialog).getByRole('button', { name: t.import }))

      await waitFor(() => {
        expect(status().textContent).toBe(t.keptAnnounce)
      })
      await waitFor(() => {
        expect(clock.timers).toHaveLength(1)
      })
      act(() => {
        clock.timers[0]?.callback()
      })

      await screen.findByRole('heading', { level: 1, name: 'Namas 2' })
      expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
      await waitFor(() => {
        expect(status().textContent).toBe(`${t.keptNotice} ${t.powerChanged}`)
      })
    })

    it('tells the object page that everything was already stored when the dry run found no conflict', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id, { commit: committed(0) })
      parse.mockResolvedValue(cleanParsed)
      const clock = startClock()
      render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(status().textContent).toBe(t.noneAnnounce)
      })
      await waitFor(() => {
        expect(clock.timers).toHaveLength(1)
      })
      act(() => {
        clock.timers[0]?.callback()
      })

      await screen.findByRole('heading', { level: 1, name: 'Namas 2' })
      await waitFor(() => {
        expect(status().textContent).toBe(`${t.noneNotice} ${t.powerChanged}`)
      })
    })
  })

  describe('reduced motion', () => {
    it('draws the check mark with an animation when motion is allowed', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      installImportsApi(namas2Id)
      parse.mockResolvedValue(cleanParsed)
      render()

      await pickFile(user, language)
      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })

      const check = document.querySelector('[role="progressbar"] svg path')
      expect(check?.getAttribute('d')).toBe('M82 126 L108 152 L160 92')
      expect(cssOf(check ?? document.body)).toContain('animation')
    })

    it('shows a static full circle with the check and no animation, and still redirects at 1.5 s', async () => {
      const { user, commitGate, api } = runToSave()
      const { router } = render({ prefersReducedMotion: true })
      await pickFile(user, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(2)
      })
      const clock = startClock()

      commitGate.open()
      await waitFor(() => {
        expect(status().textContent).toBe(t.complete(2))
      })

      const check = document.querySelector('[role="progressbar"] svg path')
      expect(check?.getAttribute('d')).toBe('M82 126 L108 152 L160 92')
      expect(check?.getAttribute('stroke-dashoffset')).toBe('0')
      expect(cssOf(check ?? document.body)).not.toContain('animation')
      const circle = await findProgress(language)
      expect(circle.getAttribute('aria-valuenow')).toBe('4')
      await waitFor(() => {
        expect(clock.timers).toHaveLength(1)
      })
      expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}/import`)
      act(() => {
        clock.timers[0]?.callback()
      })
      expect(await screen.findByRole('heading', { level: 1, name: 'Namas 2' })).toBeTruthy()
    })
  })

  describe('only an idle screen takes a file', () => {
    it('ignores a dropped file and a chosen file while the first is read, with no message', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      const gate = createGate()
      parse.mockImplementation(async () => {
        await gate.wait
        return failedResult([{ kind: 'noReadings', count: 1, lines: [] }])
      })
      render()
      await pickFile(user, language)
      const circle = await findProgress(language)
      await waitFor(() => {
        expect(parse).toHaveBeenCalledTimes(1)
      })

      fireEvent.drop(circle, { dataTransfer: { files: [esoFile('b.csv')] } })
      fireEvent.drop(circle, { dataTransfer: { files: [esoFile('c.csv'), esoFile('d.csv')] } })
      await user.upload(screen.getByLabelText(t.fileInput), esoFile('e.csv'))

      expect(parse).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('alert')).toBeNull()
      gate.open()
      await settle()
    })

    it('ignores a dropped file after a parser error', async () => {
      const user = userEvent.setup()
      installConsumptionApi()
      parse.mockResolvedValue(failedResult([{ kind: 'noReadings', count: 1, lines: [] }]))
      render()
      await pickFile(user, language)
      await screen.findByRole('heading', { level: 2, name: t.fileErrorTitle })
      const circle = await findProgress(language)

      fireEvent.drop(circle, { dataTransfer: { files: [esoFile('b.csv'), esoFile('c.csv')] } })
      fireEvent.drop(circle, { dataTransfer: { files: [esoFile('b.csv')] } })

      expect(parse).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })

  describe('a file dropped beside the circle', () => {
    it('is kept from opening in the browser while the screen is mounted, and not afterwards', async () => {
      installConsumptionApi()
      const { unmount } = render()
      await findProgress(language)

      const dragOver = fireEvent.dragOver(window)
      const drop = fireEvent.drop(window, { dataTransfer: { files: [esoFile()] } })
      unmount()
      const dragOverAfter = fireEvent.dragOver(window)
      const dropAfter = fireEvent.drop(window, { dataTransfer: { files: [esoFile()] } })

      expect([dragOver, drop, dragOverAfter, dropAfter]).toEqual([false, false, true, true])
      expect(parse).not.toHaveBeenCalled()
    })
  })

  describe.each(leaveCases)('when %s while an answer is on its way', (_name, leave, path) => {
    it('changes nothing when the parser answers late', async () => {
      const user = userEvent.setup()
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const api = installImportsApi(namas2Id)
      const gate = createGate()
      parse.mockImplementation(async () => {
        await gate.wait
        return cleanParsed
      })
      const rendered = render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(parse).toHaveBeenCalledTimes(1)
      })

      await act(async () => {
        await leave(rendered)
      })
      gate.open()
      await settle()

      expect(rendered.router.state.location.pathname).toBe(path)
      expect(api.requests).toEqual([])
      expect(unhandled).not.toHaveBeenCalled()
    })

    it('changes nothing when the worker rejects late', async () => {
      const user = userEvent.setup()
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const gate = createGate()
      parse.mockImplementation(async () => {
        await gate.wait
        throw new Error('worker crashed')
      })
      const rendered = render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(parse).toHaveBeenCalledTimes(1)
      })

      await act(async () => {
        await leave(rendered)
      })
      gate.open()
      await settle()

      expect(rendered.router.state.location.pathname).toBe(path)
      expect(unhandled).not.toHaveBeenCalled()
    })

    it('changes nothing when the dry run answers late: no save follows', async () => {
      const user = userEvent.setup()
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const gate = createGate()
      const api = installImportsApi(namas2Id, {
        dryRun: async () => {
          await gate.wait
          return HttpResponse.json(cleanDryRun)
        },
      })
      parse.mockResolvedValue(cleanParsed)
      const rendered = render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(1)
      })

      await act(async () => {
        await leave(rendered)
      })
      gate.open()
      await settle()

      expect(rendered.router.state.location.pathname).toBe(path)
      expect(api.requests).toHaveLength(1)
      expect(unhandled).not.toHaveBeenCalled()
    })

    it('changes nothing when a dry run that found a conflict answers late', async () => {
      const user = userEvent.setup()
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const gate = createGate()
      const api = installImportsApi(namas2Id, {
        dryRun: async () => {
          await gate.wait
          return HttpResponse.json(conflictDryRun)
        },
      })
      parse.mockResolvedValue(cleanParsed)
      const rendered = render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(1)
      })

      await act(async () => {
        await leave(rendered)
      })
      gate.open()
      await settle()

      expect(screen.queryByRole('dialog')).toBeNull()
      expect(api.requests).toHaveLength(1)
      expect(unhandled).not.toHaveBeenCalled()
    })

    it('changes nothing when the save answers late: no redirect to the object', async () => {
      const user = userEvent.setup()
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const gate = createGate()
      const api = installImportsApi(namas2Id, {
        commit: async () => {
          await gate.wait
          return HttpResponse.json(committed(2))
        },
      })
      parse.mockResolvedValue(cleanParsed)
      const rendered = render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(2)
      })

      await act(async () => {
        await leave(rendered)
      })
      const clock = startClock()
      gate.open()
      await settle()

      expect(clock.timers).toEqual([])
      expect(rendered.router.state.location.pathname).toBe(path)
      expect(unhandled).not.toHaveBeenCalled()
    })

    it('changes nothing when a failed save answers late', async () => {
      const user = userEvent.setup()
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const gate = createGate()
      const api = installImportsApi(namas2Id, {
        commit: async () => {
          await gate.wait
          return HttpResponse.error()
        },
      })
      parse.mockResolvedValue(cleanParsed)
      const rendered = render()
      await pickFile(user, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(2)
      })

      await act(async () => {
        await leave(rendered)
      })
      gate.open()
      await settle()

      expect(screen.queryByRole('heading', { level: 2, name: t.failedTitle })).toBeNull()
      expect(rendered.router.state.location.pathname).toBe(path)
      expect(unhandled).not.toHaveBeenCalled()
    })
  })
})
