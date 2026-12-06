import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { installConsumptionApi } from '@/testing/consumption'
import { firstStatus, importText } from '@/testing/consumption-import'
import { namas2Id } from '@/testing/mocks/handlers/consumption-objects'
import { renderRoutesAt } from '@/testing/test-utils'
import { routes } from '../router'

const languages = ['en', 'lt'] as const
type Language = (typeof languages)[number]

// The page has two polite regions: the import's notice, above the card, and the readings region's
// own, below it. The import's is the first in the document.
const importedStatus = firstStatus

const h1 = () => screen.findByRole('heading', { level: 1, name: 'Namas 2' })

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })

const render = (language: Language, state?: unknown, width = 360) =>
  renderRoutesAt(
    routes,
    state === undefined
      ? `/consumption/${namas2Id}`
      : { pathname: `/consumption/${namas2Id}`, state },
    { session: 'signedIn', language, width },
  )

// The notice texts of an import that wrote nothing, written out by hand.
const none = {
  en: {
    text: 'No new readings: everything in the file is already stored.',
    changed: ' Permitted power changed from 7.5 kW to 11 kW.',
    set: ' Permitted power was set to 11 kW.',
  },
  lt: {
    text: 'Naujų rodmenų nėra: visi failo rodmenys jau išsaugoti.',
    changed: ' Leistinoji galia pakeista iš 7,5 kW į 11 kW.',
    set: ' Leistinoji galia nustatyta: 11 kW.',
  },
} as const

describe.each(languages)('Object page after an import in %s', (language) => {
  const t = importText[language]

  it.each([1, 2, 10, 11, 21])(
    'says %i readings were imported and focuses the heading',
    async (count) => {
      installConsumptionApi()
      const { router } = render(language, { imported: count, importedPowerChange: null })

      const heading = await h1()

      await waitFor(() => {
        expect(importedStatus().textContent).toBe(t.importedNotice(count))
      })
      await waitFor(() => {
        expect(document.activeElement).toBe(heading)
      })
      await waitFor(() => {
        expect(router.state.location.state).toBeNull()
      })
    },
  )

  it('shows the notice once: a step back later shows none and moves no focus', async () => {
    installConsumptionApi()
    const { router } = render(language, { imported: 2, importedPowerChange: null })
    await h1()
    await waitFor(() => {
      expect(router.state.location.state).toBeNull()
    })

    await act(async () => {
      await router.navigate('/about')
    })
    await act(async () => {
      await router.navigate(-1)
    })

    const heading = await h1()
    await settle()
    expect(importedStatus().textContent).toBe('')
    expect(document.activeElement).not.toBe(heading)
  })

  it('shows no notice and moves no focus on a direct visit', async () => {
    installConsumptionApi()
    render(language)

    const heading = await h1()
    await settle()

    expect(importedStatus().textContent).toBe('')
    expect(document.activeElement).not.toBe(heading)
  })

  it('focuses the heading, without a notice, when the import screen was left without saving', async () => {
    installConsumptionApi()
    const { router } = render(language, { fromImport: true })

    const heading = await h1()

    await waitFor(() => {
      expect(document.activeElement).toBe(heading)
    })
    expect(importedStatus().textContent).toBe('')
    await waitFor(() => {
      expect(router.state.location.state).toBeNull()
    })
  })

  it.each([
    ['a negative count', { imported: -1 }],
    ['a fraction', { imported: 1.5 }],
    ['a text', { imported: '3' }],
    ['no count', { importedPowerChange: { fromKw: 7.5, toKw: 11 } }],
    ['a false flag', { fromImport: false }],
  ])('shows no notice and moves no focus for %s in the state', async (_name, state) => {
    installConsumptionApi()
    render(language, state)

    const heading = await h1()
    await settle()

    expect(importedStatus().textContent).toBe('')
    expect(document.activeElement).not.toBe(heading)
  })

  describe('an import that wrote nothing', () => {
    const n = none[language]

    it('says everything in the file is already stored', async () => {
      installConsumptionApi()
      render(language, { imported: 0, importedPowerChange: null })

      await h1()

      await waitFor(() => {
        expect(importedStatus().textContent).toBe(n.text)
      })
    })

    it('says the stored readings were kept when the import kept differing ones', async () => {
      installConsumptionApi()
      render(language, { imported: 0, importedPowerChange: null, importedKeptStored: true })

      await h1()

      await waitFor(() => {
        expect(importedStatus().textContent).toBe(t.keptNotice)
      })
    })

    it('adds the permitted power change in the past tense', async () => {
      installConsumptionApi()
      render(language, { imported: 0, importedPowerChange: { fromKw: 7.5, toKw: 11 } })

      await h1()

      await waitFor(() => {
        expect(importedStatus().textContent).toBe(n.text + n.changed)
      })
    })

    it('says the permitted power was set when there was none before', async () => {
      installConsumptionApi()
      render(language, { imported: 0, importedPowerChange: { fromKw: null, toKw: 11 } })

      await h1()

      await waitFor(() => {
        expect(importedStatus().textContent).toBe(n.text + n.set)
      })
    })

    it('adds nothing about the permitted power when readings were written', async () => {
      installConsumptionApi()
      render(language, { imported: 2, importedPowerChange: { fromKw: 7.5, toKw: 11 } })

      await h1()

      await waitFor(() => {
        expect(importedStatus().textContent).toBe(t.importedNotice(2))
      })
    })
  })

  it.each([360, 900])('has no accessibility violations with the notice at %i px', async (width) => {
    installConsumptionApi()
    render(language, { imported: 2, importedPowerChange: null }, width)
    await h1()
    await waitFor(() => {
      expect(importedStatus().textContent).toBe(t.importedNotice(2))
    })

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })
})
