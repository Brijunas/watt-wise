import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { selectSessionStatus, sessionEnded } from '@wattwise/core'
import { createGate, problemResponse } from '@wattwise/core/testing'
import {
  consumptionText,
  createdId,
  installConsumptionApi,
  installGatedConsumptionList,
  leaveCases,
} from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import {
  consumptionObjectsUrl,
  ilgasId,
  jonasId,
  namas2Id,
  namasId,
  ystaId,
} from '@/testing/mocks/handlers/consumption-objects'
import { server } from '@/testing/mocks/server'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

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
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const languages = ['en', 'lt'] as const

// The creation order of the fixtures is Namas 10, Ysta, Namas 2, Jonas, Ilgas. The orders and the
// number formats below are what ICU gives Node's `Intl` for "en" and "lt": they depend on it.
const sortedNames = {
  en: ['Ilgas', 'Jonas', 'Namas 2', 'Namas 10', 'Ysta'],
  lt: ['Ilgas', 'Ysta', 'Jonas', 'Namas 2', 'Namas 10'],
}
const sortedIds = {
  en: [ilgasId, jonasId, namas2Id, namasId, ystaId],
  lt: [ilgasId, ystaId, jonasId, namas2Id, namasId],
}
const sortedPower = {
  en: [
    'Permitted power: Not set',
    'Permitted power: 1,234.568 kW',
    'Permitted power: 7.5 kW',
    'Permitted power: 11 kW',
    'Permitted power: Not set',
  ],
  lt: [
    'Leistinoji galia: Nenurodyta',
    'Leistinoji galia: Nenurodyta',
    'Leistinoji galia: 1 234,568 kW',
    'Leistinoji galia: 7,5 kW',
    'Leistinoji galia: 11 kW',
  ],
}

const h1 = (name: string) => screen.findByRole('heading', { level: 1, name })
const listItems = async (title: string) =>
  within(await screen.findByRole('list', { name: title })).getAllByRole('listitem')

const openCreateDialog = async (user: ReturnType<typeof userEvent.setup>, language: Language) => {
  const t = consumptionText[language]
  await user.click(await screen.findByRole('button', { name: t.add }))
  return screen.findByRole('dialog', { name: t.createTitle })
}

const render = (language: Language, width = 360) =>
  renderRoutesAt(routes, '/consumption', { session: 'signedIn', language, width })

describe.each(languages)('Consumption list in %s', (language) => {
  const t = consumptionText[language]

  it('lists the objects in the language collator order with their permitted power', async () => {
    installConsumptionApi()
    render(language)

    const items = await listItems(t.title)

    expect(
      items.map((item) => within(item).getByRole('heading', { level: 2 }).textContent),
    ).toEqual(sortedNames[language])
    expect(
      items.map(
        (item) => within(item).getByText(/^(Permitted power|Leistinoji galia):/).textContent,
      ),
    ).toEqual(sortedPower[language])
  })

  it('links each card to the page of its object', async () => {
    installConsumptionApi()
    render(language)

    const items = await listItems(t.title)

    expect(items.map((item) => within(item).getByRole('link').getAttribute('href'))).toEqual(
      sortedIds[language].map((id) => `/consumption/${id}`),
    )
  })

  it('shows a loader with the page heading while the list loads', async () => {
    const list = installGatedConsumptionList([])
    render(language)
    await waitFor(() => {
      expect(list.requested).toBe(true)
    })

    expect(await h1(t.title)).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: t.loading })).toBeTruthy()
    expect(screen.queryByText(t.empty)).toBeNull()
    list.open()
    expect(await screen.findByText(t.empty)).toBeTruthy()
  })

  it('shows the empty state with the Add button', async () => {
    installConsumptionApi([])
    render(language)

    expect(await screen.findByText(t.empty)).toBeTruthy()
    expect(screen.getByRole('button', { name: t.add })).toBeTruthy()
    expect(screen.queryByRole('list', { name: t.title })).toBeNull()
  })

  it('shows the error with a retry that loads the list', async () => {
    const user = userEvent.setup()
    let fail = true
    server.use(
      http.get(consumptionObjectsUrl(), () =>
        fail
          ? problemResponse({ status: 500, code: 'General.Unexpected' })
          : HttpResponse.json([{ id: namasId, name: 'Namas', permittedPowerKw: null }]),
      ),
    )
    render(language)

    expect(await screen.findByText(t.unexpected)).toBeTruthy()
    expect(screen.queryByRole('button', { name: t.add })).toBeNull()

    fail = false
    await user.click(screen.getByRole('button', { name: t.retry }))

    expect(await listItems(t.title)).toHaveLength(1)
    expect(screen.queryByText(t.unexpected)).toBeNull()
  })

  it('shows the network message when the list cannot be reached', async () => {
    server.use(http.get(consumptionObjectsUrl(), () => HttpResponse.error()))
    render(language)

    expect(await screen.findByText(t.network)).toBeTruthy()
    expect(screen.getByRole('button', { name: t.retry })).toBeTruthy()
  })

  it('shows no deleted notice text on a plain visit, in an empty status region', async () => {
    installConsumptionApi()
    render(language)
    await listItems(t.title)

    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('keeps showing the list when a refetch after a failed write fails', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)
    await listItems(t.title)
    server.use(
      http.get(consumptionObjectsUrl(), () =>
        problemResponse({ status: 500, code: 'General.Unexpected' }),
      ),
      http.post(consumptionObjectsUrl(), () =>
        problemResponse({ status: 409, code: 'Consumption.NameTaken' }),
      ),
    )
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Namas 2')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    expect(await within(dialog).findByText(t.nameTaken)).toBeTruthy()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    await user.click(within(dialog).getByRole('button', { name: t.cancel }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(await listItems(t.title)).toHaveLength(5)
    expect(screen.queryByText(t.unexpected)).toBeNull()
  })

  it('sends a signed-out visitor to the sign-in page', async () => {
    const { router } = renderRoutesAt(routes, '/consumption', { session: 'signedOut', language })

    expect(await h1(t.signInTitle)).toBeTruthy()
    expect(router.state.location.pathname).toBe('/sign-in')
  })
})

