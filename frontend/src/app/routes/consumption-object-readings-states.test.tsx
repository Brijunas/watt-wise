import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGate, problemResponse } from '@wattwise/core/testing'
import { installReadingsApi } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsSeries, readingsUrl } from '@/testing/mocks/handlers/consumption-readings'
import type { InstallReadingsOptions } from '@/testing/mocks/handlers/consumption-readings'
import { server } from '@/testing/mocks/server'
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
  tableRegion,
  waitForRows,
} from '@/testing/readings'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

const languages = ['en', 'lt'] as const
type User = ReturnType<typeof userEvent.setup>

afterEach(() => {
  vi.useRealTimers()
})

const render = (language: Language, width = 900) =>
  renderRoutesAt(routes, objectPath, { session: 'signedIn', language, width })

const text = {
  en: {
    validationFailed: 'Some of the entered values are not valid. Check them and try again.',
    menu: 'Actions',
    editTitle: (time: string) => `Edit the reading of ${time}`,
    deleteTitle: (time: string) => `Delete the reading of ${time}?`,
    kwh: 'Energy, kWh',
    save: 'Save',
    edited: '30.5',
    editedShown: '30.500',
    first: 'Oct 20, 2025, 12:00 AM GMT+3',
    s6of6: 'Showing 6 of 6 readings',
    s6of7: 'Showing 6 of 7 readings',
    day25: 'Oct 25, 2025',
    day20: '2025-10-20',
    lastDay: '2025-10-26',
  },
  lt: {
    validationFailed:
      'Kai kurios įvestos reikšmės neteisingos. Patikrinkite jas ir bandykite dar kartą.',
    menu: 'Veiksmai',
    editTitle: (time: string) => `Redaguoti rodmenį: ${time}`,
    deleteTitle: (time: string) => `Ištrinti rodmenį: ${time}?`,
    kwh: 'Energija, kWh',
    save: 'Įrašyti',
    edited: '30,5',
    editedShown: '30,500',
    first: '2025-10-20 00:00 GMT+3',
    s6of6: 'Rodoma 6 iš 6 rodmenų',
    s6of7: 'Rodoma 6 iš 7 rodmenų',
    day25: '2025-10-25',
    day20: '2025-10-20',
    lastDay: '2025-10-26',
  },
} as const

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

// A 500 for the first list request that matches. MSW's `once` is spent by any request that reaches
// the handler, matching or not, so the handler keeps its own flag.
const failOnceWith = (match: (url: URL) => boolean) => {
  let failed = false
  server.use(
    http.get(readingsUrl(':id'), ({ request }) => {
      if (failed || !match(new URL(request.url))) {
        return undefined
      }
      failed = true
      return problemResponse({ status: 500, code: 'General.Unexpected' })
    }),
  )
}

const openAutumn = async (
  language: Language,
  options?: InstallReadingsOptions,
  extra = returnedReadings(),
) => {
  pinToday()
  const api = installReadingsApi([...autumnReadings(), ...extra], options)
  render(language)
  const section = await readingsSection(readingsText[language].region)
  return { api, section }
}

