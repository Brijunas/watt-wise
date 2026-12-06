import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { problemResponse } from '@wattwise/core/testing'
import { installReadingsApi } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsSeries, readingsUrl } from '@/testing/mocks/handlers/consumption-readings'
import { server } from '@/testing/mocks/server'
import {
  autumnReadings,
  describedBy,
  fieldOf,
  named,
  objectPath,
  pinToday,
  plain,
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

afterEach(() => {
  vi.useRealTimers()
})

const render = (language: Language, width = 900) =>
  renderRoutesAt(routes, objectPath, { session: 'signedIn', language, width })

const w = {
  en: {
    editTitle: (time: string) => `Edit the reading of ${time}`,
    deleteTitle: (time: string) => `Delete the reading of ${time}?`,
    changed: (time: string) => `Reading changed for ${time}.`,
    deleted: (time: string) => `Reading deleted for ${time}.`,
    kwh: 'Energy, kWh',
    save: 'Save',
    body: "This can't be undone.",
    required: 'This field is required',
    number: 'Enter a number',
    maxDecimals: 'Use at most 3 decimal places',
    invalid: 'This value is not valid',
    menu: 'Actions',
    rangeTitle: (n: string, from: string, to: string) =>
      `Delete ${n} P+ readings from ${from} to ${to}?`,
    oct26: 'Oct 26, 2025',
    oct25: 'Oct 25, 2025',
    extent25: 'Stored readings: Oct 25, 2025 to Oct 25, 2025',
    kwh305: '30.500',
    objectGone: 'This object no longer exists.',
  },
  lt: {
    editTitle: (time: string) => `Redaguoti rodmenį: ${time}`,
    deleteTitle: (time: string) => `Ištrinti rodmenį: ${time}?`,
    changed: (time: string) => `Rodmuo pakeistas: ${time}.`,
    deleted: (time: string) => `Rodmuo ištrintas: ${time}.`,
    kwh: 'Energija, kWh',
    save: 'Įrašyti',
    body: 'Šio veiksmo atšaukti negalėsite.',
    required: 'Privalomas laukas',
    number: 'Įveskite skaičių',
    maxDecimals: 'Naudokite ne daugiau kaip 3 skaitmenis po kablelio',
    invalid: 'Neteisinga reikšmė',
    menu: 'Veiksmai',
    rangeTitle: (n: string, from: string, to: string) =>
      // The counts used here, 25 and 49, take Lithuanian's "few" form.
      `Ištrinti ${n} P+ rodmenis nuo ${from} iki ${to}?`,
    oct26: '2025-10-26',
    oct25: '2025-10-25',
    extent25: 'Saugomi rodmenys: nuo 2025-10-25 iki 2025-10-25',
    kwh305: '30,500',
    objectGone: 'Šio objekto nebėra.',
  },
} as const

const openAutumn = async (language: Language, width = 900) => {
  pinToday()
  const api = installReadingsApi([...autumnReadings(), ...returnedReadings()])
  render(language, width)
  const section = await readingsSection(readingsText[language].region)
  await waitForRows(section, 25)
  return { api, section }
}

const rowButton = (section: HTMLElement, language: Language, sample: string) =>
  within(section).getByRole('button', {
    name: named(readingsText[language].rowActions(sample)),
  })

const openMenu = async (user: User, section: HTMLElement, language: Language, sample: string) => {
  const button = rowButton(section, language, sample)
  await user.click(button)
  return { button, menu: await screen.findByRole('menu', { name: w[language].menu }) }
}

const chooseFromMenu = async (
  user: User,
  section: HTMLElement,
  language: Language,
  sample: string,
  item: 'edit' | 'delete',
) => {
  const { button, menu } = await openMenu(user, section, language, sample)
  await user.click(within(menu).getByRole('menuitem', { name: readingsText[language][item] }))
  return button
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

const statusOf = (section: HTMLElement) => within(section).getByRole('status', { hidden: true })

describe.each(languages)('Row menu of the readings in %s', (language) => {
  const t = readingsText[language]

  it('offers Edit and Delete from a button that says it has a menu', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const button = rowButton(section, language, t.sample26a)

    await user.click(button)

    const menu = await screen.findByRole('menu', { name: w[language].menu })
    expect([
      button.getAttribute('aria-haspopup'),
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ]).toEqual(['menu', [t.edit, t.delete]])
  })

  it('marks the open button expanded and tied to the menu, and only that button', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const button = rowButton(section, language, t.sample26a)
    const other = rowButton(section, language, t.sample26b)

    await user.click(button)

    const menu = await screen.findByRole('menu', { name: w[language].menu })
    expect([
      button.getAttribute('aria-expanded'),
      button.getAttribute('aria-controls') === menu.id,
      other.getAttribute('aria-expanded'),
      other.getAttribute('aria-controls'),
    ]).toEqual(['true', true, null, null])
  })

  it('drops the expanded mark and gives the button the focus back on Escape', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const { button } = await openMenu(user, section, language, t.sample26a)

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull()
    })
    expect([button.getAttribute('aria-expanded'), document.activeElement === button]).toEqual([
      null,
      true,
    ])
  })
})

