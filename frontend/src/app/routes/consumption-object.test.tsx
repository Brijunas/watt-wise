import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { selectSessionStatus, sessionEnded } from '@wattwise/core'
import { createGate, problemResponse } from '@wattwise/core/testing'
import {
  consumptionText,
  installConsumptionApi,
  installGatedConsumptionList,
  leaveCases,
} from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import {
  consumptionObjectsUrl,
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
type User = ReturnType<typeof userEvent.setup>

// "Namas 2" has 7.5 kW, "Ysta" has none and "Jonas" has 1234.568. The number formats are what ICU
// gives Node's `Intl` for "en" and "lt": they depend on it.
const power = {
  en: { line: 'Permitted power: 7.5 kW', field: '7.5' },
  lt: { line: 'Leistinoji galia: 7,5 kW', field: '7,5' },
}
const jonasField = { en: '1234.568', lt: '1234,568' }

const h1 = (name: string) => screen.findByRole('heading', { level: 1, name })

const render = (language: Language, id = namas2Id, width = 360) =>
  renderRoutesAt(routes, `/consumption/${id}`, { session: 'signedIn', language, width })

const openEdit = async (user: User, language: Language, name = 'Namas 2') => {
  const t = consumptionText[language]
  await user.click(await screen.findByRole('button', { name: t.edit }))
  return screen.findByRole('dialog', { name: t.editTitle(name) })
}

const openDelete = async (user: User, language: Language, name = 'Namas 2') => {
  const t = consumptionText[language]
  await user.click(await screen.findByRole('button', { name: t.delete }))
  return screen.findByRole('dialog', { name: t.deleteTitle(name) })
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

describe.each(languages)('Object page in %s', (language) => {
  const t = consumptionText[language]

  it('shows the name, permitted power, actions and the readings region', async () => {
    installConsumptionApi()
    render(language)

    expect(await h1('Namas 2')).toBeTruthy()
    expect(screen.getByText(power[language].line)).toBeTruthy()
    expect(screen.getByRole('link', { name: t.importReadings }).getAttribute('href')).toBe(
      `/consumption/${namas2Id}/import`,
    )
    expect(screen.getByRole('button', { name: t.edit })).toBeTruthy()
    expect(screen.getByRole('button', { name: t.delete })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: t.readings })).toBeTruthy()
    expect(await screen.findByText(t.readingsEmpty)).toBeTruthy()
  })

  it('shows "not set" for an object without a permitted power', async () => {
    installConsumptionApi()
    render(language, ystaId)

    expect(await h1('Ysta')).toBeTruthy()
    expect(screen.getByText(t.notSet)).toBeTruthy()
  })

  it('makes Import the one contained button, with Edit and Delete outlined', async () => {
    installConsumptionApi()
    render(language)
    await h1('Namas 2')

    // MUI's variant classes are the only mark of the button style in jsdom.
    const main = screen.getByRole('main')
    expect(
      Array.from(main.querySelectorAll('.MuiButton-contained')).map((item) => item.textContent),
    ).toEqual([t.importReadings])
    expect(
      screen.getByRole('button', { name: t.edit }).classList.contains('MuiButton-outlined'),
    ).toBe(true)
    expect(
      screen.getByRole('button', { name: t.delete }).classList.contains('MuiButton-outlined'),
    ).toBe(true)
  })

  it('opens the import page from the Import link', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const { router } = render(language)

    await user.click(await screen.findByRole('link', { name: t.importReadings }))

    expect(await h1(t.importTitle)).toBeTruthy()
    expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}/import`)
  })

  it('shows a loader, and not the not found page, while the list loads', async () => {
    const list = installGatedConsumptionList([
      { id: namas2Id, name: 'Namas 2', permittedPowerKw: 7.5 },
    ])
    render(language)
    await waitFor(() => {
      expect(list.requested).toBe(true)
    })

    expect(screen.getByRole('progressbar', { name: t.loading })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 1, name: t.notFoundTitle })).toBeNull()
    list.open()
    expect(await h1('Namas 2')).toBeTruthy()
  })

  it('shows not found with its text and the focus on its heading for an unknown id', async () => {
    installConsumptionApi()
    render(language, '99999999-aaaa-4aaa-8aaa-000000000000')

    const heading = await h1(t.notFoundTitle)
    await waitFor(() => {
      expect(document.activeElement).toBe(heading)
    })
    expect(screen.getByText(t.notFoundMessage)).toBeTruthy()
    expect(screen.getByRole('link', { name: t.notFoundBack }).getAttribute('href')).toBe(
      '/consumption',
    )
  })

  it('goes back to the list from the not found page', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const { router } = render(language, 'nope')

    await user.click(await screen.findByRole('link', { name: t.notFoundBack }))

    expect(await h1(t.title)).toBeTruthy()
    expect(router.state.location.pathname).toBe('/consumption')
  })

  it('shows the error with a retry that loads the object', async () => {
    const user = userEvent.setup()
    let fail = true
    server.use(
      http.get(consumptionObjectsUrl(), () =>
        fail
          ? problemResponse({ status: 500, code: 'General.Unexpected' })
          : HttpResponse.json([{ id: namas2Id, name: 'Namas 2', permittedPowerKw: 7.5 }]),
      ),
    )
    render(language)

    expect(await screen.findByText(t.unexpected)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(t.title)
    expect(screen.queryByText(t.notFoundTitle)).toBeNull()

    fail = false
    await user.click(screen.getByRole('button', { name: t.retry }))

    expect(await h1('Namas 2')).toBeTruthy()
  })

  it('shows the network message with a retry when the list cannot be reached', async () => {
    server.use(http.get(consumptionObjectsUrl(), () => HttpResponse.error()))
    render(language)

    expect(await screen.findByText(t.network)).toBeTruthy()
    expect(screen.getByRole('button', { name: t.retry })).toBeTruthy()
  })

  it('marks Consumption current in the navigation on the object page', async () => {
    installConsumptionApi()
    render(language, namas2Id, 900)
    await h1('Namas 2')

    const nav = screen.getByRole('navigation', { name: t.mainNavigation })
    expect(within(nav).getByRole('link', { name: t.title }).getAttribute('aria-current')).toBe(
      'page',
    )
  })

  it('sends a signed-out visitor to the sign-in page', async () => {
    const { router } = renderRoutesAt(routes, `/consumption/${namas2Id}`, {
      session: 'signedOut',
      language,
    })

    expect(await h1(t.signInTitle)).toBeTruthy()
    expect(router.state.location.pathname).toBe('/sign-in')
  })
})

describe.each(languages)('Editing an object in %s', (language) => {
  const t = consumptionText[language]

  it('opens with the current name and power', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)

    const dialog = await openEdit(user, language)

    expect(within(dialog).getByLabelText<HTMLInputElement>(t.name).value).toBe('Namas 2')
    expect(within(dialog).getByLabelText<HTMLInputElement>(t.power).value).toBe(
      power[language].field,
    )
    expect(document.activeElement).toBe(within(dialog).getByLabelText(t.name))
    expect(within(dialog).getByRole('button', { name: t.save })).toBeTruthy()
  })

  it('opens with an empty power for an object without one', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language, ystaId)

    const dialog = await openEdit(user, language, 'Ysta')

    expect(within(dialog).getByLabelText<HTMLInputElement>(t.power).value).toBe('')
  })

  it('fills a power of 1000 or more without a thousands separator and saves it as is', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language, jonasId)
    const dialog = await openEdit(user, language, 'Jonas')

    expect(within(dialog).getByLabelText<HTMLInputElement>(t.power).value).toBe(
      jonasField[language],
    )
    await user.click(within(dialog).getByRole('button', { name: t.save }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(api.requests).toEqual([
      { method: 'PUT', id: jonasId, body: { name: 'Jonas', permittedPowerKw: 1234.568 } },
    ])
  })

  it('renames the object, keeping its power, and returns the focus to Edit', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    const dialog = await openEdit(user, language)

    const name = within(dialog).getByLabelText(t.name)
    await user.clear(name)
    await user.type(name, 'Namas 3')
    await user.click(within(dialog).getByRole('button', { name: t.save }))

    expect(await h1('Namas 3')).toBeTruthy()
    expect(api.requests).toEqual([
      { method: 'PUT', id: namas2Id, body: { name: 'Namas 3', permittedPowerKw: 7.5 } },
    ])
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.edit }))
    expect(screen.getByText(power[language].line)).toBeTruthy()
  })

  it('sets the power with a comma decimal as a number', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language, ystaId)
    const dialog = await openEdit(user, language, 'Ysta')

    await user.type(within(dialog).getByLabelText(t.power), '12,5')
    await user.click(within(dialog).getByRole('button', { name: t.save }))

    await screen.findByText(t.powerLine(language === 'en' ? '12.5' : '12,5'))
    expect(api.requests).toEqual([
      { method: 'PUT', id: ystaId, body: { name: 'Ysta', permittedPowerKw: 12.5 } },
    ])
  })

  it('clears the power by sending null', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    const dialog = await openEdit(user, language)

    await user.clear(within(dialog).getByLabelText(t.power))
    await user.click(within(dialog).getByRole('button', { name: t.save }))

    expect(await screen.findByText(t.notSet)).toBeTruthy()
    expect(api.requests).toEqual([
      { method: 'PUT', id: namas2Id, body: { name: 'Namas 2', permittedPowerKw: null } },
    ])
  })

  it('starts from the current values every time it opens', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)
    const first = await openEdit(user, language)
    await user.type(within(first).getByLabelText(t.name), ' extra')
    await user.click(within(first).getByRole('button', { name: t.cancel }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    const second = await openEdit(user, language)

    expect(within(second).getByLabelText<HTMLInputElement>(t.name).value).toBe('Namas 2')
  })

  it('returns the focus to Edit after Cancel', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)
    const dialog = await openEdit(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.cancel }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.edit }))
  })

  it('returns the focus to Edit after Escape', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)
    await openEdit(user, language)

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.edit }))
  })

  it('puts the name taken message on the name field, focused, without an alert', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.put(consumptionObjectsUrl(':id'), () =>
        problemResponse({ status: 409, code: 'Consumption.NameTaken' }),
      ),
    )
    render(language)
    const dialog = await openEdit(user, language)

    const name = within(dialog).getByLabelText(t.name)
    await user.clear(name)
    await user.type(name, 'Jonas')
    await user.click(within(dialog).getByRole('button', { name: t.save }))

    expect(await within(dialog).findByText(t.nameTaken)).toBeTruthy()
    expect(name.getAttribute('aria-invalid')).toBe('true')
    const describedBy = name.getAttribute('aria-describedby')
    expect(describedBy === null ? null : document.getElementById(describedBy)?.textContent).toBe(
      t.nameTaken,
    )
    expect(document.activeElement).toBe(name)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('marks the fields a validation answer names, focusing the first', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.put(consumptionObjectsUrl(':id'), () =>
        problemResponse({
          status: 400,
          code: 'Validation.Failed',
          errors: { name: ['x'], permittedPowerKw: ['y'] },
        }),
      ),
    )
    render(language)
    const dialog = await openEdit(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.save }))

    await waitFor(() => {
      expect(within(dialog).getAllByText(t.invalid)).toHaveLength(2)
    })
    expect(document.activeElement).toBe(within(dialog).getByLabelText(t.name))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the general validation message when the answer names no field of the form', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.put(consumptionObjectsUrl(':id'), () =>
        problemResponse({
          status: 400,
          code: 'Validation.Failed',
          errors: { somethingElse: ['x'] },
        }),
      ),
    )
    render(language)
    const dialog = await openEdit(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.save }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.validationFailed)
    expect(within(dialog).getByLabelText(t.name).getAttribute('aria-invalid')).toBe('false')
  })

  it('shows the network message in the dialog', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(http.put(consumptionObjectsUrl(':id'), () => HttpResponse.error()))
    render(language)
    const dialog = await openEdit(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.save }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.network)
  })

  it('shows the no longer exists message in the dialog when the list still has the object', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.put(consumptionObjectsUrl(':id'), () =>
        problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' }),
      ),
    )
    render(language)
    const dialog = await openEdit(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.save }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.gone)
    expect(screen.getByRole('dialog', { name: t.editTitle('Namas 2') })).toBe(dialog)
  })

  it('shows the not found page, focused and without a dialog, when the refetched list lacks it', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    server.use(
      http.put(consumptionObjectsUrl(':id'), () => {
        api.items = api.items.filter((item) => item.id !== namas2Id)
        return problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' })
      }),
    )
    render(language)
    const dialog = await openEdit(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.save }))

    const heading = await h1(t.notFoundTitle)
    await waitFor(() => {
      expect(document.activeElement).toBe(heading)
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['an empty name', '', 'required'],
    ['a name of 61 characters', 'a'.repeat(61), 'tooLong'],
  ] as const)('rejects %s without a request', async (_case, name, message) => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    const dialog = await openEdit(user, language)

    const input = within(dialog).getByLabelText(t.name)
    await user.clear(input)
    await user.click(input)
    await user.paste(name)
    await user.click(within(dialog).getByRole('button', { name: t.save }))

    expect(await within(dialog).findByText(t[message])).toBeTruthy()
    expect(api.requests).toEqual([])
  })

  it('keeps the form busy while saving: Cancel is disabled and Escape is ignored', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    const gate = createGate()
    server.use(
      http.put(consumptionObjectsUrl(':id'), async () => {
        await gate.wait
        api.items = api.items.map((item) =>
          item.id === namas2Id ? { ...item, name: 'Namas 3' } : item,
        )
        return HttpResponse.json({ id: namas2Id, name: 'Namas 3', permittedPowerKw: 7.5 })
      }),
    )
    render(language)
    const dialog = await openEdit(user, language)
    const name = within(dialog).getByLabelText(t.name)
    await user.clear(name)
    await user.type(name, 'Namas 3')

    await user.click(within(dialog).getByRole('button', { name: t.save }))

    await waitFor(() => {
      expect(
        within(dialog).getByRole<HTMLButtonElement>('button', { name: t.cancel }).disabled,
      ).toBe(true)
    })
    expect(dialog.getAttribute('aria-busy')).toBe('true')
    // userEvent can't reach the dialog while the busy submit button is disabled, so fire the key.
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await settle()
    expect(screen.getByRole('dialog')).toBe(dialog)
    gate.open()
    expect(await h1('Namas 3')).toBeTruthy()
  })
})

describe('Edit dialog at each width', () => {
  // MUI's full-screen class is the only mark of the layout in jsdom.
  it('is full screen at 360 px', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render('en', namas2Id, 360)

    const dialog = await openEdit(user, 'en')

    expect(dialog.classList.contains('MuiDialog-paperFullScreen')).toBe(true)
  })

  it('is a floating dialog at 900 px', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render('en', namas2Id, 900)

    const dialog = await openEdit(user, 'en')

    expect(dialog.classList.contains('MuiDialog-paperFullScreen')).toBe(false)
  })
})

describe.each(languages)('Deleting an object in %s', (language) => {
  const t = consumptionText[language]

  it('asks first, with the name in the title and the focus on Cancel', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)

    const dialog = await openDelete(user, language)

    expect(within(dialog).getByText(t.deleteBody)).toBeTruthy()
    await waitFor(() => {
      expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: t.cancel }))
    })
    expect(api.requests).toEqual([])
  })

  it('names the dialog by its title and describes it by its text', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)

    const dialog = await openDelete(user, language)

    const describedBy = dialog.getAttribute('aria-describedby')
    expect(describedBy === null ? null : document.getElementById(describedBy)?.textContent).toBe(
      t.deleteBody,
    )
  })

  it('makes Delete an outlined button and Cancel a text button', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)

    const dialog = await openDelete(user, language)

    // MUI's variant classes are the only mark of the button style in jsdom.
    expect(
      within(dialog)
        .getByRole('button', { name: t.delete })
        .classList.contains('MuiButton-outlined'),
    ).toBe(true)
    expect(
      within(dialog).getByRole('button', { name: t.cancel }).classList.contains('MuiButton-text'),
    ).toBe(true)
  })

  it.each([360, 900])('is not full screen at %i px', async (width) => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language, namas2Id, width)

    const dialog = await openDelete(user, language)

    expect(dialog.classList.contains('MuiDialog-paperFullScreen')).toBe(false)
  })

  it('returns the focus to Delete after Escape, deleting nothing', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    await openDelete(user, language)

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.delete }))
    expect(api.requests).toEqual([])
  })

  it('returns the focus to Delete after Cancel, deleting nothing', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    render(language)
    const dialog = await openDelete(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.cancel }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.delete }))
    expect(api.requests).toEqual([])
  })

  it('deletes, opens the list with a status notice and focuses the list heading', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    const { router } = render(language)
    const dialog = await openDelete(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    const heading = await h1(t.title)
    expect(api.requests).toEqual([{ method: 'DELETE', id: namas2Id }])
    expect(router.state.location.pathname).toBe('/consumption')
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(t.deleted('Namas 2'))
    })
    expect(document.activeElement).toBe(heading)
    await waitFor(() => {
      expect(screen.queryByText('Namas 2', { selector: 'h2' })).toBeNull()
    })
  })

  it('shows the notice only once: going back to the list later shows none', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const { router } = render(language)
    const dialog = await openDelete(user, language)
    await user.click(within(dialog).getByRole('button', { name: t.delete }))
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(t.deleted('Namas 2'))
    })
    await waitFor(() => {
      expect(router.state.location.state).toBeNull()
    })

    await act(async () => {
      await router.navigate('/about')
    })
    await act(async () => {
      await router.navigate(-1)
    })

    const heading = await h1(t.title)
    await settle()
    expect(screen.getByRole('status').textContent).toBe('')
    expect(document.activeElement).not.toBe(heading)
  })

  it('shows the network message in the dialog and keeps the object', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(http.delete(consumptionObjectsUrl(':id'), () => HttpResponse.error()))
    const { router } = render(language)
    const dialog = await openDelete(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.network)
    expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
  })

  it('shows the generic message for a server error', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.delete(consumptionObjectsUrl(':id'), () =>
        problemResponse({ status: 500, code: 'General.Unexpected' }),
      ),
    )
    render(language)
    const dialog = await openDelete(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.unexpected)
  })

  it('clears the failure message while the delete is sent again', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const gate = createGate()
    let first = true
    server.use(
      http.delete(consumptionObjectsUrl(':id'), async () => {
        if (first) {
          first = false
          return problemResponse({ status: 500, code: 'General.Unexpected' })
        }
        await gate.wait
        return new HttpResponse(null, { status: 204 })
      }),
    )
    render(language)
    const dialog = await openDelete(user, language)
    await user.click(within(dialog).getByRole('button', { name: t.delete }))
    await within(dialog).findByRole('alert')

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    await waitFor(() => {
      expect(within(dialog).queryByRole('alert')).toBeNull()
    })
    gate.open()
    expect(await h1(t.title)).toBeTruthy()
  })

  it('shows the no longer exists message in the dialog when the list still has the object', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.delete(consumptionObjectsUrl(':id'), () =>
        problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' }),
      ),
    )
    const { router } = render(language)
    const dialog = await openDelete(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    expect((await within(dialog).findByRole('alert')).textContent).toBe(t.gone)
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
  })

  it('shows the not found page, focused and without a dialog, when the refetched list lacks it', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    server.use(
      http.delete(consumptionObjectsUrl(':id'), () => {
        api.items = api.items.filter((item) => item.id !== namas2Id)
        return problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' })
      }),
    )
    const { router } = render(language)
    const dialog = await openDelete(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    const heading = await h1(t.notFoundTitle)
    await waitFor(() => {
      expect(document.activeElement).toBe(heading)
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
  })

  it('keeps the dialog busy while deleting: Cancel is disabled and Escape is ignored', async () => {
    const user = userEvent.setup()
    const gate = createGate()
    installConsumptionApi()
    server.use(
      http.delete(consumptionObjectsUrl(':id'), async () => {
        await gate.wait
        return new HttpResponse(null, { status: 204 })
      }),
    )
    render(language)
    const dialog = await openDelete(user, language)

    await user.click(within(dialog).getByRole('button', { name: t.delete }))

    await waitFor(() => {
      expect(
        within(dialog).getByRole<HTMLButtonElement>('button', { name: t.cancel }).disabled,
      ).toBe(true)
    })
    expect(dialog.getAttribute('aria-busy')).toBe('true')
    // userEvent can't reach the dialog while the busy submit button is disabled, so fire the key.
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await settle()
    expect(screen.getByRole('dialog')).toBe(dialog)
    gate.open()
    expect(await h1(t.title)).toBeTruthy()
  })
})

describe.each(languages)('Object page opened by the create dialog in %s', (language) => {
  const t = consumptionText[language]

  it('focuses the heading once, and not again after a step back', async () => {
    installConsumptionApi()
    const { router } = renderRoutesAt(
      routes,
      { pathname: `/consumption/${namas2Id}`, state: { created: true } },
      { session: 'signedIn', language },
    )

    const heading = await h1('Namas 2')
    await waitFor(() => {
      expect(document.activeElement).toBe(heading)
    })
    await waitFor(() => {
      expect(router.state.location.state).toBeNull()
    })

    await act(async () => {
      await router.navigate('/about')
    })
    await act(async () => {
      await router.navigate(-1)
    })

    const again = await h1('Namas 2')
    await settle()
    expect(document.activeElement).not.toBe(again)
  })

  it('keeps the search and the hash when it clears the state', async () => {
    installConsumptionApi()
    const { router } = renderRoutesAt(
      routes,
      {
        pathname: `/consumption/${namas2Id}`,
        search: '?x=1',
        hash: '#h',
        state: { created: true },
      },
      { session: 'signedIn', language },
    )
    await h1('Namas 2')

    await waitFor(() => {
      expect(router.state.location.state).toBeNull()
    })

    expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
    expect(router.state.location.search).toBe('?x=1')
    expect(router.state.location.hash).toBe('#h')
  })

  it('does not move the focus when the page is opened without the create state', async () => {
    installConsumptionApi()
    render(language)

    const heading = await h1('Namas 2')
    await settle()

    expect(document.activeElement).not.toBe(heading)
  })

  it('shows the error and a retry, not not found, when the list refetch after a create fails', async () => {
    const user = userEvent.setup()
    const api = installConsumptionApi()
    renderRoutesAt(routes, '/consumption', { session: 'signedIn', language })
    await screen.findByRole('button', { name: t.add })
    let failList = true
    server.use(
      http.get(consumptionObjectsUrl(), () =>
        failList
          ? problemResponse({ status: 500, code: 'General.Unexpected' })
          : HttpResponse.json(api.items),
      ),
    )

    await user.click(screen.getByRole('button', { name: t.add }))
    const dialog = await screen.findByRole('dialog', { name: t.createTitle })
    await user.type(within(dialog).getByLabelText(t.name), 'Garažas')
    await user.click(within(dialog).getByRole('button', { name: t.create }))

    expect(await screen.findByText(t.unexpected)).toBeTruthy()
    expect(screen.queryByText(t.notFoundTitle)).toBeNull()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    failList = false
    await user.click(screen.getByRole('button', { name: t.retry }))

    expect(await h1('Garažas')).toBeTruthy()
  })
})

describe.each(languages)('Object page accessibility in %s', (language) => {
  const t = consumptionText[language]

  it.each([360, 900])('has no violations at %i px', async (width) => {
    installConsumptionApi()
    render(language, namas2Id, width)
    await h1('Namas 2')

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })

  it('has no violations while the list loads', async () => {
    const list = installGatedConsumptionList([
      { id: namas2Id, name: 'Namas 2', permittedPowerKw: 7.5 },
    ])
    render(language)
    await waitFor(() => {
      expect(list.requested).toBe(true)
    })
    await screen.findByRole('progressbar', { name: t.loading })

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
    list.open()
    await h1('Namas 2')
  })

  it('has no violations on the not found page', async () => {
    installConsumptionApi()
    render(language, 'nope')
    await h1(t.notFoundTitle)

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })

  it('has no violations in the error state', async () => {
    server.use(http.get(consumptionObjectsUrl(), () => HttpResponse.error()))
    render(language)
    await screen.findByText(t.network)

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })

  it.each([360, 900])('has no violations with the edit dialog open at %i px', async (width) => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language, namas2Id, width)
    const dialog = await openEdit(user, language)

    expect((await axe(dialog)).violations).toEqual([])
  })

  it.each([360, 900])('has no violations with the delete dialog open at %i px', async (width) => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language, namas2Id, width)
    const dialog = await openDelete(user, language)

    expect((await axe(dialog)).violations).toEqual([])
  })

  it('has no violations in the delete dialog with an error', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    server.use(
      http.delete(consumptionObjectsUrl(':id'), () =>
        problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' }),
      ),
    )
    render(language)
    const dialog = await openDelete(user, language)
    await user.click(within(dialog).getByRole('button', { name: t.delete }))
    await within(dialog).findByRole('alert')

    expect((await axe(dialog)).violations).toEqual([])
  })

  it('has no violations on the list after a delete', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    render(language)
    const dialog = await openDelete(user, language)
    await user.click(within(dialog).getByRole('button', { name: t.delete }))
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(t.deleted('Namas 2'))
    })

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })
})

describe('Object page, late answers', () => {
  const answerLate = async (gate: { open: () => void }, isAnswered: () => boolean) => {
    gate.open()
    await waitFor(() => {
      expect(isAnswered()).toBe(true)
    })
    await settle()
  }

  it.each(leaveCases)(
    'opens no list when a delete answers after %s',
    async (_name, leave, path, status) => {
      const user = userEvent.setup()
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const gate = createGate()
      let answered = false
      server.use(
        http.delete(consumptionObjectsUrl(':id'), async () => {
          await gate.wait
          answered = true
          return new HttpResponse(null, { status: 204 })
        }),
      )
      const rendered = render('en')
      const dialog = await openDelete(user, 'en')
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

      await act(async () => {
        await leave(rendered)
      })
      await answerLate(gate, () => answered)

      expect(rendered.router.state.location.pathname).toBe(path)
      expect(selectSessionStatus(rendered.store.getState())).toBe(status)
      expect(unhandled).not.toHaveBeenCalled()
      expect(consoleError).not.toHaveBeenCalled()
    },
  )

  it.each(leaveCases)(
    'fetches nothing when a delete says not found after %s',
    async (_name, leave, path) => {
      const user = userEvent.setup()
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const unhandled = watchUnhandledRejections()
      const api = installConsumptionApi()
      const gate = createGate()
      let answered = false
      server.use(
        http.delete(consumptionObjectsUrl(':id'), async () => {
          await gate.wait
          answered = true
          return problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' })
        }),
      )
      const rendered = render('en')
      const dialog = await openDelete(user, 'en')
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
      await act(async () => {
        await leave(rendered)
      })
      await settle()
      const listRequestsBefore = api.listRequests

      await answerLate(gate, () => answered)

      expect(api.listRequests).toBe(listRequestsBefore)
      expect(rendered.router.state.location.pathname).toBe(path)
      expect(unhandled).not.toHaveBeenCalled()
      expect(consoleError).not.toHaveBeenCalled()
    },
  )

  it.each(leaveCases)(
    'fetches nothing when an edit says not found after %s',
    async (_name, leave, path) => {
      const user = userEvent.setup()
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const unhandled = watchUnhandledRejections()
      const api = installConsumptionApi()
      const gate = createGate()
      let answered = false
      server.use(
        http.put(consumptionObjectsUrl(':id'), async () => {
          await gate.wait
          answered = true
          return problemResponse({ status: 404, code: 'Consumption.ObjectNotFound' })
        }),
      )
      const rendered = render('en')
      const dialog = await openEdit(user, 'en')
      await user.click(within(dialog).getByRole('button', { name: 'Save' }))
      await act(async () => {
        await leave(rendered)
      })
      await settle()
      const listRequestsBefore = api.listRequests

      await answerLate(gate, () => answered)

      expect(api.listRequests).toBe(listRequestsBefore)
      expect(rendered.router.state.location.pathname).toBe(path)
      expect(unhandled).not.toHaveBeenCalled()
      expect(consoleError).not.toHaveBeenCalled()
    },
  )

  it.each(leaveCases)('shows nothing when an edit fails after %s', async (_name, leave, path) => {
    const user = userEvent.setup()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const unhandled = watchUnhandledRejections()
    installConsumptionApi()
    const gate = createGate()
    let answered = false
    server.use(
      http.put(consumptionObjectsUrl(':id'), async () => {
        await gate.wait
        answered = true
        return problemResponse({ status: 409, code: 'Consumption.NameTaken' })
      }),
    )
    const rendered = render('en')
    const dialog = await openEdit(user, 'en')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await act(async () => {
      await leave(rendered)
    })

    await answerLate(gate, () => answered)

    expect(screen.queryByText('This name is already in use')).toBeNull()
    expect(rendered.router.state.location.pathname).toBe(path)
    expect(unhandled).not.toHaveBeenCalled()
    expect(consoleError).not.toHaveBeenCalled()
  })

  it.each(leaveCases)(
    'changes nothing when an edit succeeds after %s',
    async (_name, leave, path, status) => {
      const user = userEvent.setup()
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const unhandled = watchUnhandledRejections()
      installConsumptionApi()
      const gate = createGate()
      let answered = false
      server.use(
        http.put(consumptionObjectsUrl(':id'), async () => {
          await gate.wait
          answered = true
          return HttpResponse.json({ id: namas2Id, name: 'Namas 2', permittedPowerKw: 7.5 })
        }),
      )
      const rendered = render('en')
      const dialog = await openEdit(user, 'en')
      await user.click(within(dialog).getByRole('button', { name: 'Save' }))
      await act(async () => {
        await leave(rendered)
      })

      await answerLate(gate, () => answered)

      expect(screen.queryByRole('dialog')).toBeNull()
      expect(rendered.router.state.location.pathname).toBe(path)
      expect(selectSessionStatus(rendered.store.getState())).toBe(status)
      expect(unhandled).not.toHaveBeenCalled()
      expect(consoleError).not.toHaveBeenCalled()
    },
  )

  it('shows nothing and throws nothing when the list answers after sign-out', async () => {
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
    const { router, store } = render('en', namasId)
    await waitFor(() => {
      expect(requested).toBe(true)
    })

    act(() => {
      store.dispatch(sessionEnded())
    })
    expect(await h1('Sign in')).toBeTruthy()
    await answerLate(gate, () => answered)

    expect(router.state.location.pathname).toBe('/sign-in')
    expect(screen.queryByText('Namas')).toBeNull()
    expect(consoleError).not.toHaveBeenCalled()
  })
})
