import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { problemResponse } from '@wattwise/core/testing'
import { installReadingsApi } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsSeries, readingsUrl } from '@/testing/mocks/handlers/consumption-readings'
import type { ReadingFixture } from '@/testing/mocks/handlers/consumption-readings'
import { server } from '@/testing/mocks/server'
import {
  autumnDayTimes,
  autumnReadings,
  describedBy,
  named,
  objectPath,
  pinToday,
  plain,
  readingsSection,
  readingsText,
  rowTexts,
  springDayTimes,
  waitForRows,
} from '@/testing/readings'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

const languages = ['en', 'lt'] as const
type User = ReturnType<typeof userEvent.setup>

afterEach(() => {
  vi.useRealTimers()
})

const render = (language: Language, width = 360) =>
  renderRoutesAt(routes, objectPath, { session: 'signedIn', language, width })

const add = {
  en: {
    title: 'Add a reading',
    date: 'Date',
    resolution: 'Resolution',
    quarter: '15 minutes',
    hour: '1 hour',
    time: 'Time',
    kwh: 'Energy, kWh',
    policy: 'If a reading is already stored',
    overwrite: 'Overwrite',
    fillMissing: 'Keep stored (fill missing)',
    submit: 'Add',
    cancel: 'Cancel',
    unchanged:
      'A reading is already stored at that time, so nothing was added. Choose Overwrite to replace it.',
    required: 'This field is required',
    number: 'Enter a number',
    maxDecimals: 'Use at most 3 decimal places',
    invalid: 'This value is not valid',
    added26: 'Reading added for Oct 27, 2025, 12:00 AM GMT+2. It is outside the range shown.',
    replaced26b: 'Reading replaced for Oct 26, 2025, 3:00 AM GMT+2.',
    added20: 'Reading added for Oct 20, 2025, 10:00 AM GMT+3.',
    objectGone: 'This object no longer exists.',
    s7: 'Showing 7 of 7 readings',
    kwh125: '12.500',
  },
  lt: {
    title: 'Pridėti rodmenį',
    date: 'Data',
    resolution: 'Raiška',
    quarter: '15 minučių',
    hour: '1 valanda',
    time: 'Laikas',
    kwh: 'Energija, kWh',
    policy: 'Jei rodmuo jau išsaugotas',
    overwrite: 'Perrašyti',
    fillMissing: 'Palikti išsaugotą (užpildyti trūkstamus)',
    submit: 'Pridėti',
    cancel: 'Atšaukti',
    unchanged:
      'Tuo metu rodmuo jau išsaugotas, todėl nieko nepridėta. Pasirinkite „Perrašyti“, kad jį pakeistumėte.',
    required: 'Privalomas laukas',
    number: 'Įveskite skaičių',
    maxDecimals: 'Naudokite ne daugiau kaip 3 skaitmenis po kablelio',
    invalid: 'Neteisinga reikšmė',
    added26: 'Rodmuo pridėtas: 2025-10-27 00:00 GMT+2. Jis nepatenka į rodomą laikotarpį.',
    replaced26b: 'Rodmuo pakeistas: 2025-10-26 03:00 GMT+2.',
    added20: 'Rodmuo pridėtas: 2025-10-20 10:00 GMT+3.',
    objectGone: 'Šio objekto nebėra.',
    s7: 'Rodoma 7 iš 7 rodmenų',
    kwh125: '12,500',
  },
} as const

const openAutumn = async (language: Language, width = 360, extra: ReadingFixture[] = []) => {
  pinToday()
  const api = installReadingsApi([...autumnReadings(), ...extra])
  render(language, width)
  const section = await readingsSection(readingsText[language].region)
  await waitForRows(section, 25)
  return { api, section }
}

const openDialog = async (user: User, section: HTMLElement, language: Language) => {
  await user.click(within(section).getByRole('button', { name: readingsText[language].add }))
  return screen.findByRole('dialog', { name: add[language].title })
}

const timeSelect = (dialog: HTMLElement, language: Language) =>
  within(dialog).getByLabelText<HTMLSelectElement>(add[language].time)

const optionTexts = (select: HTMLSelectElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => plain(option.textContent))

const setText = async (user: User, field: HTMLElement, value: string) => {
  await user.clear(field)
  if (value !== '') {
    await user.type(field, value)
  }
}