describe.each(languages)('Edit a reading in %s', (language) => {
  const t = readingsText[language]
  const x = w[language]

  it('opens with the reading time in the title and the energy filled in', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)

    await chooseFromMenu(user, section, language, t.sample26a, 'edit')

    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
    expect([
      within(dialog).getByLabelText<HTMLInputElement>(x.kwh).value,
      document.activeElement === within(dialog).getByLabelText(x.kwh),
    ]).toEqual(['28', true])
  })

  it('sends the reading, with its time as the Api gave it, and says it changed it', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26b, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26b)) })

    await user.clear(within(dialog).getByLabelText(x.kwh))
    await user.type(within(dialog).getByLabelText(x.kwh), '30,5')
    await user.click(within(dialog).getByRole('button', { name: x.save }))

    expect(await within(section).findByText(named(x.changed(t.sample26b)))).toBeTruthy()
    expect(api.requests).toEqual([
      {
        method: 'PUT',
        search: '',
        query: {},
        body: { energyType: 'P+', startUtc: '2025-10-26T01:00:00+00:00', kwh: 30.5 },
      },
    ])
  })

  it('shows the changed reading as manual, after the list is read again', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26b, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26b)) })
    await user.clear(within(dialog).getByLabelText(x.kwh))
    await user.type(within(dialog).getByLabelText(x.kwh), '30.5')

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    await waitFor(() => {
      expect(rowTexts(section)[4]).toEqual(['03:00 GMT+2', x.kwh305, t.manual, ''])
    })
  })

  it('gives the focus back to the row button when the dialog closes after a save', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const button = await chooseFromMenu(user, section, language, t.sample26b, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26b)) })

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    await waitFor(() => {
      expect(document.activeElement).toBe(button)
    })
  })

  it('gives the focus back to the row button when the dialog is cancelled', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const button = await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })

    await user.click(within(dialog).getByRole('button', { name: t.cancel }))

    await waitFor(() => {
      expect(document.activeElement).toBe(button)
    })
    expect(api.requests).toEqual([])
  })

  it.each([
    ['empty', '', 'required'],
    ['text', 'abc', 'number'],
    ['four decimals', '1.2345', 'maxDecimals'],
  ] as const)('refuses a %s energy with its message and sends nothing', async (_n, value, key) => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })

    await user.clear(within(dialog).getByLabelText(x.kwh))
    if (value !== '') {
      await user.type(within(dialog).getByLabelText(x.kwh), value)
    }
    await user.click(within(dialog).getByRole('button', { name: x.save }))

    await waitFor(() => {
      expect(describedBy(within(dialog).getByLabelText(x.kwh))).toBe(x[key])
    })
    expect(api.requests).toEqual([])
  })

  it('marks the energy field for a 400 on kwh', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    server.use(
      http.put(readingsUrl(':id'), () =>
        problemResponse({
          status: 400,
          code: 'Validation.Failed',
          errors: { kwh: ['Too big.'] },
        }),
      ),
    )
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    await waitFor(() => {
      expect(describedBy(within(dialog).getByLabelText(x.kwh))).toBe(x.invalid)
    })
  })

  it('says the reading no longer exists for a 404, and reads the list again', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
    // Another tab deleted the reading.
    api.replaceStored(autumnReadings().filter((_reading, index) => index !== 27))
    const before = api.listRequests.length

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    expect(await within(dialog).findByText(t.gone)).toBeTruthy()
    await waitFor(() => {
      expect(api.listRequests.length).toBeGreaterThan(before)
    })
    await waitFor(() => {
      expect(rowTexts(section)).toHaveLength(24)
    })
  })

  it('shows the message and does not read the list again for a server error', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    server.use(
      http.put(readingsUrl(':id'), () =>
        problemResponse({ status: 500, code: 'General.Unexpected' }),
      ),
    )
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
    const before = api.listRequests.length

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    expect(await within(dialog).findByText(t.unexpected)).toBeTruthy()
    await settle()
    expect([api.listRequests.length, statusOf(section).textContent]).toEqual([before, ''])
  })

  it('shows the message for a lost connection', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    server.use(http.put(readingsUrl(':id'), () => HttpResponse.error()))
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    expect(await within(dialog).findByText(t.network)).toBeTruthy()
  })

  it('says it again when the same text is announced twice in a row', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const save = async () => {
      await chooseFromMenu(user, section, language, t.sample26a, 'edit')
      const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
      await user.click(within(dialog).getByRole('button', { name: x.save }))
      await within(section).findByText(named(x.changed(t.sample26a)))
    }
    await save()
    const first = statusOf(section)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    await save()

    expect([statusOf(section) === first, plain(statusOf(section).textContent)]).toEqual([
      false,
      x.changed(t.sample26a),
    ])
  })

  it('keeps the notice below the app bar while it shows, and frees the scroll padding when it goes', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
    await user.click(within(dialog).getByRole('button', { name: x.save }))
    await within(section).findByText(named(x.changed(t.sample26a)))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    const whileShown = document.documentElement.style.scrollPaddingTop

    await user.click(within(section).getByRole('button', { name: t.show }))

    expect([
      whileShown.includes('--ww-shell-inset-top'),
      document.documentElement.style.scrollPaddingTop,
    ]).toEqual([true, ''])
  })

  it('removes the notice when another range is shown', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
    await user.click(within(dialog).getByRole('button', { name: x.save }))
    await within(section).findByText(named(x.changed(t.sample26a)))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    await user.click(within(section).getByRole('button', { name: t.show }))

    expect(statusOf(section).textContent).toBe('')
  })

  it('removes the notice when the energy type changes', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
    await user.click(within(dialog).getByRole('button', { name: x.save }))
    await within(section).findByText(named(x.changed(t.sample26a)))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))

    expect(statusOf(section).textContent).toBe('')
  })

  it('shows the error above the rows when reading the list again fails after a save', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'edit')
    const dialog = await screen.findByRole('dialog', { name: named(x.editTitle(t.sample26a)) })
    server.use(http.get(readingsUrl(':id'), () => HttpResponse.error()))

    await user.click(within(dialog).getByRole('button', { name: x.save }))

    expect(await within(section).findByText(t.network)).toBeTruthy()
    expect([
      within(section).getByRole('button', { name: t.retry }).tagName,
      rowTexts(section).length,
    ]).toEqual(['BUTTON', 25])
  })
})