describe.each(languages)('Failed loads of the readings in %s', (language) => {
  const t = readingsText[language]
  const x = text[language]

  it('offers Try again when the first look fails, and shows the readings after it', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    failOnceWith(() => true)
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await within(section).findByText(t.unexpected)

    await user.click(within(section).getByRole('button', { name: t.retry }))

    await waitForRows(section, 25)
    expect(within(section).queryByText(t.unexpected)).toBeNull()
  })

  it('keeps the energy type choices when the other type fails to open, and recovers on Try again', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await waitForRows(section, 25)
    failOnceWith((url) => url.searchParams.get('energyType') === 'P-')

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))
    await within(section).findByText(t.unexpected)

    expect([
      within(section).getByRole<HTMLInputElement>('radio', { name: t.typeMinus }).checked,
      within(section).getByRole('button', { name: t.retry }).tagName,
    ]).toEqual([true, 'BUTTON'])
    await user.click(within(section).getByRole('button', { name: t.retry }))
    await waitForRows(section, 3)
    expect(within(section).queryByText(t.unexpected)).toBeNull()
  })

  it('shows the readings again after Try again when reading the list after a save failed', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await waitForRows(section, 25)
    await user.click(
      within(section).getByRole('button', { name: named(t.rowActions(t.sample26b)) }),
    )
    const menu = await screen.findByRole('menu', { name: x.menu })
    await user.click(within(menu).getByRole('menuitem', { name: t.edit }))
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26b)) })
    await user.clear(within(dialog).getByLabelText(x.kwh))
    await user.type(within(dialog).getByLabelText(x.kwh), x.edited)
    server.use(http.get(readingsUrl(':id'), () => HttpResponse.error(), { once: true }))
    await user.click(within(dialog).getByRole('button', { name: x.save }))
    await within(section).findByText(t.network)

    await user.click(within(section).getByRole('button', { name: t.retry }))

    await waitFor(() => {
      expect(rowTexts(section)[4]).toEqual(['03:00 GMT+2', x.editedShown, t.manual, ''])
    })
    expect(within(section).queryByText(t.network)).toBeNull()
  })

  it.each(['energyType', 'cursor'])(
    'offers Try again for a 400 about %s, which no field of the form shows',
    async (field) => {
      pinToday()
      installReadingsApi(autumnReadings())
      // `once` would be spent by the request that does not match, so the handler counts itself.
      let answered = false
      server.use(
        http.get(readingsUrl(':id'), ({ request }) => {
          if (answered || new URL(request.url).searchParams.get('from') !== x.lastDay) {
            return undefined
          }
          answered = true
          return problemResponse({
            status: 400,
            code: 'Validation.Failed',
            errors: { [field]: ['Not valid.'] },
          })
        }),
      )
      const user = userEvent.setup()
      render(language)
      const section = await readingsSection(t.region)
      await within(section).findByText(x.validationFailed)

      await user.click(within(section).getByRole('button', { name: t.retry }))

      await waitForRows(section, 25)
    },
  )
})

describe.each(languages)('Busy markers of the readings in %s', (language) => {
  const t = readingsText[language]

  it('shows no energy type choices and no range fields while the first look is on its way', async () => {
    const gate = createGate()
    const { section } = await openAutumn(language, { hold: () => gate.wait })

    const during = [
      within(section).queryAllByRole('radio').length,
      within(section).queryAllByRole('textbox').length,
    ]
    gate.open()
    await waitForRows(section, 25)

    expect([during, within(section).getAllByRole('radio').length]).toEqual([[0, 0], 2])
  })

  it('marks the region busy while the first look is on its way, and not after', async () => {
    const gate = createGate()
    const { section } = await openAutumn(language, { hold: () => gate.wait })

    const busyWhileLoading = section.querySelectorAll('[aria-busy="true"]').length
    gate.open()
    await waitForRows(section, 25)

    expect([busyWhileLoading, section.querySelectorAll('[aria-busy="true"]').length]).toEqual([
      1, 0,
    ])
  })

  it('marks the list busy while the other energy type opens', async () => {
    const gate = createGate()
    const user = userEvent.setup()
    const { section } = await openAutumn(language, {
      hold: ({ url }) => (url.searchParams.get('energyType') === 'P-' ? gate.wait : undefined),
    })
    await waitForRows(section, 25)

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))
    await waitFor(() => {
      expect(section.querySelectorAll('[aria-busy="true"]').length).toBe(1)
    })

    gate.open()
    await waitForRows(section, 3)
    expect(section.querySelectorAll('[aria-busy="true"]').length).toBe(0)
  })

  it('keeps the From and To of the shown day while the other energy type opens', async () => {
    const gate = createGate()
    const user = userEvent.setup()
    const { section } = await openAutumn(language, {
      hold: ({ url }) => (url.searchParams.get('energyType') === 'P-' ? gate.wait : undefined),
    })
    await waitForRows(section, 25)

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))
    await waitFor(() => {
      expect(section.querySelectorAll('[aria-busy="true"]').length).toBe(1)
    })
    const whileOpening = [fieldOf(section, t.from).value, fieldOf(section, t.to).value]
    gate.open()
    await waitForRows(section, 3)

    expect([whileOpening, [fieldOf(section, t.from).value, fieldOf(section, t.to).value]]).toEqual([
      ['2025-10-26', '2025-10-26'],
      ['2025-10-20', '2025-10-20'],
    ])
  })
})

