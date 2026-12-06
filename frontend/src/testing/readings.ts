import { screen, waitFor, within } from '@testing-library/react'
import { expect, vi } from 'vitest'
import { namas2Id } from './mocks/handlers/consumption-objects'
import { readingsSeries } from './mocks/handlers/consumption-readings'
import type { ReadingFixture } from './mocks/handlers/consumption-readings'

export const objectPath = `/consumption/${namas2Id}`

/** "Today" in the readings tests: 3 November 2025, 12:00 in Vilnius. */
export const pinnedNow = '2025-11-03T10:00:00Z'

/**
 * Pins `Date` only: full fake timers hang MSW and undici. Undone by `vi.useRealTimers()` (the
 * route test files call it after each test).
 */
export const pinToday = (now = pinnedNow) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(now))
}

/**
 * Hourly P+ readings over 25 and 26 October 2025 (Vilnius): 24 on the 25th and 25 on the 26th, the
 * day the clocks go back. 49 readings, from 2025-10-24T21:00Z to 2025-10-26T21:00Z.
 */
export const autumnReadings = (): ReadingFixture[] =>
  readingsSeries({
    energyType: 'P+',
    firstUtc: '2025-10-24T21:00:00Z',
    count: 49,
    resolutionMinutes: 60,
    kwh: (index) => index + 1,
  })

/** Three hourly P- readings on 20 October 2025 (Vilnius), 0.5 kWh each step. */
export const returnedReadings = (): ReadingFixture[] =>
  readingsSeries({
    energyType: 'P-',
    firstUtc: '2025-10-19T21:00:00Z',
    count: 3,
    resolutionMinutes: 60,
    kwh: (index) => (index + 1) / 2,
  })

/**
 * The 25 hours of 26 October 2025 (Vilnius) as the table and the time list show them: the clocks
 * go back at 04:00 summer time, so 03:00 happens twice, at UTC+3 and again at UTC+2.
 */
export const autumnDayTimes = [
  '00:00 GMT+3',
  '01:00 GMT+3',
  '02:00 GMT+3',
  '03:00 GMT+3',
  '03:00 GMT+2',
  '04:00 GMT+2',
  '05:00 GMT+2',
  '06:00 GMT+2',
  '07:00 GMT+2',
  '08:00 GMT+2',
  '09:00 GMT+2',
  '10:00 GMT+2',
  '11:00 GMT+2',
  '12:00 GMT+2',
  '13:00 GMT+2',
  '14:00 GMT+2',
  '15:00 GMT+2',
  '16:00 GMT+2',
  '17:00 GMT+2',
  '18:00 GMT+2',
  '19:00 GMT+2',
  '20:00 GMT+2',
  '21:00 GMT+2',
  '22:00 GMT+2',
  '23:00 GMT+2',
]

/** The 23 hours of 30 March 2025: the clocks go forward at 03:00, so there is no 03:00. */
export const springDayTimes = [
  '00:00 GMT+2',
  '01:00 GMT+2',
  '02:00 GMT+2',
  '04:00 GMT+3',
  '05:00 GMT+3',
  '06:00 GMT+3',
  '07:00 GMT+3',
  '08:00 GMT+3',
  '09:00 GMT+3',
  '10:00 GMT+3',
  '11:00 GMT+3',
  '12:00 GMT+3',
  '13:00 GMT+3',
  '14:00 GMT+3',
  '15:00 GMT+3',
  '16:00 GMT+3',
  '17:00 GMT+3',
  '18:00 GMT+3',
  '19:00 GMT+3',
  '20:00 GMT+3',
  '21:00 GMT+3',
  '22:00 GMT+3',
  '23:00 GMT+3',
]

/** Text with every run of white space (no-break spaces too) made one space; a `;` stays. */
export const plain = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim()

/**
 * Matches an accessible name or a text after `plain`. Intl puts no-break spaces in dates and
 * times, and they differ between ICU versions. The zone follows the time after one plain space.
 */
export const named = (expected: string) => (name: string) => plain(name) === expected

/** The region of the page: the section that the "Readings" h2 names. */
export const readingsSection = async (name: string) => {
  const heading = await screen.findByRole('heading', { level: 2, name })
  const section = heading.closest('section')
  if (section === null) {
    throw new Error('The readings heading is not inside a section')
  }
  return section
}

/** The table's scroll region (named "Readings table", unlike the section). */
export const tableRegion = (section: HTMLElement) => {
  const region = section.querySelector('[role="region"]')
  if (!(region instanceof HTMLElement)) {
    throw new Error('No table region')
  }
  return region
}

/** The time cells of the table (`th scope="row"`), their text with the folded source removed. */
export const timeCells = (section: HTMLElement) =>
  within(tableRegion(section))
    // `hidden`: a modal dialog on top hides the page from the accessibility tree.
    .getAllByRole('rowheader', { hidden: true })
    .filter((cell) => cell.getAttribute('scope') === 'row')

/**
 * Hand-written literals of the readings region, per language. Times are `plain` text: the Intl
 * output of the Node under test has no-break spaces and, in Lithuanian, a `;` before the zone.
 * The sample times are in Europe/Vilnius: 3 AM of 26 October 2025 happens twice, at UTC+3 and
 * again at UTC+2.
 */
