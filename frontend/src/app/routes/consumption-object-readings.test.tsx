import { within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installReadingsApi } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsSeries } from '@/testing/mocks/handlers/consumption-readings'
import type { ReadingFixture } from '@/testing/mocks/handlers/consumption-readings'
import {
  autumnDayTimes,
  autumnReadings,
  dayHeaders,
  fieldOf,
  objectPath,
  pinToday,
  plain,
  readingsSection,
  readingsText,
  returnedReadings,
  rowTexts,
  springDayTimes,
  tableRegion,
  waitForRows,
} from '@/testing/readings'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

const languages = ['en', 'lt'] as const

afterEach(() => {
  vi.useRealTimers()
})

const render = (language: Language, width = 360) =>
  renderRoutesAt(routes, objectPath, { session: 'signedIn', language, width })

const minusKwh = {
  en: ['0.500', '1.000', '1.500'],
  lt: ['0,500', '1,000', '1,500'],
} as const

const summary = {
  en: {
    s25: 'Showing 25 of 25 readings',
    s3: 'Showing 3 of 3 readings',
    s23: 'Showing 23 of 23 readings',
  },
  lt: {
    s25: 'Rodoma 25 iš 25 rodmenų',
    s3: 'Rodoma 3 iš 3 rodmenų',
    s23: 'Rodoma 23 iš 23 rodmenų',
  },
} as const

describe.each(languages)('Readings region in %s', (language) => {
  const t = readingsText[language]

  it('asks for today first, then settles on the last Vilnius day with a reading', async () => {
    pinToday()
    const api = installReadingsApi(autumnReadings())
    render(language)

    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    expect(api.listRequests.map((url) => url.search)).toEqual([
      '?energyType=P%2B&from=2025-11-03&to=2025-11-03',
      '?energyType=P%2B&from=2025-10-26&to=2025-10-26',
    ])
  })

  it('puts the settled day in the From and To fields', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    render(language)

    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    expect([
      fieldOf(section, t.from).getAttribute('type'),
      fieldOf(section, t.from).value,
      fieldOf(section, t.to).value,
    ]).toEqual(['date', '2025-10-26', '2025-10-26'])
  })

  it('gives the date fields the language of the app', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    render(language)

    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    expect([
      within(section).getByLabelText(t.from).getAttribute('lang'),
      within(section).getByLabelText(t.to).getAttribute('lang'),
    ]).toEqual([language, language])
  })

  it('stays on today when the energy type has no readings, and offers to add one', async () => {
    pinToday()
    const api = installReadingsApi([])
    render(language)

    const section = await readingsSection(t.region)

    expect(await within(section).findByText(t.emptyNone)).toBeTruthy()
    expect([
      api.listRequests.map((url) => url.search),
      fieldOf(section, t.from).value,
      within(section).getByRole('button', { name: t.add }).textContent,
      within(section).queryByRole('button', { name: t.deleteRange }),
    ]).toEqual([['?energyType=P%2B&from=2025-11-03&to=2025-11-03'], '2025-11-03', t.add, null])
  })

  it('shows the totals and the stored extent over all time', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    render(language)

    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    expect([
      within(section).getByText(summary[language].s25).getAttribute('aria-live'),
      within(section).getByText(t.extentAutumn).tagName,
    ]).toEqual(['polite', 'P'])
  })

  it('offers "Go to the last day" only when the range is another day', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    const before = within(section).queryByRole('button', { name: t.goToLast })

    const from = within(section).getByLabelText(t.from)
    await user.clear(from)
    await user.type(from, '2025-10-25')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitForRows(section, 49)

    expect(before).toBeNull()
    expect(within(section).getByRole('button', { name: t.goToLast })).toBeTruthy()
  })

  it('shows the empty range with the extent and the way back to the data', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    const from = within(section).getByLabelText(t.from)
    const to = within(section).getByLabelText(t.to)
    await user.clear(from)
    await user.type(from, '2025-01-01')
    await user.clear(to)
    await user.type(to, '2025-01-02')
    await user.click(within(section).getByRole('button', { name: t.show }))

    expect(await within(section).findByText(t.emptyRange)).toBeTruthy()
    expect([
      within(section).getByText(t.extentAutumn).tagName,
      within(section).getByRole('button', { name: t.deleteRange }).hasAttribute('disabled'),
      within(section).getByRole('button', { name: t.goToLast }).tagName,
      within(section).queryByRole('region', { name: t.tableRegion }),
    ]).toEqual(['P', true, 'BUTTON', null])
  })

  it('goes back to the last day with readings', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    const from = within(section).getByLabelText(t.from)
    await user.clear(from)
    await user.type(from, '2025-10-25')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitForRows(section, 49)

    await user.click(within(section).getByRole('button', { name: t.goToLast }))

    await waitForRows(section, 25)
    expect([fieldOf(section, t.from).value, fieldOf(section, t.to).value]).toEqual([
      '2025-10-26',
      '2025-10-26',
    ])
  })

  it('leaves the focus on the "Readings" heading after "Go to the last day with readings"', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    const from = within(section).getByLabelText(t.from)
    await user.clear(from)
    await user.type(from, '2025-10-25')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitForRows(section, 49)

    await user.click(within(section).getByRole('button', { name: t.goToLast }))

    await waitForRows(section, 25)
    expect(document.activeElement).toBe(
      within(section).getByRole('heading', { level: 2, name: t.region }),
    )
  })
})