// Seven hourly readings on 20 October 2025 (UTC+3: 00:00 to 06:00), three to a page, kWh 1 to 7.
const sevenReadings = () =>
  readingsSeries({
    energyType: 'P+',
    firstUtc: '2025-10-19T21:00:00Z',
    count: 7,
    resolutionMinutes: 60,
    kwh: (index) => index + 1,
  })

describe.each(languages)('Several pages of the readings, then a write, in %s', (language) => {
  const t = readingsText[language]
  const x = text[language]
  // The decimal separator: a kWh always shows three decimals.
  const p = { en: '.', lt: ',' }[language]

  const openPaged = async (loadedPages: number) => {
    pinToday()
    const api = installReadingsApi(sevenReadings(), { pageSize: 3 })
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)
    for (let page = 2; page <= loadedPages; page += 1) {
      await user.click(within(section).getByRole('button', { name: t.loadMore }))
      await waitForRows(section, Math.min(page * 3, 7))
    }
    return { api, section, user }
  }

  const deleteFirstRow = async (user: User, section: HTMLElement) => {
    await user.click(within(section).getByRole('button', { name: named(t.rowActions(x.first)) }))
    const menu = await screen.findByRole('menu', { name: x.menu })
    await user.click(within(menu).getByRole('menuitem', { name: t.delete }))
    const dialog = await screen.findByRole('dialog', { name: named(x.deleteTitle(x.first)) })
    await user.click(within(dialog).getByRole('button', { name: t.delete }))
  }

  const timesAndKwh = (section: HTMLElement) => rowTexts(section).map((row) => [row[0], row[1]])

  it('reads the pages again with no gap and no repeat after a delete on the first page', async () => {
    const { section, user } = await openPaged(2)

    await deleteFirstRow(user, section)

    await waitFor(() => {
      expect(timesAndKwh(section)).toEqual([
        ['01:00', `2${p}000`],
        ['02:00', `3${p}000`],
        ['03:00', `4${p}000`],
        ['04:00', `5${p}000`],
        ['05:00', `6${p}000`],
        ['06:00', `7${p}000`],
      ])
    })
    expect([
      within(section).getByText(named(x.s6of6)).tagName,
      within(section).queryByRole('button', { name: t.loadMore }),
    ]).toEqual(['P', null])
  })

  it('drops the page that is no longer there when a delete shortens three pages to two', async () => {
    const { api, section, user } = await openPaged(3)

    await deleteFirstRow(user, section)

    await waitFor(() => {
      expect(timesAndKwh(section)).toHaveLength(6)
    })
    // A page that is not there any more must not come back a moment later, nor ask for a page
    // with a cursor that is not a time.
    await settle()
    expect([
      timesAndKwh(section).map((row) => row[1]),
      within(section).getByText(named(x.s6of6)).tagName,
      within(section).queryByRole('button', { name: t.loadMore }),
      api.listRequests
        .map((url) => url.searchParams.get('cursor'))
        .filter((cursor) => cursor !== null && !cursor.endsWith('Z')),
    ]).toEqual([
      [`2${p}000`, `3${p}000`, `4${p}000`, `5${p}000`, `6${p}000`, `7${p}000`],
      'P',
      null,
      [],
    ])
  })

  it('shows every page again when a chain that shrank to one page grows back', async () => {
    const { api, section, user } = await openPaged(3)
    const editFirstRow = async () => {
      await user.click(within(section).getByRole('button', { name: named(t.rowActions(x.first)) }))
      const menu = await screen.findByRole('menu', { name: x.menu })
      await user.click(within(menu).getByRole('menuitem', { name: t.edit }))
      const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(x.first)) })
      await user.click(within(dialog).getByRole('button', { name: x.save }))
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull()
      })
    }
    api.replaceStored(sevenReadings().slice(0, 3))
    await editFirstRow()
    await waitForRows(section, 3)

    api.replaceStored(sevenReadings())
    await editFirstRow()

    await waitForRows(section, 7)
    await settle()
    expect([
      timesAndKwh(section).map((row) => row[1]),
      within(section).queryByRole('button', { name: t.loadMore }),
    ]).toEqual([
      [`1${p}000`, `2${p}000`, `3${p}000`, `4${p}000`, `5${p}000`, `6${p}000`, `7${p}000`],
      null,
    ])
  })

  it('keeps the same rows, the total and Load more after an edit on the first page', async () => {
    const { section, user } = await openPaged(2)
    await user.click(within(section).getByRole('button', { name: named(t.rowActions(x.first)) }))
    const menu = await screen.findByRole('menu', { name: x.menu })
    await user.click(within(menu).getByRole('menuitem', { name: t.edit }))
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(x.first)) })
    await user.clear(within(dialog).getByLabelText(x.kwh))
    await user.type(within(dialog).getByLabelText(x.kwh), '10')

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    await waitFor(() => {
      expect(timesAndKwh(section)[0]).toEqual(['00:00', `10${p}000`])
    })
    expect([
      timesAndKwh(section).map((row) => row[0]),
      within(section).getByText(named(x.s6of7)).tagName,
      within(section).getByRole('button', { name: t.loadMore }).tagName,
    ]).toEqual([['00:00', '01:00', '02:00', '03:00', '04:00', '05:00'], 'P', 'BUTTON'])
  })
})

