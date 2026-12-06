import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { selectSessionStatus } from '@wattwise/core'
import { createGate } from '@wattwise/core/testing'
import { installReadingsApi, leaveCases } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsSeries } from '@/testing/mocks/handlers/consumption-readings'
import {
  autumnReadings,
  fieldOf,
  named,
  objectPath,
  pinToday,
  readingsSection,
  readingsText,
  returnedReadings,
  rowTexts,
  waitForRows,
} from '@/testing/readings'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

const languages = ['en', 'lt'] as const
type User = ReturnType<typeof userEvent.setup>

// The router loads each page with a dynamic import. The first test of the file used to pay for
// transforming the object page's whole module graph (and `/about`, which the leave case opens)
// inside its own 4 s budget, which a loaded full-suite run could exceed. Load them once, up front,
// with a generous hook timeout, so each test measures only its own behaviour.
beforeAll(async () => {
  await Promise.all([import('./consumption-object'), import('./about')])
}, 60_000)

const removeListeners: (() => void)[] = []

/** Records unhandled rejections for the test; the listener is removed after it, pass or fail. */
const watchUnhandledRejections = () => {
  const unhandled = vi.fn()
  process.on('unhandledRejection', unhandled)
  removeListeners.push(() => process.off('unhandledRejection', unhandled))
  return unhandled
}

afterEach(() => {
  for (const remove of removeListeners.splice(0)) {
    remove()
  }
  vi.useRealTimers()
})

const render = (language: Language, width = 900) =>
  renderRoutesAt(routes, objectPath, { session: 'signedIn', language, width })

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

const edit = { en: { save: 'Save' }, lt: { save: 'Įrašyti' } } as const
const minusKwh = {
  en: ['0.500', '1.000', '1.500'],
  lt: ['0,500', '1,000', '1,500'],
} as const
const kwhLabel = { en: 'Energy, kWh', lt: 'Energija, kWh' } as const
const menuName = { en: 'Actions', lt: 'Veiksmai' } as const

describe.each(languages)('Late answers of the readings list in %s', (language) => {
  const t = readingsText[language]

  it('drops the answer of an earlier range when a newer range was shown in the meantime', async () => {
    pinToday()
    const gate = createGate()
    const api = installReadingsApi(autumnReadings(), {
      hold: ({ url }) => (url.searchParams.get('from') === '2025-10-25' ? gate.wait : undefined),
    })
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    const from = fieldOf(section, t.from)
    await user.clear(from)
    await user.type(from, '2025-10-25')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitFor(() => {
      expect(api.listRequests).toHaveLength(3)
    })

    await user.clear(from)
    await user.type(from, '2025-10-26')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitForRows(section, 25)
    gate.open()
    await settle()

    expect(rowTexts(section)).toHaveLength(25)
    expect(fieldOf(section, t.from).value).toBe('2025-10-26')
  })

  it('drops the answer of an energy type the user left before it arrived', async () => {
    pinToday()
    const gate = createGate()
    const api = installReadingsApi([...autumnReadings(), ...returnedReadings()], {
      hold: ({ url }) => (url.searchParams.get('energyType') === 'P-' ? gate.wait : undefined),
    })
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    // The user has chosen a range, so the controls stay while the other type loads.
    await user.click(within(section).getByRole('button', { name: t.show }))

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))
    await waitFor(() => {
      expect(api.listRequests).toHaveLength(3)
    })
    await user.click(within(section).getByRole('radio', { name: t.typePlus }))
    await waitForRows(section, 25)
    gate.open()
    await settle()

    expect([
      rowTexts(section).length,
      within(section).getByRole<HTMLInputElement>('radio', { name: t.typePlus }).checked,
    ]).toEqual([25, true])
  })

  it('keeps the energy type choices on screen while the other type opens', async () => {
    pinToday()
    const gate = createGate()
    const api = installReadingsApi([...autumnReadings(), ...returnedReadings()], {
      hold: ({ url }) => (url.searchParams.get('energyType') === 'P-' ? gate.wait : undefined),
    })
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    const minus = within(section).getByRole('radio', { name: t.typeMinus })

    await user.click(minus)
    await waitFor(() => {
      expect(api.listRequests).toHaveLength(3)
    })

    expect([
      within(section).queryByRole('radio', { name: t.typePlus }) === null,
      document.activeElement === minus,
    ]).toEqual([false, true])
    gate.open()
  })

  it('drops a next page that arrives after the energy type changed', async () => {
    pinToday()
    const gate = createGate()
    const api = installReadingsApi(
      [
        ...readingsSeries({
          energyType: 'P+',
          firstUtc: '2025-10-19T21:00:00Z',
          count: 7,
          resolutionMinutes: 60,
          kwh: (index) => 100 + index,
        }),
        ...returnedReadings(),
      ],
      {
        pageSize: 3,
        hold: ({ url }) =>
          url.searchParams.get('cursor') === '2025-10-19T23:00:00Z' ? gate.wait : undefined,
      },
    )
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)
    await user.click(within(section).getByRole('button', { name: t.loadMore }))
    await waitFor(() => {
      expect(api.listRequests.filter((url) => url.searchParams.has('cursor'))).toHaveLength(1)
    })

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))
    await waitForRows(section, 3)
    gate.open()
    await settle()

    expect(rowTexts(section).map((row) => row[1])).toEqual(minusKwh[language])
  })

  it.each(leaveCases)(
    'changes nothing when the opening answer arrives after %s',
    async (_name, leave, pathAfter, status) => {
      pinToday()
      const unhandled = watchUnhandledRejections()
      const gate = createGate()
      const api = installReadingsApi(autumnReadings(), {
        hold: () => gate.wait,
      })
      const rendered = render(language)
      await waitFor(() => {
        expect(api.listRequests).toHaveLength(1)
      })

      await leave(rendered)
      gate.open()
      await settle()

      expect([
        rendered.router.state.location.pathname,
        selectSessionStatus(rendered.store.getState()),
        api.listRequests.length,
        unhandled.mock.calls.length,
      ]).toEqual([pathAfter, status, 1, 0])
    },
  )
})