describe('Consumption list and the language switch', () => {
  it('sorts again with the other language collator', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render('en', 900)
    await listItems('Consumption')

    await user.click(screen.getByRole('button', { name: 'Language: EN' }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Lietuvių' }))

    const items = await listItems('Suvartojimas')
    expect(
      items.map((item) => within(item).getByRole('heading', { level: 2 }).textContent),
    ).toEqual(sortedNames.lt)
  })
})

describe.each(languages)('Creating an object in %s', (language) => {
  const t = consumptionText[language]

  it('opens the dialog with the empty fields and the focus on the name', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)

    const dialog = await openCreateDialog(user, language)

    expect(within(dialog).getByLabelText<HTMLInputElement>(t.name).value).toBe('')
    expect(within(dialog).getByLabelText<HTMLInputElement>(t.power).value).toBe('')
    expect(document.activeElement).toBe(within(dialog).getByLabelText(t.name))
  })

  it('offers a decimal keyboard for the power', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)

    const dialog = await openCreateDialog(user, language)

    expect(within(dialog).getByLabelText(t.power).getAttribute('inputmode')).toBe('decimal')
  })

  it('creates the object, opens its page and focuses the page heading', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    const { router } = render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.type(within(dialog).getByLabelText(t.power), '7,5')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    const heading = await h1('Garažas')
    expect(router.state.location.pathname).toBe(`/consumption/${createdId}`)
    expect(api.requests).toEqual([
      { method: 'POST', body: { name: 'Garažas', permittedPowerKw: 7.5 } },
    ])
    await waitFor(() => {
      expect(document.activeElement).toBe(heading)
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('leaves one history entry for the new page: a step back lands on the list', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const { router } = render(language)
    const dialog = await openCreateDialog(user, language)
    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))
    await h1('Garažas')
    await waitFor(() => {
      expect(router.state.location.state).toBeNull()
    })

    await act(async () => {
      await router.navigate(-1)
    })

    expect(router.state.location.pathname).toBe('/consumption')
    expect(await h1(t.title)).toBeTruthy()
  })

  it('sends the name trimmed and an empty power as null', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), '  Garažas  ')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    await h1('Garažas')
    expect(api.requests).toEqual([
      { method: 'POST', body: { name: 'Garažas', permittedPowerKw: null } },
    ])
  })

  it.each([
    ['12.25', 12.25],
    ['12,25', 12.25],
    ['0,001', 0.001],
    ['999999999', 999999999],
    ['7.5000', 7.5],
  ])('sends the power %s as the number %s', async (text, expected) => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.type(within(dialog).getByLabelText(t.power), text)
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    await h1('Garažas')
    expect(api.requests).toEqual([
      { method: 'POST', body: { name: 'Garažas', permittedPowerKw: expected } },
    ])
  })

  it('puts the name taken message on the name field, focused, without an alert', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.post(consumptionObjectsUrl(), () =>
        problemResponse({ status: 409, code: 'Consumption.NameTaken' }),
      ),
    )
    const { router } = render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Namas 2')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    const name = within(dialog).getByLabelText(t.name)
    expect(await within(dialog).findByText(t.nameTaken)).toBeTruthy()
    expect(name.getAttribute('aria-invalid')).toBe('true')
    const describedBy = name.getAttribute('aria-describedby')
    expect(describedBy === null ? null : document.getElementById(describedBy)?.textContent).toBe(
      t.nameTaken,
    )
    expect(document.activeElement).toBe(name)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(router.state.location.pathname).toBe('/consumption')
  })

  it('marks both fields invalid for a validation answer and focuses the name', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.post(consumptionObjectsUrl(), () =>
        problemResponse({
          status: 400,
          code: 'Validation.Failed',
          errors: { name: ['Too long'], permittedPowerKw: ['Too big'] },
        }),
      ),
    )
    render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.type(within(dialog).getByLabelText(t.power), '5')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    await waitFor(() => {
      expect(within(dialog).getAllByText(t.invalid)).toHaveLength(2)
    })
    expect(within(dialog).getByLabelText(t.name).getAttribute('aria-invalid')).toBe('true')
    expect(within(dialog).getByLabelText(t.power).getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(within(dialog).getByLabelText(t.name))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('focuses the power field when only it is marked invalid', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.post(consumptionObjectsUrl(), () =>
        problemResponse({
          status: 400,
          code: 'Validation.Failed',
          errors: { permittedPowerKw: ['Too big'] },
        }),
      ),
    )
    render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    await within(dialog).findByText(t.invalid)
    expect(within(dialog).getByLabelText(t.name).getAttribute('aria-invalid')).toBe('false')
    expect(document.activeElement).toBe(within(dialog).getByLabelText(t.power))
  })

  it('shows the general validation message when no field of the form is named', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.post(consumptionObjectsUrl(), () =>
        problemResponse({
          status: 400,
          code: 'Validation.Failed',
          errors: { somethingElse: ['Bad'] },
        }),
      ),
    )
    render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.validationFailed)
  })

  it('shows the network message in the dialog and keeps what was typed', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(http.post(consumptionObjectsUrl(), () => HttpResponse.error()))
    const { router } = render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.network)
    expect(within(dialog).getByLabelText<HTMLInputElement>(t.name).value).toBe('Garažas')
    expect(router.state.location.pathname).toBe('/consumption')
  })

  it('shows the generic server message in the dialog', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.post(consumptionObjectsUrl(), () =>
        problemResponse({ status: 500, code: 'General.Unexpected' }),
      ),
    )
    render(language)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.unexpected)
  })

  it('clears the failure message while the form is sent again', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    const gate = createGate()
    let first = true
    server.use(
      http.post(consumptionObjectsUrl(), async () => {
        if (first) {
          first = false
          return problemResponse({ status: 500, code: 'General.Unexpected' })
        }
        await gate.wait
        const created = { id: createdId, name: 'Garažas', permittedPowerKw: null }
        api.items = [...api.items, created]
        return HttpResponse.json(created, { status: 201 })
      }),
    )
    render(language)
    const dialog = await openCreateDialog(user, language)
    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))
    await within(dialog).findByRole('alert')

    await user.click(within(dialog).getByRole('button', { name: t.create }))

    await waitFor(() => {
      expect(within(dialog).queryByRole('alert')).toBeNull()
    })
    gate.open()
    expect(await h1('Garažas')).toBeTruthy()
  })

  it.each([
    ['an empty name', '', 'required'],
    ['a name of spaces', '   ', 'required'],
    ['a name of 61 characters', 'a'.repeat(61), 'tooLong'],
  ] as const)('rejects %s in the form without a request', async (_case, name, message) => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    const dialog = await openCreateDialog(user, language)
    const input = within(dialog).getByLabelText(t.name)
    await user.click(input)
    await user.paste(name)

    await user.click(within(dialog).getByRole('button', { name: t.create }))

    expect(await within(dialog).findByText(t[message])).toBeTruthy()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input)
    expect(api.requests).toEqual([])
  })

  it.each([
    ['a power that is no number', 'abc', 'number'],
    ['a negative power', '-5', 'number'],
    ['a power of zero', '0', 'positive'],
    ['a power with four decimals', '1,2345', 'maxDecimals'],
    ['a power with ten whole digits', '1234567890', 'number'],
  ] as const)('rejects %s in the form without a request', async (_case, power, message) => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    const dialog = await openCreateDialog(user, language)
    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    const input = within(dialog).getByLabelText(t.power)
    await user.type(input, power)

    await user.click(within(dialog).getByRole('button', { name: t.create }))

    expect(await within(dialog).findByText(t[message])).toBeTruthy()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input)
    expect(api.requests).toEqual([])
  })

  it('closes with Cancel and returns the focus to the Add button', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)
    const dialog = await openCreateDialog(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.cancel }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.add }))
  })

  it('closes with Escape and returns the focus to the Add button', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)
    await openCreateDialog(user, language)

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.add }))
  })

  it('starts empty again when the dialog is opened a second time', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)
    const first = await openCreateDialog(user, language)
    await user.type(within(first).getByLabelText(t.name), 'Garažas')
    await user.click(within(first).getByRole('button', { name: t.cancel }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    const second = await openCreateDialog(user, language)

    expect(within(second).getByLabelText<HTMLInputElement>(t.name).value).toBe('')
  })

  it('creates the first object from the empty state', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi([])
    const { router } = render(language)
    await screen.findByText(t.empty)
    const dialog = await openCreateDialog(user, language)

    await user.type(within(dialog).getByLabelText(t.name), 'Pirmas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    expect(await h1('Pirmas')).toBeTruthy()
    expect(router.state.location.pathname).toBe(`/consumption/${createdId}`)
    expect(api.requests).toEqual([
      { method: 'POST', body: { name: 'Pirmas', permittedPowerKw: null } },
    ])
  })

  it('keeps the form busy while saving: Cancel is disabled and Escape is ignored', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    const gate = createGate()
    server.use(
      http.post(consumptionObjectsUrl(), async () => {
        await gate.wait
        const created = { id: createdId, name: 'Garažas', permittedPowerKw: null }
        api.items = [...api.items, created]
        return HttpResponse.json(created, { status: 201 })
      }),
    )
    render(language)
    const dialog = await openCreateDialog(user, language)
    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')

    await user.click(within(dialog).getByRole('button', { name: t.create }))

    await waitFor(() => {
      expect(
        within(dialog).getByRole<HTMLButtonElement>('button', { name: t.cancel }).disabled,
      ).toBe(true)
    })
    expect(dialog.getAttribute('aria-busy')).toBe('true')
    // userEvent can't reach the dialog while the busy submit button is disabled, so fire the key.
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    expect(screen.getByRole('dialog', { name: t.createTitle })).toBe(dialog)
    gate.open()
    expect(await h1('Garažas')).toBeTruthy()
  })
})

