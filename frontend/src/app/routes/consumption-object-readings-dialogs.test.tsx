import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGate, problemResponse } from '@wattwise/core/testing'
import { selectSessionStatus } from '@wattwise/core'
import { installReadingsApi, leaveCases } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsSeries, readingsUrl } from '@/testing/mocks/handlers/consumption-readings'
import type {
  InstallReadingsOptions,
  ReadingFixture,
} from '@/testing/mocks/handlers/consumption-readings'
import { server } from '@/testing/mocks/server'
import {
  autumnReadings,
  named,
  objectPath,
  pinToday,
  readingsSection,
  readingsText,
  waitForRows,
} from '@/testing/readings'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

const languages = ['en', 'lt'] as const
type User = ReturnType<typeof userEvent.setup>

afterEach(() => {
  vi.useRealTimers()
})

const render = (language: Language, width: number) =>
  renderRoutesAt(routes, objectPath, { session: 'signedIn', language, width })

const text = {
  en: {
    addTitle: 'Add a reading',
    date: 'Date',
    resolutionGroup: 'Resolution',
    quarter: '15 minutes',
    hour: '1 hour',
    time: 'Time',
    kwh: 'Energy, kWh',
    policyGroup: 'If a reading is already stored',
    fillMissing: 'Keep stored (fill missing)',
    overwrite: 'Overwrite',
    submit: 'Add',
    save: 'Save',
    unchanged:
      'A reading is already stored at that time, so nothing was added. Choose Overwrite to replace it.',
    editTitle: (time: string) => `Edit the reading of ${time}`,
    deleteTitle: (time: string) => `Delete the reading of ${time}?`,
    rangeTitle: 'Delete 25 P+ readings from Oct 26, 2025 to Oct 26, 2025?',
    menu: 'Actions',
    kwhPrefilled: '1234.5',
    sampleStored: 'Oct 20, 2025, 12:00 AM GMT+3',
    languageTag: 'en',
    emptyFrom: '2025-01-01',
    emptyTo: '2025-01-02',
    replaced: 'Reading replaced for Oct 26, 2025, 12:00 AM GMT+3.',
  },
  lt: {
    addTitle: 'Pridėti rodmenį',
    date: 'Data',
    resolutionGroup: 'Raiška',
    quarter: '15 minučių',
    hour: '1 valanda',
    time: 'Laikas',
    kwh: 'Energija, kWh',
    policyGroup: 'Jei rodmuo jau išsaugotas',
    fillMissing: 'Palikti išsaugotą (užpildyti trūkstamus)',
    overwrite: 'Perrašyti',
    submit: 'Pridėti',
    save: 'Įrašyti',
    unchanged:
      'Tuo metu rodmuo jau išsaugotas, todėl nieko nepridėta. Pasirinkite „Perrašyti“, kad jį pakeistumėte.',
    editTitle: (time: string) => `Redaguoti rodmenį: ${time}`,
    deleteTitle: (time: string) => `Ištrinti rodmenį: ${time}?`,
    rangeTitle: 'Ištrinti 25 P+ rodmenis nuo 2025-10-26 iki 2025-10-26?',
    menu: 'Veiksmai',
    kwhPrefilled: '1234,5',
    sampleStored: '2025-10-20 00:00 GMT+3',
    languageTag: 'lt',
    emptyFrom: '2025-01-01',
    emptyTo: '2025-01-02',
    replaced: 'Rodmuo pakeistas: 2025-10-26 00:00 GMT+3.',
  },
} as const

const openPage = async (
  language: Language,
  width: number,
  fixtures: ReadingFixture[],
  rows: number,
  options?: InstallReadingsOptions,
) => {
  pinToday()
  const api = installReadingsApi(fixtures, options)
  const rendered = render(language, width)
  const section = await readingsSection(readingsText[language].region)
  await waitForRows(section, rows)
  return { api, section, rendered }
}

const openAutumn = (language: Language, width = 900, options?: InstallReadingsOptions) =>
  openPage(language, width, autumnReadings(), 25, options)

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

const chooseFromMenu = async (
  user: User,
  section: HTMLElement,
  language: Language,
  sample: string,
  item: 'edit' | 'delete',
) => {
  const t = readingsText[language]
  await user.click(within(section).getByRole('button', { name: named(t.rowActions(sample)) }))
  const menu = await screen.findByRole('menu', { name: text[language].menu })
  await user.click(within(menu).getByRole('menuitem', { name: t[item] }))
}

const kinds = ['add', 'edit', 'delete', 'deleteRange'] as const
type Kind = (typeof kinds)[number]