describe.each(languages)('Load more and the focus in %s', (language) => {
  const t = readingsText[language]

  it('leaves the focus on the page when the user clicked an empty place before the last page came', async () => {
    pinToday()
    const gate = createGate()
    installReadingsApi(
      readingsSeries({
        energyType: 'P+',
        firstUtc: '2025-10-19T21:00:00Z',
        count: 6,
        resolutionMinutes: 60,
      }),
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

    await user.click(document.body)
    gate.open()
    await waitForRows(section, 6)
    await settle()

    expect([
      document.activeElement === document.body,
      document.activeElement === tableRegion(section),
    ]).toEqual([true, false])
  })
})

describe.each(languages)('The row menu marks in %s', (language) => {
  const t = readingsText[language]

  it('ties the open button to its menu, and unties it when the menu closes', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await waitForRows(section, 25)
    const button = within(section).getByRole('button', { name: named(t.rowActions(t.sample26a)) })

    await user.click(button)
    const menu = await screen.findByRole('menu', { name: text[language].menu })
    const whileOpen = [button.getAttribute('aria-controls') === menu.id, menu.id !== '']
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull()
    })

    expect([whileOpen, button.getAttribute('aria-controls')]).toEqual([[true, true], null])
  })
})

describe.each(languages)('While the readings load, in %s', (language) => {
  const t = readingsText[language]

  it('shows no error and no retry while the first page of the range is on its way', async () => {
    const gate = createGate()
    const { api, section } = await openAutumn(language, {
      hold: ({ url }) => (url.searchParams.get('from') === '2025-10-26' ? gate.wait : undefined),
    })
    await waitFor(() => {
      expect(api.listRequests).toHaveLength(2)
    })
    await settle()

    expect([
      within(section).queryByText(t.unexpected),
      within(section).queryByText(t.network),
      within(section).queryByRole('button', { name: t.retry }),
      fieldOf(section, t.from).value,
    ]).toEqual([null, null, null, '2025-10-26'])
    gate.open()
    await waitForRows(section, 25)
  })

  it('shows no error and no retry while the other energy type opens', async () => {
    const gate = createGate()
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language, {
      hold: ({ url }) => (url.searchParams.get('energyType') === 'P-' ? gate.wait : undefined),
    })
    await waitForRows(section, 25)

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))
    await waitFor(() => {
      expect(api.listRequests).toHaveLength(3)
    })
    await settle()

    expect([
      within(section).queryByText(t.unexpected),
      within(section).queryByText(t.network),
      within(section).queryByRole('button', { name: t.retry }),
    ]).toEqual([null, null, null])
    gate.open()
    await waitForRows(section, 3)
  })

  it('sends no opening probe for today when the energy type changes after a range was chosen', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    await waitForRows(section, 25)
    await user.click(within(section).getByRole('button', { name: t.show }))

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))
    await within(section).findByText(t.emptyRange)

    expect(api.listRequests.map((url) => url.search)).toEqual([
      '?energyType=P%2B&from=2025-11-03&to=2025-11-03',
      '?energyType=P%2B&from=2025-10-26&to=2025-10-26',
      '?energyType=P-&from=2025-10-26&to=2025-10-26',
    ])
  })
})