describe.each(languages)('Late answers of a write in %s', (language) => {
  const t = readingsText[language]

  const openEditDialog = async (user: User, section: HTMLElement) => {
    await user.click(
      within(section).getByRole('button', {
        name: named(t.rowActions(t.sample26a)),
      }),
    )
    const menu = await screen.findByRole('menu', { name: menuName[language] })
    await user.click(within(menu).getByRole('menuitem', { name: t.edit }))
    return screen.findByRole('dialog')
  }

  it('leaves the list cache alone when a "reading is gone" answer arrives after the page was left', async () => {
    pinToday()
    const unhandled = watchUnhandledRejections()
    const gate = createGate()
    const api = installReadingsApi(autumnReadings(), {
      hold: ({ method }) => (method === 'PUT' ? gate.wait : undefined),
    })
    const user = userEvent.setup()
    const { router } = render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    const dialog = await openEditDialog(user, section)
    // Another tab deleted the reading: the held PUT will answer 404.
    api.replaceStored(autumnReadings().filter((_reading, index) => index !== 27))
    await user.click(within(dialog).getByRole('button', { name: edit[language].save }))
    await waitFor(() => {
      expect(api.requests).toHaveLength(1)
    })
    const listRequests = api.listRequests.length

    await act(async () => {
      await router.navigate('/about')
    })
    gate.open()
    await settle()
    await act(async () => {
      await router.navigate(-1)
    })
    await screen.findByRole('heading', { level: 2, name: t.region })
    await settle()

    // The cache the page left behind answers the page that comes back: the late 404 did not
    // invalidate it, so no request is sent.
    expect([api.listRequests.length, unhandled.mock.calls.length]).toEqual([listRequests, 0])
  })

  it('leaves the page alone when a delete answers after the page was left', async () => {
    pinToday()
    const unhandled = watchUnhandledRejections()
    const gate = createGate()
    const api = installReadingsApi(autumnReadings(), {
      hold: ({ method }) => (method === 'DELETE' ? gate.wait : undefined),
    })
    const user = userEvent.setup()
    const { router } = render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    await user.click(
      within(section).getByRole('button', { name: named(t.rowActions(t.sample26a)) }),
    )
    const menu = await screen.findByRole('menu', { name: menuName[language] })
    await user.click(within(menu).getByRole('menuitem', { name: t.delete }))
    const dialog = await screen.findByRole('dialog')
    api.replaceStored(autumnReadings().filter((_reading, index) => index !== 27))
    await user.click(within(dialog).getByRole('button', { name: t.delete }))
    await waitFor(() => {
      expect(api.requests).toHaveLength(1)
    })
    const listRequests = api.listRequests.length

    await act(async () => {
      await router.navigate('/about')
    })
    gate.open()
    await settle()
    await act(async () => {
      await router.navigate(-1)
    })
    await screen.findByRole('heading', { level: 2, name: t.region })
    await settle()

    expect([api.listRequests.length, unhandled.mock.calls.length]).toEqual([listRequests, 0])
  })

  it.each(leaveCases.slice(1))(
    'changes nothing when a write answers after %s',
    async (_name, leave, pathAfter, status) => {
      pinToday()
      const unhandled = watchUnhandledRejections()
      const gate = createGate()
      const api = installReadingsApi(autumnReadings(), {
        hold: ({ method }) => (method === 'PUT' ? gate.wait : undefined),
      })
      const user = userEvent.setup()
      const rendered = render(language)
      const section = await readingsSection(t.region)
      await waitForRows(section, 25)
      const dialog = await openEditDialog(user, section)
      api.replaceStored(autumnReadings().filter((_reading, index) => index !== 27))
      await user.click(within(dialog).getByRole('button', { name: edit[language].save }))
      await waitFor(() => {
        expect(api.requests).toHaveLength(1)
      })

      await leave(rendered)
      gate.open()
      await settle()

      expect([
        rendered.router.state.location.pathname,
        selectSessionStatus(rendered.store.getState()),
        unhandled.mock.calls.length,
      ]).toEqual([pathAfter, status, 0])
    },
  )

  it('keeps the typed energy of an edit while a slow answer is on its way', async () => {
    pinToday()
    const gate = createGate()
    const api = installReadingsApi(autumnReadings(), {
      hold: ({ method }) => (method === 'PUT' ? gate.wait : undefined),
    })
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    const dialog = await openEditDialog(user, section)
    await user.clear(within(dialog).getByLabelText(kwhLabel[language]))
    await user.type(within(dialog).getByLabelText(kwhLabel[language]), '5')

    await user.click(within(dialog).getByRole('button', { name: edit[language].save }))
    await waitFor(() => {
      expect(api.requests).toHaveLength(1)
    })

    expect([
      within(dialog).getByLabelText<HTMLInputElement>(kwhLabel[language]).value,
      dialog.getAttribute('aria-busy'),
    ]).toEqual(['5', 'true'])
    gate.open()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