describe('Consumption list dialog at each width', () => {
  // MUI's full-screen class is the only mark of the layout in jsdom.
  it('is full screen at 360 px', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render('en', 360)

    const dialog = await openCreateDialog(user, 'en')

    expect(dialog.classList.contains('MuiDialog-paperFullScreen')).toBe(true)
  })

  it('is a floating dialog at 900 px', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render('en', 900)

    const dialog = await openCreateDialog(user, 'en')

    expect(dialog.classList.contains('MuiDialog-paperFullScreen')).toBe(false)
  })
})

describe.each(languages)('Consumption list accessibility in %s', (language) => {
  const t = consumptionText[language]

  it('has no violations in the loading state', async () => {
    const list = installGatedConsumptionList([])
    render(language)
    await waitFor(() => {
      expect(list.requested).toBe(true)
    })
    await h1(t.title)

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
    list.open()
    await screen.findByText(t.empty)
  })

  it('has no violations in the empty state', async () => {
    installConsumptionApi([])
    render(language)
    await screen.findByText(t.empty)

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })

  it('has no violations in the error state', async () => {
    server.use(http.get(consumptionObjectsUrl(), () => HttpResponse.error()))
    render(language)
    await screen.findByText(t.network)

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })

  it.each([360, 900])('has no violations with the create dialog open at %i px', async (width) => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language, width)
    const dialog = await openCreateDialog(user, language)
    await user.click(within(dialog).getByRole('button', { name: t.create }))
    await within(dialog).findByText(t.required)

    expect((await axe(dialog)).violations).toEqual([])
  })

  it('has no violations in the create dialog with the name taken', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.post(consumptionObjectsUrl(), () =>
        problemResponse({ status: 409, code: 'Consumption.NameTaken' }),
      ),
    )
    render(language)
    const dialog = await openCreateDialog(user, language)
    await user.type(within(dialog).getByLabelText(t.name), 'Namas 2')
    await user.click(within(dialog).getByRole('button', { name: t.create }))
    await within(dialog).findByText(t.nameTaken)

    expect((await axe(dialog)).violations).toEqual([])
  })

  it('has no violations in the create dialog with a server error alert', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.post(consumptionObjectsUrl(), () =>
        problemResponse({ status: 500, code: 'General.Unexpected' }),
      ),
    )
    render(language)
    const dialog = await openCreateDialog(user, language)
    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))
    await within(dialog).findByRole('alert')

    expect((await axe(dialog)).violations).toEqual([])
  })
})