describe.each(languages)('Shown pages start again on a change, in %s', (language) => {
  const t = readingsText[language]
  const x = {
    en: { s3of7: 'Showing 3 of 7 readings' },
    lt: { s3of7: 'Rodoma 3 iš 7 rodmenų' },
  }[language]
  const p = { en: '.', lt: ',' }[language]

  const bothTypes = () => [
    ...sevenReadings(),
    ...readingsSeries({
      energyType: 'P-',
      firstUtc: '2025-10-19T21:00:00Z',
      count: 7,
      resolutionMinutes: 60,
      kwh: (index) => 100 + index,
    }),
  ]

  const openTwoPages = async () => {
    pinToday()
    installReadingsApi(bothTypes(), { pageSize: 3 })
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)
    await user.click(within(section).getByRole('button', { name: t.loadMore }))
    await waitForRows(section, 6)
    return { section, user }
  }

  it('shows only the first page, and Load more again, after Show with another range', async () => {
    const { section, user } = await openTwoPages()
    const to = fieldOf(section, t.to)
    await user.clear(to)
    await user.type(to, '2025-10-21')

    await user.click(within(section).getByRole('button', { name: t.show }))

    await waitForRows(section, 3)
    expect([
      within(section).getByText(named(x.s3of7)).tagName,
      within(section).getByRole('button', { name: t.loadMore }).tagName,
    ]).toEqual(['P', 'BUTTON'])
  })

  it('shows only the first page of the other energy type, and Load more, after a type change', async () => {
    const { section, user } = await openTwoPages()

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))

    await waitFor(() => {
      expect(rowTexts(section).map((row) => row[1])).toEqual([
        `100${p}000`,
        `101${p}000`,
        `102${p}000`,
      ])
    })
    expect([
      within(section).getByText(named(x.s3of7)).tagName,
      within(section).getByRole('button', { name: t.loadMore }).tagName,
    ]).toEqual(['P', 'BUTTON'])
  })

  it('shows only the first page when the type changes back to one whose answer is already stored', async () => {
    pinToday()
    installReadingsApi(bothTypes(), { pageSize: 3 })
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)
    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))
    await waitFor(() => {
      expect(rowTexts(section).map((row) => row[1])).toEqual([
        `100${p}000`,
        `101${p}000`,
        `102${p}000`,
      ])
    })
    await user.click(within(section).getByRole('button', { name: t.loadMore }))
    await waitForRows(section, 6)

    await user.click(within(section).getByRole('radio', { name: t.typePlus }))

    await waitFor(() => {
      expect(rowTexts(section).map((row) => row[1])).toEqual([`1${p}000`, `2${p}000`, `3${p}000`])
    })
    expect(within(section).getByRole('button', { name: t.loadMore }).tagName).toBe('BUTTON')
  })
})