describe.each(languages)('Energy type of the readings in %s', (language) => {
  const t = readingsText[language]

  it('shows P+ chosen, in a group named "Energy type" with both choices', async () => {
    pinToday()
    installReadingsApi([...autumnReadings(), ...returnedReadings()])
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    const group = within(section).getByRole('radiogroup', { name: t.energyType })

    expect(
      within(group)
        .getAllByRole('radio')
        .map((radio) => [radio.closest('label')?.textContent, (radio as HTMLInputElement).checked]),
    ).toEqual([
      [t.typePlus, true],
      [t.typeMinus, false],
    ])
  })

  it('shows the returned energy, from its own last day, when P- is chosen', async () => {
    pinToday()
    const api = installReadingsApi([...autumnReadings(), ...returnedReadings()])
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))

    await waitForRows(section, 3)
    expect([
      api.listRequests.slice(2).map((url) => url.search),
      rowTexts(section).map((row) => row[1]),
      within(section).getByText(t.extentMinus).tagName,
    ]).toEqual([
      [
        '?energyType=P-&from=2025-11-03&to=2025-11-03',
        '?energyType=P-&from=2025-10-20&to=2025-10-20',
      ],
      minusKwh[language],
      'P',
    ])
  })

  it('keeps the range the user chose when the type changes', async () => {
    pinToday()
    const api = installReadingsApi([...autumnReadings(), ...returnedReadings()])
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)
    const from = within(section).getByLabelText(t.from)
    await user.clear(from)
    await user.type(from, '2025-10-20')
    await user.click(within(section).getByRole('button', { name: t.show }))
    // The P+ readings of 20 to 26 October are the 49 of the 25th and 26th.
    await waitForRows(section, 49)

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))

    await waitForRows(section, 3)
    expect(api.listRequests[api.listRequests.length - 1]?.search).toBe(
      '?energyType=P-&from=2025-10-20&to=2025-10-26',
    )
  })

  it('says there are no P- readings when the type has none', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    await user.click(within(section).getByRole('radio', { name: t.typeMinus }))

    expect(await within(section).findByText(t.emptyNoneMinus)).toBeTruthy()
  })
})