describe.each(languages)('Delete a reading in %s', (language) => {
  const t = readingsText[language]
  const x = w[language]

  it('asks first, with the focus on Cancel, and sends nothing until Delete', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)

    await chooseFromMenu(user, section, language, t.sample26a, 'delete')

    const dialog = await screen.findByRole('dialog', { name: named(x.deleteTitle(t.sample26a)) })
    expect([
      within(dialog).getByText(x.body).tagName,
      document.activeElement === within(dialog).getByRole('button', { name: t.cancel }),
      api.requests,
    ]).toEqual(['P', true, []])
  })

  it('deletes the reading by its start, says so, and moves the focus to the heading', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'delete')
    const dialog = await screen.findByRole('dialog', { name: named(x.deleteTitle(t.sample26a)) })

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect(await within(section).findByText(named(x.deleted(t.sample26a)))).toBeTruthy()
    await waitForRows(section, 24)
    expect(api.requests).toEqual([
      {
        method: 'DELETE',
        search: '?energyType=P%2B&startUtc=2025-10-26T00%3A00%3A00%2B00%3A00',
        query: { energyType: 'P+', startUtc: '2025-10-26T00:00:00+00:00' },
      },
    ])
    expect(document.activeElement).toBe(
      within(section).getByRole('heading', { level: 2, name: t.region }),
    )
  })

  it('leaves the other 03:00 in the table', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'delete')
    const dialog = await screen.findByRole('dialog', { name: named(x.deleteTitle(t.sample26a)) })

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    await waitForRows(section, 24)
    expect(
      rowTexts(section)
        .map((row) => row[0])
        .slice(2, 6),
    ).toEqual(['02:00 GMT+3', '03:00 GMT+2', '04:00 GMT+2', '05:00 GMT+2'])
  })

  it('Cancel sends nothing and gives the focus back to the row button', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const button = await chooseFromMenu(user, section, language, t.sample26a, 'delete')
    const dialog = await screen.findByRole('dialog', { name: named(x.deleteTitle(t.sample26a)) })

    await user.click(within(dialog).getByRole('button', { name: t.cancel }))

    await waitFor(() => {
      expect(document.activeElement).toBe(button)
    })
    expect(api.requests).toEqual([])
  })

  it('says the reading no longer exists for a 404, and reads the list again', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    await chooseFromMenu(user, section, language, t.sample26a, 'delete')
    const dialog = await screen.findByRole('dialog', { name: named(x.deleteTitle(t.sample26a)) })
    api.replaceStored(autumnReadings().filter((_reading, index) => index !== 27))
    const before = api.listRequests.length

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect(await within(dialog).findByText(t.gone)).toBeTruthy()
    await waitFor(() => {
      expect(api.listRequests.length).toBeGreaterThan(before)
    })
    await waitFor(() => {
      expect(rowTexts(section)).toHaveLength(24)
    })
  })

  it('shows the message and does not read the list again for a server error', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    server.use(
      http.delete(readingsUrl(':id'), () =>
        problemResponse({ status: 500, code: 'General.Unexpected' }),
      ),
    )
    await chooseFromMenu(user, section, language, t.sample26a, 'delete')
    const dialog = await screen.findByRole('dialog', { name: named(x.deleteTitle(t.sample26a)) })
    const before = api.listRequests.length

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect(await within(dialog).findByText(t.unexpected)).toBeTruthy()
    await settle()
    expect([api.listRequests.length, statusOf(section).textContent]).toEqual([before, ''])
  })
})

