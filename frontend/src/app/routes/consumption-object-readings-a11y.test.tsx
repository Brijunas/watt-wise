import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { createGate, problemResponse } from '@wattwise/core/testing'
import { installReadingsApi } from '@/testing/consumption'
import type { Language } from '@/testing/consumption'
import { readingsSeries, readingsUrl } from '@/testing/mocks/handlers/consumption-readings'
import { server } from '@/testing/mocks/server'
import {
  autumnReadings,
  fieldOf,
  named,
  objectPath,
  pinToday,
  readingsSection,
  readingsText,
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

const render = (language: Language, width: number) =>
  renderRoutesAt(routes, objectPath, { session: 'signedIn', language, width })

const dialogText = {
  en: {
    addTitle: 'Add a reading',
    date: 'Date',
    kwh: 'Energy, kWh',
    fillMissing: 'Keep stored (fill missing)',
    submit: 'Add',
    editTitle: (time: string) => `Edit the reading of ${time}`,
    deleteTitle: (time: string) => `Delete the reading of ${time}?`,
    rangeTitle: 'Delete 25 P+ readings from Oct 26, 2025 to Oct 26, 2025?',
    unchanged:
      'A reading is already stored at that time, so nothing was added. Choose Overwrite to replace it.',
    required: 'This field is required',
    invalid: 'This value is not valid',
  },
  lt: {
    addTitle: 'Pridėti rodmenį',
    date: 'Data',
    kwh: 'Energija, kWh',
    fillMissing: 'Palikti išsaugotą (užpildyti trūkstamus)',
    submit: 'Pridėti',
    editTitle: (time: string) => `Redaguoti rodmenį: ${time}`,
    deleteTitle: (time: string) => `Ištrinti rodmenį: ${time}?`,
    rangeTitle: 'Ištrinti 25 P+ rodmenis nuo 2025-10-26 iki 2025-10-26?',
    unchanged:
      'Tuo metu rodmuo jau išsaugotas, todėl nieko nepridėta. Pasirinkite „Perrašyti“, kad jį pakeistumėte.',
    required: 'Privalomas laukas',
    invalid: 'Neteisinga reikšmė',
  },
} as const

const menuName = { en: 'Actions', lt: 'Veiksmai' } as const

const openAutumn = async (language: Language, width: number) => {
  pinToday()
  const api = installReadingsApi(autumnReadings())
  render(language, width)
  const section = await readingsSection(readingsText[language].region)
  await waitForRows(section, 25)
  return { api, section }
}

const chooseFromMenu = async (
  user: User,
  section: HTMLElement,
  language: Language,
  sample: string,
  item: 'edit' | 'delete',
) => {
  const t = readingsText[language]
  await user.click(within(section).getByRole('button', { name: named(t.rowActions(sample)) }))
  const menu = await screen.findByRole('menu', { name: menuName[language] })
  await user.click(within(menu).getByRole('menuitem', { name: t[item] }))
}

describe.each(languages)('Accessibility of the readings region in %s', (language) => {
  const t = readingsText[language]
  const d = dialogText[language]

  it.each([360, 900])('has no violations with rows at %i px', async (width) => {
    const { section } = await openAutumn(language, width)

    expect((await axe(section)).violations).toEqual([])
  })

  it.each([360, 900])('has no violations in the whole page with rows at %i px', async (width) => {
    await openAutumn(language, width)

    expect((await axe(screen.getByRole('main'))).violations).toEqual([])
  })

  describe.each([360, 900])('at %i px', (width) => {
    it('has no violations while the first look is on its way', async () => {
      pinToday()
      const gate = createGate()
      installReadingsApi(autumnReadings(), { hold: () => gate.wait })
      render(language, width)
      const section = await readingsSection(t.region)

      const violations = (await axe(section)).violations
      gate.open()
      await waitForRows(section, 25)

      expect(violations).toEqual([])
    })

    it('has no violations when the energy type has no readings', async () => {
      pinToday()
      installReadingsApi([])
      render(language, width)
      const section = await readingsSection(t.region)
      await within(section).findByText(t.emptyNone)

      expect((await axe(section)).violations).toEqual([])
    })

    it('has no violations for an empty range', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      const from = fieldOf(section, t.from)
      await user.clear(from)
      await user.type(from, '2025-01-01')
      const to = fieldOf(section, t.to)
      await user.clear(to)
      await user.type(to, '2025-01-02')
      await user.click(within(section).getByRole('button', { name: t.show }))
      await within(section).findByText(t.emptyRange)

      expect((await axe(section)).violations).toEqual([])
    })

    it('has no violations with a load error', async () => {
      pinToday()
      installReadingsApi(autumnReadings())
      server.use(
        http.get(readingsUrl(':id'), () =>
          problemResponse({ status: 500, code: 'General.Unexpected' }),
        ),
      )
      render(language, width)
      const section = await readingsSection(t.region)
      await within(section).findByText(t.unexpected)

      expect((await axe(section)).violations).toEqual([])
    })

    it('has no violations with a field error on the range', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await user.clear(fieldOf(section, t.from))
      await user.click(within(section).getByRole('button', { name: t.show }))
      await within(section).findByText(d.required)

      expect((await axe(section)).violations).toEqual([])
    })

    it('has no violations at the cap of 10 pages', async () => {
      pinToday()
      installReadingsApi(
        readingsSeries({
          energyType: 'P+',
          firstUtc: '2025-10-19T21:00:00Z',
          count: 40,
          resolutionMinutes: 15,
        }),
        { pageSize: 1 },
      )
      const user = userEvent.setup()
      render(language, width)
      const section = await readingsSection(t.region)
      await waitForRows(section, 1)
      for (let pages = 2; pages <= 10; pages += 1) {
        await user.click(within(section).getByRole('button', { name: t.loadMore }))
        await waitForRows(section, pages)
      }
      await within(section).findByRole('button', { name: t.changeRange })

      expect((await axe(section)).violations).toEqual([])
    })

    it('has no violations with the row menu open', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await user.click(
        within(section).getByRole('button', { name: named(t.rowActions(t.sample26a)) }),
      )

      expect(
        (await axe(await screen.findByRole('menu', { name: menuName[language] }))).violations,
      ).toEqual([])
    })

    it('has no violations in the add dialog', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await user.click(within(section).getByRole('button', { name: t.add }))

      expect(
        (await axe(await screen.findByRole('dialog', { name: d.addTitle }))).violations,
      ).toEqual([])
    })

    it('has no violations in the add dialog on a clock change day, with a field error', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await user.click(within(section).getByRole('button', { name: t.add }))
      const dialog = await screen.findByRole('dialog', { name: d.addTitle })
      await user.click(within(dialog).getByRole('button', { name: d.submit }))
      await within(dialog).findByText(d.required)

      expect((await axe(dialog)).violations).toEqual([])
    })

    it('has no violations in the add dialog with the "already stored" message', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await user.click(within(section).getByRole('button', { name: t.add }))
      const dialog = await screen.findByRole('dialog', { name: d.addTitle })
      await user.click(within(dialog).getByRole('radio', { name: d.fillMissing }))
      await user.type(within(dialog).getByLabelText(d.kwh), '1')
      await user.click(within(dialog).getByRole('button', { name: d.submit }))
      await within(dialog).findByText(d.unchanged)

      expect((await axe(dialog)).violations).toEqual([])
    })

    it('has no violations in the edit dialog', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await chooseFromMenu(user, section, language, t.sample26a, 'edit')

      expect(
        (await axe(await screen.findByRole('dialog', { name: named(d.editTitle(t.sample26a)) })))
          .violations,
      ).toEqual([])
    })

    it('has no violations in the delete dialog', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await chooseFromMenu(user, section, language, t.sample26a, 'delete')

      expect(
        (await axe(await screen.findByRole('dialog', { name: named(d.deleteTitle(t.sample26a)) })))
          .violations,
      ).toEqual([])
    })

    it('has no violations in the delete range dialog', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await user.click(within(section).getByRole('button', { name: t.deleteRange }))

      expect(
        (await axe(await screen.findByRole('dialog', { name: d.rangeTitle }))).violations,
      ).toEqual([])
    })

    it('has no violations with the notice shown', async () => {
      const user = userEvent.setup()
      const { section } = await openAutumn(language, width)
      await chooseFromMenu(user, section, language, t.sample26a, 'delete')
      const dialog = await screen.findByRole('dialog', { name: named(d.deleteTitle(t.sample26a)) })
      await user.click(within(dialog).getByRole('button', { name: t.delete }))
      await waitFor(() => {
        expect(within(section).getByRole('status').textContent).not.toBe('')
      })

      expect((await axe(section)).violations).toEqual([])
    })
  })
})

describe.each(languages)('Markup of the readings table in %s', (language) => {
  const t = readingsText[language]

  it('is a focusable region named "Readings table" holding a table', async () => {
    const { section } = await openAutumn(language, 900)

    const region = tableRegion(section)

    expect([
      region.getAttribute('aria-label'),
      region.getAttribute('tabindex'),
      within(region).getAllByRole('table').length,
    ]).toEqual([t.tableRegion, '0', 1])
  })

  it('names the h2 as the section and makes it a focus target', async () => {
    const { section } = await openAutumn(language, 900)

    const heading = within(section).getByRole('heading', { level: 2, name: t.region })

    expect([
      heading.getAttribute('tabindex'),
      section.getAttribute('aria-labelledby') === heading.id,
    ]).toEqual(['-1', true])
  })

  it('has one hidden-text column header for the row actions, and a header for each other column', async () => {
    const { section } = await openAutumn(language, 900)

    expect(
      within(tableRegion(section))
        .getAllByRole('columnheader')
        .map((cell) => [cell.getAttribute('scope'), cell.textContent]),
    ).toEqual([
      ['col', t.columnTime],
      ['col', t.columnKwh],
      ['col', t.columnSource],
      ['col', t.columnActions],
    ])
  })
})
