import { within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { problemResponse } from '@wattwise/core/testing'
import { installReadingsApi } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsUrl } from '@/testing/mocks/handlers/consumption-readings'
import { namas2Id } from '@/testing/mocks/handlers/consumption-objects'
import { server } from '@/testing/mocks/server'
import {
  autumnReadings,
  fieldOf,
  objectPath,
  pinToday,
  readingsSection,
  readingsText,
  returnedReadings,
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

// The messages of the range form, written out by hand.
const message = {
  en: {
    required: 'This field is required',
    invalid: 'This value is not valid',
    order: "The end date can't be before the start date",
    tooLong: 'Choose a range of at most 37 months',
  },
  lt: {
    required: 'Privalomas laukas',
    invalid: 'Neteisinga reikšmė',
    order: 'Pabaigos data negali būti ankstesnė už pradžios datą',
    tooLong: 'Pasirinkite ne ilgesnį kaip 37 mėnesių laikotarpį',
  },
} as const

const setDay = async (user: User, field: HTMLInputElement, day: string) => {
  await user.clear(field)
  if (day !== '') {
    await user.type(field, day)
  }
}

const openAutumn = async (language: Language, width = 360) => {
  pinToday()
  const api = installReadingsApi([...autumnReadings(), ...returnedReadings()])
  render(language, width)
  const section = await readingsSection(readingsText[language].region)
  await waitForRows(section, 25)
  return { api, section }
}

/** The text of a field's helper text, found through its `aria-describedby`. */
const describedBy = (field: HTMLElement) =>
  (field.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim()

describe.each(languages)('Range form of the readings in %s', (language) => {
  const t = readingsText[language]
  const m = message[language]

  it('says the From date is required, and sends nothing', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)

    await setDay(user, fieldOf(section, t.from), '')
    await user.click(within(section).getByRole('button', { name: t.show }))

    expect([
      describedBy(fieldOf(section, t.from)),
      fieldOf(section, t.from).getAttribute('aria-invalid'),
      api.listRequests.length,
    ]).toEqual([m.required, 'true', 2])
  })

  it('says the To date is required when it is cleared', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)

    await setDay(user, fieldOf(section, t.to), '')
    await user.click(within(section).getByRole('button', { name: t.show }))

    expect([describedBy(fieldOf(section, t.to)), api.listRequests.length]).toEqual([m.required, 2])
  })

  it('says the end can not be before the start, on the To field', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)

    await setDay(user, fieldOf(section, t.from), '2025-10-27')
    await user.click(within(section).getByRole('button', { name: t.show }))

    expect([
      describedBy(fieldOf(section, t.to)),
      describedBy(fieldOf(section, t.from)),
      api.listRequests.length,
    ]).toEqual([m.order, '', 2])
  })

  it('accepts a single day: From equal to To', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)

    await setDay(user, fieldOf(section, t.from), '2025-10-26')
    await user.click(within(section).getByRole('button', { name: t.show }))

    expect([describedBy(fieldOf(section, t.to)), api.listRequests.length]).toEqual(['', 2])
  })

  it('refuses a range one day longer than 37 months', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)

    // The day after 2025-10-26 is 2025-10-27, one day after 2022-09-26 plus 37 months.
    await setDay(user, fieldOf(section, t.from), '2022-09-26')
    await user.click(within(section).getByRole('button', { name: t.show }))

    expect([describedBy(fieldOf(section, t.to)), api.listRequests.length]).toEqual([m.tooLong, 2])
  })

  it('takes a range of exactly 37 months and asks for it', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)

    await setDay(user, fieldOf(section, t.from), '2022-09-27')
    await user.click(within(section).getByRole('button', { name: t.show }))

    await waitForRows(section, 49)
    expect(api.listRequests[api.listRequests.length - 1]?.search).toBe(
      '?energyType=P%2B&from=2022-09-27&to=2025-10-26',
    )
  })

  it('asks for nothing while a date is only typed: the range applies on Show', async () => {
    const user = userEvent.setup()
    const { api, section } = await openAutumn(language)

    await setDay(user, fieldOf(section, t.from), '2025-10-25')

    expect(api.listRequests.length).toBe(2)
  })

  it('marks From and shows no retry for a 400 on from', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    server.use(
      http.get(readingsUrl(':id'), ({ request }) =>
        new URL(request.url).searchParams.get('from') === '2025-01-05'
          ? problemResponse({
              status: 400,
              code: 'Validation.Failed',
              errors: { from: ['From is not a date.'] },
            })
          : undefined,
      ),
    )

    await setDay(user, fieldOf(section, t.from), '2025-01-05')
    await user.click(within(section).getByRole('button', { name: t.show }))

    await within(section).findByText(m.invalid)
    expect([
      describedBy(fieldOf(section, t.from)),
      describedBy(fieldOf(section, t.to)),
      within(section).queryByRole('button', { name: t.retry }),
      document.activeElement === fieldOf(section, t.from),
    ]).toEqual([m.invalid, '', null, true])
  })

  it('marks To for a 400 on to', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    server.use(
      http.get(readingsUrl(':id'), ({ request }) =>
        new URL(request.url).searchParams.get('from') === '2025-01-05'
          ? problemResponse({
              status: 400,
              code: 'Validation.Failed',
              errors: { to: ['To is not a date.'] },
            })
          : undefined,
      ),
    )

    await setDay(user, fieldOf(section, t.from), '2025-01-05')
    await user.click(within(section).getByRole('button', { name: t.show }))

    await within(section).findByText(m.invalid)
    expect([
      describedBy(fieldOf(section, t.to)),
      describedBy(fieldOf(section, t.from)),
      within(section).queryByRole('button', { name: t.retry }),
    ]).toEqual([m.invalid, '', null])
  })

  it.each([
    [
      'a server error',
      () => problemResponse({ status: 500, code: 'General.Unexpected' }),
      'unexpected',
    ],
    ['a lost connection', () => HttpResponse.error(), 'network'],
  ] as const)(
    'keeps the controls and offers "Try again" after %s on a new range',
    async (_name, failure, text) => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language)
      let failed = false
      server.use(
        http.get(readingsUrl(':id'), ({ request }) => {
          if (!failed && new URL(request.url).searchParams.get('from') === '2025-01-05') {
            failed = true
            return failure()
          }
          return undefined
        }),
      )
      const from = fieldOf(section, t.from)

      await setDay(user, from, '2025-01-05')
      await user.click(within(section).getByRole('button', { name: t.show }))

      expect(await within(section).findByText(t[text])).toBeTruthy()
      expect([
        fieldOf(section, t.from) === from,
        from.value,
        within(section).getByRole('button', { name: t.show }).tagName,
      ]).toEqual([true, '2025-01-05', 'BUTTON'])
      await user.click(within(section).getByRole('button', { name: t.retry }))
      await waitForRows(section, 49)
    },
  )

  it('keeps the From and To fields, and the focus, when the energy type changes', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await setDay(user, fieldOf(section, t.from), '2025-10-20')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitForRows(section, 49)
    const from = fieldOf(section, t.from)
    const to = fieldOf(section, t.to)
    // A typed, unapplied date.
    await setDay(user, from, '2025-10-21')

    const minus = within(section).getByRole('radio', { name: t.typeMinus })
    await user.click(minus)

    await waitForRows(section, 3)
    expect([
      fieldOf(section, t.from) === from,
      fieldOf(section, t.to) === to,
      from.value,
      document.activeElement === minus,
    ]).toEqual([true, true, '2025-10-21', true])
  })

  it('moves From and To to the last day with a reading for "Go to the last day"', async () => {
    const user = userEvent.setup()
    const { section } = await openAutumn(language)
    await setDay(user, fieldOf(section, t.from), '2025-10-20')
    await user.click(within(section).getByRole('button', { name: t.show }))
    await waitForRows(section, 49)

    await user.click(within(section).getByRole('button', { name: t.goToLast }))

    await waitForRows(section, 25)
    expect([fieldOf(section, t.from).value, fieldOf(section, t.to).value]).toEqual([
      '2025-10-26',
      '2025-10-26',
    ])
  })
})

describe('Range form wiring', () => {
  it('uses the object of the page in every readings request', async () => {
    pinToday()
    const api = installReadingsApi(autumnReadings())
    render('en')
    const section = await readingsSection('Readings')
    await waitForRows(section, 25)

    expect(api.listRequests.map((url) => url.pathname)).toEqual([
      `/api/v1/consumption-objects/${namas2Id}/readings`,
      `/api/v1/consumption-objects/${namas2Id}/readings`,
    ])
  })
})