describe.each(languages)('Delete the readings of a range in %s', (language) => {
  const t = readingsText[language]
  const x = w[language]

  const openRangeDialog = async (user: User, section: HTMLElement, title: string) => {
    await user.click(within(section).getByRole('button', { name: t.deleteRange }))
    return screen.findByRole('dialog', { name: title })
  }

  it('asks with the count, the energy type and the applied dates, with the focus on Cancel', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)

    const dialog = await openRangeDialog(user, section, x.rangeTitle('25', x.oct26, x.oct26))

    expect([
      within(dialog).getByText(x.body).tagName,
      document.activeElement === within(dialog).getByRole('button', { name: t.cancel }),
    ]).toEqual(['P', true])
  })

  it('confirms and sends the applied range, not the dates typed but not applied', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const from = fieldOf(section, t.from)
    await user.clear(from)
    await user.type(from, '2025-01-01')

    const dialog = await openRangeDialog(user, section, x.rangeTitle('25', x.oct26, x.oct26))
    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    await waitFor(() => {
      expect(api.requests).toEqual([
        {
          method: 'DELETE',
          search: '?energyType=P%2B&from=2025-10-26&to=2025-10-26',
          query: { energyType: 'P+', from: '2025-10-26', to: '2025-10-26' },
        },
      ])
    })
  })

  it('uses the total of the shown range in the question after another range is shown', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const from = fieldOf(section, t.from)
    await user.clear(from)
    await user.type(from, '2025-10-25')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitForRows(section, 49)

    const dialog = await openRangeDialog(user, section, x.rangeTitle('49', x.oct25, x.oct26))

    expect(within(dialog).getByRole('button', { name: t.delete }).tagName).toBe('BUTTON')
  })

  it('says how many the Api deleted, empties the range and moves the focus to the heading', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openRangeDialog(user, section, x.rangeTitle('25', x.oct26, x.oct26))

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect(await within(section).findByText(deletedText[language][25])).toBeTruthy()
    expect(await within(section).findByText(t.emptyRange)).toBeTruthy()
    expect([
      within(section).getByText(x.extent25).tagName,
      document.activeElement === within(section).getByRole('heading', { level: 2, name: t.region }),
    ]).toEqual(['P', true])
  })

  it('tells the count the Api answers, even when it differs from the question', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const dialog = await openRangeDialog(user, section, x.rangeTitle('25', x.oct26, x.oct26))
    // Another tab deleted five of them first.
    api.replaceStored(autumnReadings().filter((_reading, index) => index < 24 || index > 28))

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect(await within(section).findByText(deletedText[language][20])).toBeTruthy()
  })

  it('shows the message and does not read the list again for a server error', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    server.use(
      http.delete(readingsUrl(':id', '/range'), () =>
        problemResponse({ status: 500, code: 'General.Unexpected' }),
      ),
    )
    const dialog = await openRangeDialog(user, section, x.rangeTitle('25', x.oct26, x.oct26))
    const before = api.listRequests.length

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect(await within(dialog).findByText(t.unexpected)).toBeTruthy()
    await settle()
    expect([api.listRequests.length, statusOf(section).textContent]).toEqual([before, ''])
  })

  it('shows the message for a missing object', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    server.use(
      http.delete(readingsUrl(':id', '/range'), () =>
        problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' }),
      ),
    )
    const dialog = await openRangeDialog(user, section, x.rangeTitle('25', x.oct26, x.oct26))

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect(await within(dialog).findByText(x.objectGone)).toBeTruthy()
  })
})

