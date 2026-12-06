import { act, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGate, problemResponse } from '@wattwise/core/testing'
import { installReadingsApi } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsSeries, readingsUrl } from '@/testing/mocks/handlers/consumption-readings'
import { server } from '@/testing/mocks/server'
import {
  dayHeaders,
  fieldOf,
  named,
  objectPath,
  pinToday,
  readingsSection,
  readingsText,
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

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

const render = (language: Language, width = 360) =>
  renderRoutesAt(routes, objectPath, { session: 'signedIn', language, width })

// Seven hourly readings on 20 October 2025 (UTC+3: 00:00 to 06:00), three to a page.
const sevenReadings = () =>
  readingsSeries({
    energyType: 'P+',
    firstUtc: '2025-10-19T21:00:00Z',
    count: 7,
    resolutionMinutes: 60,
  })

const text = {
  en: {
    day20: 'Mon, Oct 20, 2025',
    s3of7: 'Showing 3 of 7 readings',
    s6of7: 'Showing 6 of 7 readings',
    s7of7: 'Showing 7 of 7 readings',
    s3of10500: 'Showing 3 of 10,500 readings',
    capped: 'Showing the first 30 of 10,500 readings. Choose a shorter range to see the rest.',
  },
  lt: {
    day20: '2025-10-20, pr',
    s3of7: 'Rodoma 3 iš 7 rodmenų',
    s6of7: 'Rodoma 6 iš 7 rodmenų',
    s7of7: 'Rodoma 7 iš 7 rodmenų',
    s3of10500: 'Rodoma 3 iš 10 500 rodmenų',
    capped:
      'Rodomi pirmieji 30 iš 10 500 rodmenų. Pasirinkite trumpesnį laikotarpį, kad pamatytumėte likusius.',
  },
} as const

const openPaged = async (language: Language, hold?: Parameters<typeof installReadingsApi>[1]) => {
  pinToday()
  const api = installReadingsApi(sevenReadings(), { pageSize: 3, ...hold })
  render(language)
  const section = await readingsSection(readingsText[language].region)
  await waitForRows(section, 3)
  return { api, section }
}

const clickLoadMore = async (user: User, section: HTMLElement, language: Language) => {
  await user.click(within(section).getByRole('button', { name: readingsText[language].loadMore }))
}

const summaryOf = (section: HTMLElement, expected: string) =>
  within(section).getByText(named(expected))

describe.each(languages)('Loading more readings in %s', (language) => {
  const t = readingsText[language]
  const s = text[language]

  it('appends each page after the one before, and each page starts at the cursor of the last', async () => {
    const user = userEvent.setup()
    const { api, section } = await openPaged(language)

    await clickLoadMore(user, section, language)
    await waitForRows(section, 6)
    await clickLoadMore(user, section, language)
    await waitForRows(section, 7)

    expect(api.listRequests.slice(2).map((url) => url.searchParams.get('cursor'))).toEqual([
      '2025-10-19T23:00:00Z',
      '2025-10-20T02:00:00Z',
    ])
  })

  it('shows the readings in order with no gap and no repeat across the pages', async () => {
    const user = userEvent.setup()
    const { section } = await openPaged(language)
    await clickLoadMore(user, section, language)
    await waitForRows(section, 6)
    await clickLoadMore(user, section, language)
    await waitForRows(section, 7)

    expect(rowTexts(section).map((row) => row[1])).toEqual(
      language === 'en'
        ? ['1.000', '2.000', '3.000', '4.000', '5.000', '6.000', '7.000']
        : ['1,000', '2,000', '3,000', '4,000', '5,000', '6,000', '7,000'],
    )
  })

  it('puts one day header over a day that goes on across the pages', async () => {
    const user = userEvent.setup()
    const { section } = await openPaged(language)
    await clickLoadMore(user, section, language)
    await waitForRows(section, 6)

    expect(dayHeaders(section)).toEqual([s.day20])
  })

  it('counts the readings shown against the total', async () => {
    const user = userEvent.setup()
    const { section } = await openPaged(language)
    const seen = [summaryOf(section, s.s3of7).tagName]

    await clickLoadMore(user, section, language)
    await waitForRows(section, 6)
    seen.push(summaryOf(section, s.s6of7).tagName)
    await clickLoadMore(user, section, language)
    await waitForRows(section, 7)
    seen.push(summaryOf(section, s.s7of7).tagName)

    expect(seen).toEqual(['P', 'P', 'P'])
  })

  it('removes "Load more" with the last page and moves the focus to the table region', async () => {
    const user = userEvent.setup()
    const { section } = await openPaged(language)
    await clickLoadMore(user, section, language)
    await waitForRows(section, 6)

    await clickLoadMore(user, section, language)

    await waitFor(() => {
      expect(document.activeElement).toBe(tableRegion(section))
    })
    expect(within(section).queryByRole('button', { name: t.loadMore })).toBeNull()
  })

  it('leaves the focus where the user moved it before the last page arrived', async () => {
    const user = userEvent.setup()
    const gate = createGate()
    const { api, section } = await openPaged(language, {
      hold: ({ url }) =>
        url.searchParams.get('cursor') === '2025-10-20T02:00:00Z' ? gate.wait : undefined,
    })
    await clickLoadMore(user, section, language)
    await waitForRows(section, 6)
    await clickLoadMore(user, section, language)
    await waitFor(() => {
      expect(api.listRequests).toHaveLength(4)
    })
    const add = within(section).getByRole('button', { name: t.add })

    add.focus()
    gate.open()

    await waitForRows(section, 7)
    expect(document.activeElement).toBe(add)
  })

  it('keeps "Load more" on the page, and sends no second request, while the next page loads', async () => {
    const user = userEvent.setup()
    const gate = createGate()
    const { api, section } = await openPaged(language, {
      hold: ({ url }) =>
        url.searchParams.get('cursor') === '2025-10-19T23:00:00Z' ? gate.wait : undefined,
    })
    const button = within(section).getByRole('button', { name: t.loadMore })

    await user.click(button)
    await waitFor(() => {
      expect(api.listRequests).toHaveLength(3)
    })
    await user.click(button)

    expect([
      within(section).getByRole('button', { name: t.loadMore }) === button,
      api.listRequests.length,
    ]).toEqual([true, 3])
    gate.open()
    await waitForRows(section, 6)
  })

  it('shows its own error and retry for a page that fails, and hides "Load more"', async () => {
    const user = userEvent.setup()
    const { section } = await openPaged(language)
    let failed = false
    server.use(
      http.get(readingsUrl(':id'), ({ request }) => {
        if (!failed && new URL(request.url).searchParams.get('cursor') === '2025-10-19T23:00:00Z') {
          failed = true
          return problemResponse({ status: 500, code: 'General.Unexpected' })
        }
        return undefined
      }),
    )

    await clickLoadMore(user, section, language)

    expect(await within(section).findByText(t.unexpected)).toBeTruthy()
    expect([
      within(section).queryByRole('button', { name: t.loadMore }),
      rowTexts(section).length,
    ]).toEqual([null, 3])
    await user.click(within(section).getByRole('button', { name: t.retry }))
    await waitForRows(section, 6)
    expect(within(section).getByRole('button', { name: t.loadMore }).tagName).toBe('BUTTON')
  })
})

describe.each(languages)('The cap of 10 pages in %s', (language) => {
  const t = readingsText[language]
  const s = text[language]

  // 10,500 hourly readings from 1 January 2025 (Vilnius) to 14 March 2026, three to a page: the
  // total is real, the pages are small so that ten of them stay cheap to render.
  const openCapped = async (hold?: Parameters<typeof installReadingsApi>[1]) => {
    pinToday()
    const api = installReadingsApi(
      readingsSeries({
        energyType: 'P+',
        firstUtc: '2024-12-31T22:00:00Z',
        count: 10_500,
        resolutionMinutes: 60,
      }),
      { pageSize: 3, ...hold },
    )
    const user = userEvent.setup()
    render(language)
    const section = await readingsSection(t.region)
    await waitFor(() => {
      expect(fieldOf(section, t.from).value).toBe('2026-03-14')
    })
    const from = fieldOf(section, t.from)
    await user.clear(from)
    await user.type(from, '2025-01-01')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitFor(() => {
      expect(within(section).getByText(named(s.s3of10500))).toBeTruthy()
    })
    return { api, section, user }
  }

  const loadToTheCap = async (user: User, section: HTMLElement) => {
    for (let pages = 2; pages <= 10; pages += 1) {
      await clickLoadMore(user, section, language)
      await waitForRows(section, pages * 3)
    }
  }

  it('stops at 30 readings and says to choose a shorter range', async () => {
    const { section, user } = await openCapped()

    await loadToTheCap(user, section)

    expect([
      within(section).getByText(named(s.capped)).tagName,
      within(section).queryByRole('button', { name: t.loadMore }),
      within(section).getByRole('button', { name: t.changeRange }).tagName,
    ]).toEqual(['P', null, 'BUTTON'])
  })

  it('asks for no 11th page', async () => {
    const { api, section, user } = await openCapped()

    await loadToTheCap(user, section)

    expect(api.listRequests.filter((url) => url.searchParams.has('cursor'))).toHaveLength(9)
  })

  it('moves the focus to "Change the range" when the cap replaces "Load more"', async () => {
    const { section, user } = await openCapped()

    await loadToTheCap(user, section)

    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(section).getByRole('button', { name: t.changeRange }),
      )
    })
  })

  it('waits for the tenth page before it moves the focus, and then it goes to "Change the range"', async () => {
    const gate = createGate()
    let cursorRequests = 0
    const { api, section, user } = await openCapped({
      hold: ({ url }) => {
        if (!url.searchParams.has('cursor')) {
          return undefined
        }
        cursorRequests += 1
        return cursorRequests === 9 ? gate.wait : undefined
      },
    })
    for (let pages = 2; pages <= 9; pages += 1) {
      await clickLoadMore(user, section, language)
      await waitForRows(section, pages * 3)
    }
    await clickLoadMore(user, section, language)
    await waitFor(() => {
      expect(api.listRequests.filter((url) => url.searchParams.has('cursor'))).toHaveLength(9)
    })
    await settle()

    const whileWaiting = [
      document.activeElement === document.body,
      within(section).queryByRole('button', { name: t.changeRange }),
    ]
    gate.open()

    await waitForRows(section, 30)
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(section).getByRole('button', { name: t.changeRange }),
      )
    })
    expect(whileWaiting).toEqual([true, null])
  })

  it('moves the focus to the From field from "Change the range"', async () => {
    const { section, user } = await openCapped()
    await loadToTheCap(user, section)

    await user.click(within(section).getByRole('button', { name: t.changeRange }))

    expect(document.activeElement).toBe(fieldOf(section, t.from))
  })
})