// Opens the dialog of one kind on the autumn data and gives its element.
const openDialog = async (
  kind: Kind,
  user: User,
  section: HTMLElement,
  language: Language,
): Promise<HTMLElement> => {
  const t = readingsText[language]
  const x = text[language]
  if (kind === 'add') {
    await user.click(within(section).getByRole('button', { name: t.add }))
    return screen.findByRole('dialog', { name: x.addTitle })
  }
  if (kind === 'deleteRange') {
    await user.click(within(section).getByRole('button', { name: t.deleteRange }))
    return screen.findByRole('dialog', { name: x.rangeTitle })
  }
  await chooseFromMenu(user, section, language, t.sample26a, kind)
  const title = kind === 'edit' ? x.editTitle(t.sample26a) : x.deleteTitle(t.sample26a)
  return screen.findByRole('dialog', { name: named(title) })
}

// The name of the button that sends the request of the dialog of that kind.
const submitName = (kind: Kind, language: Language) => {
  if (kind === 'add') {
    return text[language].submit
  }
  return kind === 'edit' ? text[language].save : readingsText[language].delete
}

// The press that sends the request of the dialog of that kind.
const submitDialog = async (kind: Kind, user: User, dialog: HTMLElement, language: Language) => {
  const x = text[language]
  if (kind === 'add') {
    await user.type(within(dialog).getByLabelText(x.kwh), '1')
    await user.click(within(dialog).getByRole('button', { name: x.submit }))
    return
  }
  await user.click(within(dialog).getByRole('button', { name: submitName(kind, language) }))
}

// A one-time 500 for the dialog's request, ahead of the stateful handlers.
const failOnce = (kind: Kind) => {
  const answer = () => problemResponse({ status: 500, code: 'General.Unexpected' })
  const once = { once: true }
  if (kind === 'add') {
    server.use(http.post(readingsUrl(':id'), answer, once))
  } else if (kind === 'edit') {
    server.use(http.put(readingsUrl(':id'), answer, once))
  } else if (kind === 'delete') {
    server.use(http.delete(readingsUrl(':id'), answer, once))
  } else {
    server.use(http.delete(readingsUrl(':id', '/range'), answer, once))
  }
}

const noDialog = async () => {
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull()
  })
}

describe.each(languages)('Closing the dialogs of the readings in %s', (language) => {
  it.each(kinds)('closes the %s dialog on Escape', async (kind) => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    await openDialog(kind, user, section, language)

    await user.keyboard('{Escape}')

    await noDialog()
    expect(api.requests).toEqual([])
  })

  it.each(kinds)('closes the %s dialog on a click outside it', async (kind) => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const dialog = await openDialog(kind, user, section, language)
    const outside = dialog.closest('.MuiDialog-container')
    expect(outside).not.toBeNull()

    if (outside !== null) {
      await user.click(outside)
    }

    await noDialog()
    expect(api.requests).toEqual([])
  })

  it.each(kinds)(
    'keeps the %s dialog, marked busy, on Escape while its request is on the way',
    async (kind) => {
      const gate = createGate()
      const user = userEvent.setup()
      const { api, section } = await openAutumn(language, 900, {
        hold: ({ method }) => (method === 'GET' ? undefined : gate.wait),
      })
      const dialog = await openDialog(kind, user, section, language)
      await submitDialog(kind, user, dialog, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(1)
      })

      await user.keyboard('{Escape}')

      expect([screen.queryByRole('dialog') === dialog, dialog.getAttribute('aria-busy')]).toEqual([
        true,
        'true',
      ])
      gate.open()
      await noDialog()
    },
  )

  it.each(kinds)(
    'keeps the %s dialog on a click outside it while its request is on the way',
    async (kind) => {
      const gate = createGate()
      const user = userEvent.setup()
      const { api, section } = await openAutumn(language, 900, {
        hold: ({ method }) => (method === 'GET' ? undefined : gate.wait),
      })
      const dialog = await openDialog(kind, user, section, language)
      await submitDialog(kind, user, dialog, language)
      await waitFor(() => {
        expect(api.requests).toHaveLength(1)
      })
      const outside = dialog.closest('.MuiDialog-container')

      if (outside !== null) {
        await user.click(outside)
      }

      expect(screen.queryByRole('dialog') === dialog).toBe(true)
      gate.open()
      await noDialog()
    },
  )
})

