import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { consumptionText, installConsumptionApi } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { namas2Id } from '@/testing/mocks/handlers/consumption-objects'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

const languages = ['en', 'lt'] as const

const h1 = (name: string) => screen.findByRole('heading', { level: 1, name })

const render = (language: Language, id = namas2Id, width = 360) =>
  renderRoutesAt(routes, `/consumption/${id}/import`, { session: 'signedIn', language, width })

describe.each(languages)('Import page in %s', (language) => {
  const t = consumptionText[language]

  it('shows the title, the name of the object and that the import is coming', async () => {
    installConsumptionApi()
    render(language)

    expect(await h1(t.importTitle)).toBeTruthy()
    expect(screen.getByText('Namas 2')).toBeTruthy()
    expect(screen.getByText(t.importSoon)).toBeTruthy()
  })

  it('links back to the object page, which opens on a click', async () => {
    const user = userEvent.setup()
    installConsumptionApi()
    const { router } = render(language)

    const back = await screen.findByRole('link', { name: t.importBack('Namas 2') })
    expect(back.getAttribute('href')).toBe(`/consumption/${namas2Id}`)
    await user.click(back)

    expect(await h1('Namas 2')).toBeTruthy()
    expect(router.state.location.pathname).toBe(`/consumption/${namas2Id}`)
  })

  it('shows not found for an unknown id', async () => {
    installConsumptionApi()
    render(language, 'nope')

    expect(await h1(t.notFoundTitle)).toBeTruthy()
    expect(screen.getByText(t.notFoundMessage)).toBeTruthy()
    expect(screen.getByRole('link', { name: t.notFoundBack }).getAttribute('href')).toBe(
      '/consumption',
    )
    expect(screen.queryByText(t.importSoon)).toBeNull()
  })

  it('sends a signed-out visitor to the sign-in page', async () => {
    const { router } = renderRoutesAt(routes, `/consumption/${namas2Id}/import`, {
      session: 'signedOut',
      language,
    })

    expect(await h1(t.signInTitle)).toBeTruthy()
    expect(router.state.location.pathname).toBe('/sign-in')
  })

  it.each([360, 900])('has no accessibility violations at %i px', async (width) => {
    installConsumptionApi()
    render(language, namas2Id, width)
    await h1(t.importTitle)

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })

  it('has no accessibility violations on the not found page', async () => {
    installConsumptionApi()
    render(language, 'nope')
    await h1(t.notFoundTitle)

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })
})