describe.each(languages)('Readings table in %s', (language) => {
  const t = readingsText[language]

  const sourceDay = (): ReadingFixture[] => [
    ...readingsSeries({
      energyType: 'P+',
      firstUtc: '2025-10-19T21:00:00Z',
      count: 1,
      resolutionMinutes: 60,
      kwh: () => 1234.5,
    }),
    ...readingsSeries({
      energyType: 'P+',
      firstUtc: '2025-10-19T22:00:00Z',
      count: 1,
      resolutionMinutes: 60,
      kwh: () => 0.25,
      source: 'manual',
    }),
    ...readingsSeries({
      energyType: 'P+',
      firstUtc: '2025-10-19T23:00:00Z',
      count: 1,
      resolutionMinutes: 60,
      kwh: () => 2.3456,
      quality: 'estimated',
    }),
  ]

  const kwh = {
    en: ['1,234.500', '0.250', '2.346'],
    lt: ['1 234,500', '0,250', '2,346'],
  } as const

  it('folds the source into the time cell and drops its column at 360', async () => {
    pinToday()
    installReadingsApi(sourceDay())
    render(language, 360)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)

    expect([
      within(tableRegion(section))
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
      rowTexts(section).map((row) => row[0]),
    ]).toEqual([
      [t.columnTime, t.columnKwh, t.columnActions],
      [`00:00${t.imported}`, `01:00${t.manual}`, `02:00${t.estimated}`],
    ])
  })

  it('shows the source of each reading at 900: imported, manual and estimated', async () => {
    pinToday()
    installReadingsApi(sourceDay())
    render(language, 900)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)

    expect(rowTexts(section)).toEqual([
      ['00:00', kwh[language][0], t.imported, ''],
      ['01:00', kwh[language][1], t.manual, ''],
      ['02:00', kwh[language][2], t.estimated, ''],
    ])
  })

  it('keeps the comma of an estimated source inside a span that does not break, then the word', async () => {
    pinToday()
    installReadingsApi(sourceDay())
    render(language, 900)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)

    const cell = within(section).getAllByRole('row')[4]?.querySelectorAll('td')[1]
    const span = cell?.querySelector('span')
    expect([
      span?.textContent,
      span === null || span === undefined ? '' : getComputedStyle(span).whiteSpace,
      cell?.textContent,
    ]).toEqual([t.estimatedFirst, 'nowrap', t.estimated])
  })

  it('makes the table region the containing block of the hidden Actions header', async () => {
    pinToday()
    installReadingsApi(sourceDay())
    render(language, 900)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)

    expect(getComputedStyle(tableRegion(section)).position).toBe('relative')
  })

  it.each(['UTC', 'Europe/Vilnius'])(
    'lists the 25 hours of the autumn clock change with their zones when the machine is in %s',
    async (zone) => {
      const original = process.env.TZ
      process.env.TZ = zone
      try {
        pinToday()
        installReadingsApi(autumnReadings())
        render(language, 900)
        const section = await readingsSection(t.region)
        await waitForRows(section, 25)

        expect([rowTexts(section).map((row) => row[0]), dayHeaders(section)]).toEqual([
          autumnDayTimes,
          [t.day26],
        ])
      } finally {
        if (original === undefined) {
          delete process.env.TZ
        } else {
          process.env.TZ = original
        }
      }
    },
  )

  it.each(['UTC', 'Europe/Vilnius'])(
    'lists the 23 hours of the spring clock change, with no 03:00, when the machine is in %s',
    async (zone) => {
      const original = process.env.TZ
      process.env.TZ = zone
      try {
        pinToday()
        installReadingsApi(
          readingsSeries({
            energyType: 'P+',
            firstUtc: '2025-03-29T22:00:00Z',
            count: 23,
            resolutionMinutes: 60,
          }),
        )
        render(language, 900)
        const section = await readingsSection(t.region)
        await waitForRows(section, 23)

        expect([
          rowTexts(section).map((row) => row[0]),
          within(section).getByText(summary[language].s23).tagName,
        ]).toEqual([springDayTimes, 'P'])
      } finally {
        if (original === undefined) {
          delete process.env.TZ
        } else {
          process.env.TZ = original
        }
      }
    },
  )

  it('shows the time alone, with no zone, on a day without a clock change', async () => {
    pinToday()
    installReadingsApi(returnedReadings().map((reading) => ({ ...reading, energyType: 'P+' })))
    render(language, 900)
    const section = await readingsSection(t.region)
    await waitForRows(section, 3)

    expect(rowTexts(section).map((row) => row[0])).toEqual(['00:00', '01:00', '02:00'])
  })

  it('puts one day header over the day, as a row group header', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    render(language, 900)
    const section = await readingsSection(t.region)

    await waitForRows(section, 25)

    expect(
      Array.from(tableRegion(section).querySelectorAll('tbody')).map((body) => [
        body.querySelector('th[scope="rowgroup"]')?.textContent,
        body.querySelectorAll('th[scope="row"]').length,
      ]),
    ).toEqual([[t.day26, 25]])
  })

  it('names the actions button of each row after the reading, with its zone', async () => {
    pinToday()
    installReadingsApi(autumnReadings())
    render(language, 900)
    const section = await readingsSection(t.region)
    await waitForRows(section, 25)

    const names = within(section)
      .getAllByRole('button', { name: /./ })
      .map((button) => plain(button.getAttribute('aria-label')))

    expect(
      names.filter((name) => name.includes(t.sample26a) || name.includes(t.sample26b)),
    ).toEqual([t.rowActions(t.sample26a), t.rowActions(t.sample26b)])
  })
})