// A write that succeeds after the page was left or the user signed out. The mounted guards of the
// dialogs keep the late answer from calling the closed page back; what the user can see is that
// nothing happens: no new path, no new session state, no unhandled rejection, and the page that
// comes back shows the stored write and no stale notice.
describe.each(languages)('A late success of a dialog write in %s', (language) => {
  const t = readingsText[language]

  it.each(kinds.flatMap((kind) => leaveCases.map((leaveCase) => [kind, ...leaveCase] as const)))(
    'changes nothing when the %s answers after %s',
    async (kind, _name, leave, pathAfter, status) => {
      const unhandled = vi.fn()
      process.on('unhandledRejection', unhandled)
      try {
        const gate = createGate()
        const user = userEvent.setup()
        const { api, section, rendered } = await openAutumn(language, 900, {
          hold: ({ method }) => (method === 'GET' ? undefined : gate.wait),
        })
        const dialog = await openDialog(kind, user, section, language)
        await submitDialog(kind, user, dialog, language)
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
          screen.queryByRole('dialog'),
        ]).toEqual([pathAfter, status, 0, null])
      } finally {
        process.off('unhandledRejection', unhandled)
      }
    },
  )

  it('shows no stale notice when the page comes back after a delete answered late', async () => {
    const gate = createGate()
    const user = userEvent.setup()
    const { api, section, rendered } = await openAutumn(language, 900, {
      hold: ({ method }) => (method === 'GET' ? undefined : gate.wait),
    })
    const dialog = await openDialog('delete', user, section, language)
    await submitDialog('delete', user, dialog, language)
    await waitFor(() => {
      expect(api.requests).toHaveLength(1)
    })

    await act(async () => {
      await rendered.router.navigate('/about')
    })
    gate.open()
    await settle()
    await act(async () => {
      await rendered.router.navigate(-1)
    })
    const back = await readingsSection(t.region)

    await waitForRows(back, 24)
    expect(within(back).getByRole('status', { hidden: true }).textContent).toBe('')
  })
})

describe.each(languages)('A retry in the dialogs of the readings in %s', (language) => {
  const t = readingsText[language]

  it.each(kinds)('clears the old message of the %s dialog when the retry starts', async (kind) => {
    const gate = createGate()
    let holdWrites = false
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language, 900, {
      hold: ({ method }) => (method === 'GET' || !holdWrites ? undefined : gate.wait),
    })
    failOnce(kind)
    const dialog = await openDialog(kind, user, section, language)
    await submitDialog(kind, user, dialog, language)
    await within(dialog).findByText(t.unexpected)
    holdWrites = true

    await user.click(within(dialog).getByRole('button', { name: submitName(kind, language) }))
    await waitFor(() => {
      expect(api.requests).toHaveLength(1)
    })

    expect(within(dialog).queryByText(t.unexpected)).toBeNull()
    gate.open()
    await noDialog()
  })

  it('removes the "already stored" message of the add dialog when a later try fails', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog('add', user, section, language)
    await user.click(within(dialog).getByRole('radio', { name: text[language].fillMissing }))
    await user.type(within(dialog).getByLabelText(text[language].kwh), '1')
    await user.click(within(dialog).getByRole('button', { name: text[language].submit }))
    await within(dialog).findByText(text[language].unchanged)
    failOnce('add')

    await user.click(within(dialog).getByRole('button', { name: text[language].submit }))

    expect([
      await within(dialog)
        .findByText(t.unexpected)
        .then(() => true),
      within(dialog).queryByText(text[language].unchanged),
    ]).toEqual([true, null])
  })

  it('removes the "already stored" message of the add dialog when a later try succeeds', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog('add', user, section, language)
    await user.click(within(dialog).getByRole('radio', { name: text[language].fillMissing }))
    await user.type(within(dialog).getByLabelText(text[language].kwh), '1')
    await user.click(within(dialog).getByRole('button', { name: text[language].submit }))
    await within(dialog).findByText(text[language].unchanged)
    await user.click(within(dialog).getByRole('radio', { name: text[language].overwrite }))

    await user.click(within(dialog).getByRole('button', { name: text[language].submit }))

    expect(await within(section).findByText(named(text[language].replaced))).toBeTruthy()
    expect(screen.queryByText(text[language].unchanged)).toBeNull()
  })
})