// The notice after a range delete says how many the Api deleted, in the plural form of the count.
const deletedText = {
  en: { 20: 'Deleted 20 readings.', 25: 'Deleted 25 readings.' },
  lt: { 20: 'Ištrinta 20 rodmenų.', 25: 'Ištrinti 25 rodmenys.' },
} as const

describe.each(languages)('The count of a deleted range in %s', (language) => {
  const t = readingsText[language]

  const cases: Record<Language, [number, string, string][]> = {
    en: [
      [1, 'Delete 1 P+ reading from Oct 20, 2025 to Oct 20, 2025?', 'Deleted 1 reading.'],
      [2, 'Delete 2 P+ readings from Oct 20, 2025 to Oct 20, 2025?', 'Deleted 2 readings.'],
      [10, 'Delete 10 P+ readings from Oct 20, 2025 to Oct 20, 2025?', 'Deleted 10 readings.'],
      [21, 'Delete 21 P+ readings from Oct 20, 2025 to Oct 20, 2025?', 'Deleted 21 readings.'],
    ],
    lt: [
      [1, 'Ištrinti 1 P+ rodmenį nuo 2025-10-20 iki 2025-10-20?', 'Ištrintas 1 rodmuo.'],
      [2, 'Ištrinti 2 P+ rodmenis nuo 2025-10-20 iki 2025-10-20?', 'Ištrinti 2 rodmenys.'],
      [10, 'Ištrinti 10 P+ rodmenų nuo 2025-10-20 iki 2025-10-20?', 'Ištrinta 10 rodmenų.'],
      [21, 'Ištrinti 21 P+ rodmenį nuo 2025-10-20 iki 2025-10-20?', 'Ištrintas 21 rodmuo.'],
    ],
  }

  it.each(cases[language])(
    'uses the right plural for %i readings, in the question and in the notice',
    async (count, title, notice) => {
      pinToday()
      installReadingsApi(
        readingsSeries({
          energyType: 'P+',
          firstUtc: '2025-10-19T21:00:00Z',
          count,
          resolutionMinutes: 60,
        }),
      )
      const user = userEvent.setup()
      render(language)
      const section = await readingsSection(t.region)
      await waitForRows(section, count)

      await user.click(within(section).getByRole('button', { name: t.deleteRange }))
      const dialog = await screen.findByRole('dialog', {
        name: title,
      })
      await user.click(within(dialog).getByRole('button', { name: t.delete }))

      expect(await within(section).findByText(notice)).toBeTruthy()
      expect(await within(section).findByText(t.emptyNone)).toBeTruthy()
    },
  )
})