describe('Consumption list, late answers', () => {
  const waitForAnswer = async (gate: { open: () => void }, isAnswered: () => boolean) => {
    gate.open()
    await waitFor(() => {
      expect(isAnswered()).toBe(true)
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
  }

  it.each(leaveCases)(
    'opens no object page when a create answers after %s',
    async (_name, leave, path, status) => {
      const user = userEvent.setup()
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const gate = createGate()
      let answered = false
      server.use(
        http.post(consumptionObjectsUrl(), async () => {
          await gate.wait
          answered = true
          return HttpResponse.json(
            { id: createdId, name: 'Garažas', permittedPowerKw: null },
            { status: 201 },
          )
        }),
      )
      const rendered = render('en')
      const dialog = await openCreateDialog(user, 'en')
      await user.type(within(dialog).getByLabelText('Name'), 'Garažas')
      await user.click(within(dialog).getByRole('button', { name: 'Add' }))

      await act(async () => {
        await leave(rendered)
      })
      await waitForAnswer(gate, () => answered)

      expect(rendered.router.state.location.pathname).toBe(path)
      expect(selectSessionStatus(rendered.store.getState())).toBe(status)
      expect(unhandled).not.toHaveBeenCalled()
      expect(consoleError).not.toHaveBeenCalled()
    },
  )

  it('shows nothing and fetches nothing when the list answers after sign-out', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const gate = createGate()
    let requested = false
    let answered = false
    server.use(
      http.get(consumptionObjectsUrl(), async () => {
        requested = true
        await gate.wait
        answered = true
        return HttpResponse.json([{ id: namasId, name: 'Namas', permittedPowerKw: null }])
      }),
    )
    const { router, store } = render('en')
    await h1('Consumption')
    await waitFor(() => {
      expect(requested).toBe(true)
    })

    act(() => {
      store.dispatch(sessionEnded())
    })
    expect(await h1('Sign in')).toBeTruthy()
    await waitForAnswer(gate, () => answered)

    expect(router.state.location.pathname).toBe('/sign-in')
    expect(screen.queryByText('Namas')).toBeNull()
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('ignores a failed create that answers after the user left the page', async () => {
    const user = userEvent.setup()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const unhandled = watchUnhandledRejections()
    installConsumptionApi()
    const gate = createGate()
    let answered = false
    server.use(
      http.post(consumptionObjectsUrl(), async () => {
        await gate.wait
        answered = true
        return problemResponse({ status: 409, code: 'Consumption.NameTaken' })
      }),
    )
    const { router } = render('en')
    const dialog = await openCreateDialog(user, 'en')
    await user.type(within(dialog).getByLabelText('Name'), 'Namas 2')
    await user.click(within(dialog).getByRole('button', { name: 'Add' }))

    await act(async () => {
      await router.navigate('/about')
    })
    await waitForAnswer(gate, () => answered)

    expect(router.state.location.pathname).toBe('/about')
    expect(screen.queryByText('This name is already in use')).toBeNull()
    expect(unhandled).not.toHaveBeenCalled()
    expect(consoleError).not.toHaveBeenCalled()
  })
})