describe.each(languages)('The add dialog in %s', (language) => {
  const t = readingsText[language]
  const x = text[language]

  it('opens without the "already stored" message', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)

    const dialog = await openDialog('add', user, section, language)

    expect(within(dialog).queryByText(x.unchanged)).toBeNull()
  })

  it('gives the date field the language of the app', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)

    const dialog = await openDialog('add', user, section, language)

    expect(within(dialog).getByLabelText(x.date).getAttribute('lang')).toBe(x.languageTag)
  })

  it('names the resolution and the policy choices as groups', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog('add', user, section, language)

    expect([
      within(dialog)
        .getByRole('radiogroup', { name: x.resolutionGroup })
        .querySelectorAll('input[type="radio"]').length,
      within(dialog)
        .getByRole('radiogroup', { name: x.policyGroup })
        .querySelectorAll('input[type="radio"]').length,
    ]).toEqual([2, 2])
  })

  it('does not mark the time choice invalid while it has no error', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog('add', user, section, language)

    expect(within(dialog).getByLabelText(x.time).getAttribute('aria-invalid')).toBe('false')
  })

  it('asks for the decimal keyboard on the energy field', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog('add', user, section, language)

    expect(within(dialog).getByLabelText(x.kwh).getAttribute('inputmode')).toBe('decimal')
  })

  it('sends 60 minutes after the user picked 15 and went back to 1 hour', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const dialog = await openDialog('add', user, section, language)

    await user.click(within(dialog).getByRole('radio', { name: x.quarter }))
    await user.click(within(dialog).getByRole('radio', { name: x.hour }))
    await user.type(within(dialog).getByLabelText(x.kwh), '1')
    await user.click(within(dialog).getByRole('button', { name: x.submit }))

    await waitFor(() => {
      expect(api.requests).toEqual([
        {
          method: 'POST',
          search: '',
          query: {},
          body: {
            energyType: 'P+',
            startUtc: '2025-10-25T21:00:00Z',
            resolutionMinutes: 60,
            kwh: 1,
            conflictPolicy: 'overwrite',
          },
        },
      ])
    })
  })

  it('opens with 15 minutes chosen when the readings seen were quarters, even for an empty range', async () => {
    const user = userEvent.setup()
    const { section } = await openPage(
      language,
      900,
      readingsSeries({
        energyType: 'P+',
        firstUtc: '2025-10-19T21:00:00Z',
        count: 8,
        resolutionMinutes: 15,
      }),
      8,
    )
    const from = within(section).getByLabelText<HTMLInputElement>(t.from)
    await user.clear(from)
    await user.type(from, x.emptyFrom)
    const to = within(section).getByLabelText<HTMLInputElement>(t.to)
    await user.clear(to)
    await user.type(to, x.emptyTo)
    await user.click(within(section).getByRole('button', { name: t.show }))
    await within(section).findByText(t.emptyRange)

    const dialog = await openDialog('add', user, section, language)

    expect([
      within(dialog).getByRole<HTMLInputElement>('radio', { name: x.quarter }).checked,
      within(dialog).getByRole<HTMLInputElement>('radio', { name: x.hour }).checked,
    ]).toEqual([true, false])
  })
})

describe.each(languages)('The edit dialog in %s', (language) => {
  const t = readingsText[language]
  const x = text[language]
  const stored = () =>
    readingsSeries({
      energyType: 'P+',
      firstUtc: '2025-10-19T21:00:00Z',
      count: 1,
      resolutionMinutes: 60,
      kwh: () => 1234.5,
    })

  it('fills the energy without a thousands separator', async () => {
    const user = userEvent.setup()
    const { section } = await openPage(language, 900, stored(), 1)
    await chooseFromMenu(user, section, language, x.sampleStored, 'edit')

    const dialog = await screen.findByRole('dialog', {
      name: named(x.editTitle(x.sampleStored)),
    })

    expect(within(dialog).getByLabelText<HTMLInputElement>(x.kwh).value).toBe(x.kwhPrefilled)
  })

  it('sends 1234.5 when Save is pressed with the prefilled text unchanged', async () => {
    const user = userEvent.setup()
    const { api, section } = await openPage(language, 900, stored(), 1)
    await chooseFromMenu(user, section, language, x.sampleStored, 'edit')
    const dialog = await screen.findByRole('dialog', {
      name: named(x.editTitle(x.sampleStored)),
    })

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    await waitFor(() => {
      expect(api.requests).toEqual([
        {
          method: 'PUT',
          search: '',
          query: {},
          body: { energyType: 'P+', startUtc: '2025-10-19T21:00:00+00:00', kwh: 1234.5 },
        },
      ])
    })
  })

  it('asks for the decimal keyboard on the energy field', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')

    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })

    expect(within(dialog).getByLabelText(x.kwh).getAttribute('inputmode')).toBe('decimal')
  })

  it.each([
    [360, true],
    [900, false],
  ])('is full screen only under 600 px: at %i px, %s', async (width, fullScreen) => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language, width)
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')

    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
    await settle()

    expect(dialog.classList.contains('MuiDialog-paperFullScreen')).toBe(fullScreen)
  })
})

describe.each(languages)('The groups of the readings controls in %s', (language) => {
  const t = readingsText[language]

  it('names the range form', async () => {
    const { section } = await openAutumn(language)

    expect(within(section).getByRole('form', { name: t.rangeForm }).tagName).toBe('FORM')
  })

  it('names the energy type choice', async () => {
    const { section } = await openAutumn(language)

    expect(
      within(section)
        .getByRole('radiogroup', { name: t.energyType })
        .querySelectorAll('input[type="radio"]').length,
    ).toBe(2)
  })
})