export const readingsText = {
  en: {
    region: 'Readings',
    tableRegion: 'Readings table',
    energyType: 'Energy type',
    typePlus: 'P+ consumed',
    typeMinus: 'P- returned to the grid',
    rangeForm: 'Range',
    from: 'From',
    to: 'To',
    show: 'Show',
    changeRange: 'Change the range',
    add: 'Add reading',
    deleteRange: 'Delete readings in this range',
    goToLast: 'Go to the last day with readings',
    loadMore: 'Load more',
    retry: 'Try again',
    columnTime: 'Time (Vilnius)',
    columnKwh: 'kWh',
    columnSource: 'Source',
    columnActions: 'Actions',
    imported: 'Imported',
    manual: 'Manual',
    estimated: 'Imported, estimated',
    estimatedFirst: 'Imported,',
    emptyNone: 'No P+ readings yet. Import an ESO file or add one by hand.',
    emptyNoneMinus: 'No P- readings yet. Import an ESO file or add one by hand.',
    emptyRange: 'No readings in this range.',
    day26: 'Sun, Oct 26, 2025',
    day25: 'Sat, Oct 25, 2025',
    extentAutumn: 'Stored readings: Oct 25, 2025 to Oct 26, 2025',
    extentMinus: 'Stored readings: Oct 20, 2025 to Oct 20, 2025',
    rowActions: (time: string) => `Actions for ${time}`,
    edit: 'Edit',
    delete: 'Delete',
    cancel: 'Cancel',
    gone: 'This reading no longer exists.',
    sample26a: 'Oct 26, 2025, 3:00 AM GMT+3',
    sample26b: 'Oct 26, 2025, 3:00 AM GMT+2',
    sample25noon: 'Oct 25, 2025, 12:00 PM GMT+3',
    network: 'Could not reach the server. Check your connection and try again.',
    unexpected: 'Something went wrong on our side. Try again in a moment.',
  },
  lt: {
    region: 'Rodmenys',
    tableRegion: 'Rodmenų lentelė',
    energyType: 'Energijos tipas',
    typePlus: 'P+ suvartota',
    typeMinus: 'P- atiduota į tinklą',
    rangeForm: 'Laikotarpis',
    from: 'Nuo',
    to: 'Iki',
    show: 'Rodyti',
    changeRange: 'Keisti laikotarpį',
    add: 'Pridėti rodmenį',
    deleteRange: 'Ištrinti šio laikotarpio rodmenis',
    goToLast: 'Eiti į paskutinę dieną su rodmenimis',
    loadMore: 'Rodyti daugiau',
    retry: 'Bandyti dar kartą',
    columnTime: 'Laikas (Vilnius)',
    columnKwh: 'kWh',
    columnSource: 'Šaltinis',
    columnActions: 'Veiksmai',
    imported: 'Importuotas',
    manual: 'Rankinis',
    estimated: 'Importuotas, įvertintas',
    estimatedFirst: 'Importuotas,',
    emptyNone: 'P+ rodmenų dar nėra. Importuokite ESO failą arba pridėkite rodmenį rankiniu būdu.',
    emptyNoneMinus:
      'P- rodmenų dar nėra. Importuokite ESO failą arba pridėkite rodmenį rankiniu būdu.',
    emptyRange: 'Šiuo laikotarpiu rodmenų nėra.',
    day26: '2025-10-26, sk',
    day25: '2025-10-25, št',
    extentAutumn: 'Saugomi rodmenys: nuo 2025-10-25 iki 2025-10-26',
    extentMinus: 'Saugomi rodmenys: nuo 2025-10-20 iki 2025-10-20',
    rowActions: (time: string) => `Veiksmai: ${time}`,
    edit: 'Redaguoti',
    delete: 'Ištrinti',
    cancel: 'Atšaukti',
    gone: 'Šio rodmens nebėra.',
    sample26a: '2025-10-26 03:00 GMT+3',
    sample26b: '2025-10-26 03:00 GMT+2',
    sample25noon: '2025-10-25 12:00 GMT+3',
    network: 'Nepavyko pasiekti serverio. Patikrinkite ryšį ir bandykite dar kartą.',
    unexpected: 'Mūsų pusėje įvyko klaida. Bandykite dar kartą po akimirkos.',
  },
} as const

/** The text of a field's helper text, found through its `aria-describedby`. */
export const describedBy = (field: HTMLElement) =>
  (field.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim()

/** A labelled input of the region, such as the From or To date field. */
export const fieldOf = (container: HTMLElement, label: string) =>
  within(container).getByLabelText<HTMLInputElement>(label)

/** Each reading row as its plain texts: the time cell, then the `td` cells (kWh, source, actions). */
export const rowTexts = (section: HTMLElement) =>
  timeCells(section).map((cell) => {
    const row = cell.closest('tr')
    return [
      plain(cell.textContent),
      ...Array.from(row?.querySelectorAll('td') ?? []).map((td) => plain(td.textContent)),
    ]
  })

/** The day headers of the table (`th scope="rowgroup"`), as plain text. */
export const dayHeaders = (section: HTMLElement) =>
  Array.from(tableRegion(section).querySelectorAll('th[scope="rowgroup"]')).map((th) =>
    plain(th.textContent),
  )

/** Waits until the table shows `count` readings. */
export const waitForRows = async (section: HTMLElement, count: number) => {
  await waitFor(() => {
    expect(timeCells(section)).toHaveLength(count)
  })
}