describe.each(languages)('Add reading dialog in %s', (language) => {
  const t = readingsText[language]
  const a = add[language]

  it("opens with the shown range's last day, hourly, overwriting, and the first slot of the day", async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)

    const dialog = await openDialog(user, section, language)

    expect([
      within(dialog).getByLabelText<HTMLInputElement>(a.date).value,
      within(dialog).getByRole<HTMLInputElement>('radio', { name: a.hour }).checked,
      within(dialog).getByRole<HTMLInputElement>('radio', { name: a.quarter }).checked,
      within(dialog).getByRole<HTMLInputElement>('radio', { name: a.overwrite }).checked,
      within(dialog).getByRole<HTMLInputElement>('radio', { name: a.fillMissing }).checked,
      plain(timeSelect(dialog, language).selectedOptions[0]?.textContent ?? null),
    ]).toEqual(['2025-10-26', true, false, true, false, '00:00 GMT+3'])
  })

  it('puts the focus on the Date field', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)

    const dialog = await openDialog(user, section, language)

    expect(document.activeElement).toBe(within(dialog).getByLabelText(a.date))
  })

  it('lists the 25 hours of the autumn clock change, the repeated hour twice with its zone', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)

    const dialog = await openDialog(user, section, language)

    expect(optionTexts(timeSelect(dialog, language))).toEqual(autumnDayTimes)
  })

  it('lists 100 quarters on the autumn clock change day, 03:00 to 03:45 at both offsets', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)

    await user.click(within(dialog).getByRole('radio', { name: a.quarter }))

    const options = optionTexts(timeSelect(dialog, language))
    expect([options.length, options[0], options.slice(12, 20), options[99]]).toEqual([
      100,
      '00:00 GMT+3',
      [
        '03:00 GMT+3',
        '03:15 GMT+3',
        '03:30 GMT+3',
        '03:45 GMT+3',
        '03:00 GMT+2',
        '03:15 GMT+2',
        '03:30 GMT+2',
        '03:45 GMT+2',
      ],
      '23:45 GMT+2',
    ])
  })

  it('lists the 23 hours of the spring clock change, and 92 quarters', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)

    await setText(user, within(dialog).getByLabelText(a.date), '2025-03-30')
    const hours = optionTexts(timeSelect(dialog, language))
    await user.click(within(dialog).getByRole('radio', { name: a.quarter }))
    const quarters = optionTexts(timeSelect(dialog, language))

    expect([hours, quarters.length, quarters.slice(8, 14)]).toEqual([
      springDayTimes,
      92,
      ['02:00 GMT+2', '02:15 GMT+2', '02:30 GMT+2', '02:45 GMT+2', '04:00 GMT+3', '04:15 GMT+3'],
    ])
  })

  it('lists 24 hours and 96 quarters, without a zone, on a day with no clock change', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)

    await setText(user, within(dialog).getByLabelText(a.date), '2025-10-20')
    const hours = optionTexts(timeSelect(dialog, language))
    await user.click(within(dialog).getByRole('radio', { name: a.quarter }))
    const quarters = optionTexts(timeSelect(dialog, language))

    expect([hours.length, hours[0], hours[23], quarters.length, quarters[1], quarters[95]]).toEqual(
      [24, '00:00', '23:00', 96, '00:15', '23:45'],
    )
  })

  it('keeps the chosen slot when the resolution changes to one that has it', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)
    await user.selectOptions(timeSelect(dialog, language), '2025-10-26T01:00:00Z')

    await user.click(within(dialog).getByRole('radio', { name: a.quarter }))

    expect(plain(timeSelect(dialog, language).selectedOptions[0]?.textContent ?? null)).toBe(
      '03:00 GMT+2',
    )
  })

  it('opens quarterly when most readings in view are quarters', async () => {
    pinToday()
    installReadingsApi(
      readingsSeries({
        energyType: 'P+',
        firstUtc: '2025-10-19T21:00:00Z',
        count: 8,
        resolutionMinutes: 15,
      }),
    )
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 8)

    const dialog = await openDialog(user, section, language)

    expect([
      within(dialog).getByRole<HTMLInputElement>('radio', { name: a.quarter }).checked,
      within(dialog).getByRole<HTMLInputElement>('radio', { name: a.hour }).checked,
    ]).toEqual([true, false])
  })

  it('opens hourly, on today, when the energy type has no readings', async () => {
    pinToday()
    installReadingsApi([])
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await within(section).findByText(t.emptyNone)

    const dialog = await openDialog(user, section, language)

    expect([
      within(dialog).getByLabelText<HTMLInputElement>(a.date).value,
      within(dialog).getByRole<HTMLInputElement>('radio', { name: a.hour }).checked,
      optionTexts(timeSelect(dialog, language)).length,
    ]).toEqual(['2025-11-03', true, 24])
  })

  it('sends the chosen second 03:00 with a comma decimal, and says it replaced the reading', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language, 900)
    const dialog = await openDialog(user, section, language)

    await user.selectOptions(timeSelect(dialog, language), '2025-10-26T01:00:00Z')
    await user.type(within(dialog).getByLabelText(a.kwh), '12,5')
    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(api.requests).toEqual([
      {
        method: 'POST',
        search: '',
        query: {},
        body: {
          energyType: 'P+',
          startUtc: '2025-10-26T01:00:00Z',
          resolutionMinutes: 60,
          kwh: 12.5,
          conflictPolicy: 'overwrite',
        },
      },
    ])
    expect(await within(section).findByText(named(a.replaced26b))).toBeTruthy()
  })

  it('shows the replaced reading as manual with its new energy', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language, 900)
    const dialog = await openDialog(user, section, language)
    await user.selectOptions(timeSelect(dialog, language), '2025-10-26T01:00:00Z')
    await user.type(within(dialog).getByLabelText(a.kwh), '12.5')
    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    await waitFor(() => {
      expect(rowTexts(section)[4]).toEqual(['03:00 GMT+2', add[language].kwh125, t.manual, ''])
    })
  })

  it('says a reading added outside the shown range is outside it', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language, 900)
    const dialog = await openDialog(user, section, language)

    await setText(user, within(dialog).getByLabelText(a.date), '2025-10-27')
    await user.type(within(dialog).getByLabelText(a.kwh), '3')
    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    expect(await within(section).findByText(named(a.added26))).toBeTruthy()
    expect(api.requests[0]?.body).toEqual({
      energyType: 'P+',
      startUtc: '2025-10-26T22:00:00Z',
      resolutionMinutes: 60,
      kwh: 3,
      conflictPolicy: 'overwrite',
    })
  })

  it('adds a reading inside the range, with no outside note, and shows it in the table', async () => {
    pinToday()
    installReadingsApi(
      readingsSeries({
        energyType: 'P+',
        firstUtc: '2025-10-19T21:00:00Z',
        count: 6,
        resolutionMinutes: 60,
      }),
    )
    const user = userEvent.setup()
    render(language, 900)
    const section = await readingsSection(t.region)
    await waitForRows(section, 6)
    const dialog = await openDialog(user, section, language)

    await user.selectOptions(timeSelect(dialog, language), '2025-10-20T07:00:00Z')
    await user.type(within(dialog).getByLabelText(a.kwh), '9')
    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    expect(await within(section).findByText(named(a.added20))).toBeTruthy()
    await waitForRows(section, 7)
    expect(within(section).getByText(named(a.s7)).tagName).toBe('P')
  })

  it('keeps the dialog open and says so when "keep stored" finds the reading', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)
    await user.click(within(dialog).getByRole('radio', { name: a.fillMissing }))
    await user.type(within(dialog).getByLabelText(a.kwh), '4')

    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    const message = await within(dialog).findByText(a.unchanged)
    expect([
      api.requests[0]?.body,
      document.activeElement === message,
      screen.queryByRole('dialog', { name: a.title }) === dialog,
      within(section).getByRole('status', { hidden: true }).textContent,
    ]).toEqual([
      {
        energyType: 'P+',
        startUtc: '2025-10-25T21:00:00Z',
        resolutionMinutes: 60,
        kwh: 4,
        conflictPolicy: 'fillMissing',
      },
      true,
      true,
      '',
    ])
  })

  it('replaces the reading once the user chooses Overwrite after the "keep stored" answer', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)
    await user.click(within(dialog).getByRole('radio', { name: a.fillMissing }))
    await user.type(within(dialog).getByLabelText(a.kwh), '4')
    await user.click(within(dialog).getByRole('button', { name: a.submit }))
    await within(dialog).findByText(a.unchanged)

    await user.click(within(dialog).getByRole('radio', { name: a.overwrite }))
    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(
      api.requests.map((request) => (request.body as { conflictPolicy: string }).conflictPolicy),
    ).toEqual(['fillMissing', 'overwrite'])
  })

  it.each([
    ['empty', '', 'required'],
    ['text', 'abc', 'number'],
    ['negative', '-1', 'number'],
    ['four decimals', '1.2345', 'maxDecimals'],
    ['ten whole digits', '1234567890', 'number'],
  ] as const)(
    'refuses a %s energy with its message and sends nothing',
    async (_name, value, key) => {
      const user = userEvent.setup()
      const { api, section } = await openAutumn(language)
      const dialog = await openDialog(user, section, language)

      if (value !== '') {
        await user.type(within(dialog).getByLabelText(a.kwh), value)
      }
      await user.click(within(dialog).getByRole('button', { name: a.submit }))

      await waitFor(() => {
        expect(describedBy(within(dialog).getByLabelText(a.kwh))).toBe(a[key])
      })
      expect(api.requests).toEqual([])
    },
  )

  it.each([
    ['0', 0],
    ['999999999.999', 999999999.999],
    ['0,001', 0.001],
  ] as const)('accepts %s kWh at the edge', async (value, kwh) => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)

    await user.type(within(dialog).getByLabelText(a.kwh), value)
    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    await waitFor(() => {
      expect(api.requests.map((request) => (request.body as { kwh: number }).kwh)).toEqual([kwh])
    })
  })

  it('asks for a time when the date is cleared, and sends nothing', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)

    await user.clear(within(dialog).getByLabelText(a.date))
    await user.type(within(dialog).getByLabelText(a.kwh), '1')
    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    await waitFor(() => {
      expect(describedBy(timeSelect(dialog, language))).toBe(a.required)
    })
    expect(api.requests).toEqual([])
  })

  it('marks the kWh field for a 400 on kwh', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    server.use(
      http.post(readingsUrl(':id'), () =>
        problemResponse({
          status: 400,
          code: 'Validation.Failed',
          errors: { kwh: ['Too big.'] },
        }),
      ),
    )
    const dialog = await openDialog(user, section, language)
    await user.type(within(dialog).getByLabelText(a.kwh), '1')

    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    await waitFor(() => {
      expect(describedBy(within(dialog).getByLabelText(a.kwh))).toBe(a.invalid)
    })
  })

  it('marks the time field for a 400 on startUtc', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    server.use(
      http.post(readingsUrl(':id'), () =>
        problemResponse({
          status: 400,
          code: 'Validation.Failed',
          errors: { startUtc: ['Out of range.'] },
        }),
      ),
    )
    const dialog = await openDialog(user, section, language)
    await user.type(within(dialog).getByLabelText(a.kwh), '1')

    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    await waitFor(() => {
      expect(describedBy(timeSelect(dialog, language))).toBe(a.invalid)
    })
    expect(timeSelect(dialog, language).getAttribute('aria-invalid')).toBe('true')
  })

  it.each([
    [
      'a missing object',
      () => problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' }),
      'objectGone',
    ],
    [
      'a server error',
      () => problemResponse({ status: 500, code: 'General.Unexpected' }),
      'unexpected',
    ],
  ] as const)(
    'shows the message for %s in the dialog, keeps it open, and reads the list no more',
    async (_name, failure, key) => {
      const user = userEvent.setup()
      const { api, section } = await openAutumn(language)
      server.use(http.post(readingsUrl(':id'), failure))
      const dialog = await openDialog(user, section, language)
      await user.type(within(dialog).getByLabelText(a.kwh), '1')
      const before = api.listRequests.length

      await user.click(within(dialog).getByRole('button', { name: a.submit }))

      const text = key === 'objectGone' ? a.objectGone : t.unexpected
      expect(await within(dialog).findByText(text)).toBeTruthy()
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50))
      })
      expect([
        api.listRequests.length,
        within(section).getByRole('status', { hidden: true }).textContent,
      ]).toEqual([before, ''])
    },
  )

  it('shows the message for a lost connection and keeps the dialog open', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    server.use(http.post(readingsUrl(':id'), () => HttpResponse.error()))
    const dialog = await openDialog(user, section, language)
    await user.type(within(dialog).getByLabelText(a.kwh), '1')

    await user.click(within(dialog).getByRole('button', { name: a.submit }))

    expect(await within(dialog).findByText(t.network)).toBeTruthy()
  })

  it('closes with Cancel and sends nothing', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)
    const dialog = await openDialog(user, section, language)

    await user.click(within(dialog).getByRole('button', { name: a.cancel }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect([
      api.requests,
      document.activeElement === within(section).getByRole('button', { name: t.add }),
    ]).toEqual([[], true])
  })

  it('is a full screen dialog at 360 px', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language, 360)

    const dialog = await openDialog(user, section, language)

    expect(dialog.classList.contains('MuiDialog-paperFullScreen')).toBe(true)
  })

  it('is not full screen at 900 px', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language, 900)

    const dialog = await openDialog(user, section, language)

    expect(dialog.classList.contains('MuiDialog-paperFullScreen')).toBe(false)
  })
})
