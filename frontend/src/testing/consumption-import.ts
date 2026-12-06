import { screen } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { vi } from 'vitest'
import type { RouteObject } from 'react-router'
import type { ImportReadingsResponse } from '@wattwise/api-client'
import { consumptionImportsUrl, namas2Id } from './mocks/handlers/consumption-objects'
import { server } from './mocks/server'
import { renderRoutesAt } from './test-utils'

/**
 * The first polite region of the page: the import screen's own (it has one), and on the object
 * page the import's notice, which sits above the readings region's own.
 */
export const firstStatus = (): HTMLElement => {
  const [first] = screen.getAllByRole('status')
  if (first === undefined) {
    throw new Error('No status region')
  }
  return first
}

/** The dry run's answer when nothing stored differs from the file. */
export const cleanDryRun: ImportReadingsResponse = {
  dryRun: true,
  newReadings: 2,
  identicalReadings: 0,
  differingReadings: 0,
  differingManualReadings: 0,
  writtenReadings: 0,
  samples: [],
  permittedPowerChange: { fromKw: 7.5, toKw: 11 },
}

/** The dry run's answer when stored readings differ: 4 of them, 1 edited by hand. */
export const conflictDryRun: ImportReadingsResponse = {
  dryRun: true,
  newReadings: 2,
  identicalReadings: 5,
  differingReadings: 4,
  differingManualReadings: 1,
  writtenReadings: 0,
  samples: [
    {
      energyType: 'P+',
      startUtc: '2024-12-31T22:00:00Z',
      resolutionMinutes: 60,
      storedKwh: 0.4,
      fileKwh: 0.5,
      storedSource: 'manual',
    },
    {
      energyType: 'P+',
      startUtc: '2025-01-01T00:00:00Z',
      resolutionMinutes: 60,
      storedKwh: 1.5,
      fileKwh: 2.25,
      storedSource: 'imported',
    },
  ],
  permittedPowerChange: { fromKw: 7.5, toKw: 11 },
}

export const committed = (writtenReadings: number): ImportReadingsResponse => ({
  ...cleanDryRun,
  dryRun: false,
  writtenReadings,
})

type Answer = ImportReadingsResponse | (() => Response | Promise<Response>)

export interface ImportRequestRecord {
  /** The parsed JSON body exactly as the Api received it. */
  body: Record<string, unknown>
}

const answer = (what: Answer) => (typeof what === 'function' ? what() : HttpResponse.json(what))

/**
 * Installs the import endpoint of one object: a dry run (`dryRun: true`) gets `dryRun`'s answer, a
 * commit gets `commit`'s. Every request body is recorded as the Api received it.
 */
export const installImportsApi = (
  id: string,
  { dryRun = cleanDryRun, commit = committed(2) }: { dryRun?: Answer; commit?: Answer } = {},
) => {
  const requests: ImportRequestRecord[] = []
  server.use(
    http.post(consumptionImportsUrl(id), async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      requests.push({ body })
      return answer(body.dryRun === true ? dryRun : commit)
    }),
  )
  return { requests }
}

export interface CapturedTimer {
  callback: () => void
  cleared: boolean
}

/**
 * Takes over `setTimeout` calls with exactly `delayMs` and no extra arguments (the others run as usual): they are recorded
 * instead of scheduled, so a test fires one by hand and sees which were cleared. Call `restore` after.
 */
export const captureTimers = (delayMs: number) => {
  const timers: CapturedTimer[] = []
  const realSetTimeout = globalThis.setTimeout.bind(globalThis)
  const realClearTimeout = globalThis.clearTimeout.bind(globalThis)
  const setSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
    callback: () => void,
    ms?: number,
    ...args: unknown[]
  ) => {
    // The redirect timer passes no extra arguments; undici's timers of the same length do.
    if (ms === delayMs && args.length === 0) {
      const timer = { callback, cleared: false }
      timers.push(timer)
      return timer as unknown as ReturnType<typeof setTimeout>
    }
    return realSetTimeout(callback, ms, ...args)
  }) as typeof setTimeout)
  const clearSpy = vi.spyOn(globalThis, 'clearTimeout').mockImplementation(((
    id?: ReturnType<typeof setTimeout>,
  ) => {
    const timer = timers.find((candidate) => candidate === (id as unknown))
    if (timer === undefined) {
      realClearTimeout(id)
    } else {
      timer.cleared = true
    }
  }) as typeof clearTimeout)
  return {
    timers,
    restore: () => {
      setSpy.mockRestore()
      clearSpy.mockRestore()
    },
  }
}

/** A file the user picks; its content never matters because the parser is replaced. */
export const esoFile = (name = 'eso.csv') => new File(['x'], name, { type: 'text/csv' })

export type ImportLanguage = 'en' | 'lt'

export interface RenderImportOptions {
  /** The screen width in px; 360 (`xs`) by default. */
  width?: number
  /** The colour mode the theme starts in; light by default. */
  mode?: 'light' | 'dark'
  prefersReducedMotion?: boolean
  id?: string
}

/** Renders the import route of an object ("Namas 2" unless `id` says otherwise), signed in. */
export const renderImport = (
  routes: RouteObject[],
  language: ImportLanguage,
  {
    width = 360,
    mode = 'light',
    prefersReducedMotion = false,
    id = namas2Id,
  }: RenderImportOptions = {},
) => {
  localStorage.setItem('wattwise-mode', mode)
  return renderRoutesAt(routes, `/consumption/${id}/import`, {
    session: 'signedIn',
    language,
    width,
    prefersReducedMotion,
  })
}

/** The progress circle. It is queried by name: a lazy route's fallback is a progressbar too. */
export const findProgress = (language: ImportLanguage, { hidden = false } = {}) =>
  screen.findByRole('progressbar', { name: importText[language].progress, hidden })

/** The page heading once the object has loaded. */
export const findImportHeading = (language: ImportLanguage) =>
  screen.findByRole('heading', { level: 1, name: importText[language].title })

/** Picks a file through the hidden input, as a user does through "Choose file". */
export const pickFile = async (
  user: ReturnType<typeof userEvent.setup>,
  language: ImportLanguage,
  file = esoFile(),
) => {
  await findImportHeading(language)
  await user.upload(screen.getByLabelText(importText[language].fileInput), file)
  return file
}

/** Hand-written literals of the import screen, per language. */
export const importText = {
  en: {
    title: 'Import readings',
    progress: 'Import progress',
    idle: 'Not started',
    stopped: 'Stopped',
    done: 'Import complete',
    stepValue: (step: number, label: string) => `Step ${String(step)} of 4: ${label}`,
    read: 'Reading the file',
    check: 'Checking the data',
    compare: 'Comparing with stored readings',
    save: 'Saving',
    complete: (count: number) =>
      `Import complete: ${String(count)} ${count === 1 ? 'reading' : 'readings'} saved`,
    choose: 'Choose file',
    fileInput: 'ESO export file (.csv or .zip)',
    dropHere: 'Drop a file here',
    dropOne: 'Drop one file.',
    dropHint: 'Use an ESO export from Mano ESO: a .csv or a .zip file.',
    stepOf: (step: number) => `${String(step)} of 4`,
    step2Announce: 'Step 2 of 4: Checking the data',
    removalIntro:
      'The file holds data Watt-Wise does not keep. It is read in your browser and none of it is sent.',
    summaryTitle: 'What the file holds',
    seriesLine: 'P+: Jan 1, 2025 to Jan 1, 2025, 2 readings',
    seriesDetail: 'every 60 min, 1 missing slot, 1 estimated reading',
    powerLine: 'Permitted power: 11 kW',
    powerChange: 'Permitted power changes from 7.5 kW to 11 kW.',
    powerChanged: 'Permitted power changed from 7.5 kW to 11 kW.',
    powerWasSet: 'Permitted power was set to 11 kW.',
    keptAnnounce: 'Import complete: no readings saved, your stored readings were kept',
    noneAnnounce: 'Import complete: no new readings, everything in the file is already stored',
    keptNotice: 'No readings were saved: your stored readings were kept.',
    noneNotice: 'No new readings: everything in the file is already stored.',
    fixesTitle: 'Fixed automatically',
    fixLineEndings: 'Normalised the line endings.',
    fixBlankLines: 'Skipped 2 blank lines.',
    fixByteOrderMark: "Corrected the file's byte order mark.",
    removalTitle: 'Some of the file stays out of the import',
    removalColumns: 'Columns left out: Objekto adresas, Vartotojo kodas',
    removalReactive: 'Reactive energy rows left out: Q+ 3, Q- 2',
    removalFileName: "The file's name is not kept either.",
    duplicateTitle: 'Some readings appear twice',
    duplicateBody:
      '2 time slots have two different readings in the file. Which one should be used?',
    later: 'The later row',
    earlier: 'The earlier row',
    continue: 'Continue',
    cancel: 'Cancel',
    conflictTitle: 'Some stored readings differ from the file',
    conflictRange: 'The file covers Jan 1, 2025 to Jan 1, 2025.',
    newReadings: 'New readings',
    identicalReadings: 'Identical readings',
    differingReadings: 'Differing readings',
    manualReadings: 'Of those, edited by hand',
    samples: 'Examples of differing readings',
    manualCell: '0.4 (manual edit)',
    overwrite: 'Overwrite',
    fillMissing: 'Keep stored, fill missing',
    import: 'Import',
    fileErrorTitle: 'The file could not be imported',
    failedTitle: 'The import stopped',
    newFile: 'New file',
    retry: 'Try again',
    errorCancel: 'Cancel',
    exportHint: 'Export “Valandiniai” (hourly or 15-minute) in Mano ESO and import that file.',
    importedNotice: (count: number) =>
      `Imported ${String(count)} ${count === 1 ? 'reading' : 'readings'}.`,
  },
  lt: {
    title: 'Rodmenų importavimas',
    progress: 'Importavimo eiga',
    idle: 'Nepradėta',
    stopped: 'Sustabdyta',
    done: 'Importavimas baigtas',
    stepValue: (step: number, label: string) => `${String(step)} žingsnis iš 4: ${label}`,
    read: 'Skaitomas failas',
    check: 'Tikrinami duomenys',
    compare: 'Lyginama su išsaugotais rodmenimis',
    save: 'Saugoma',
    complete: (count: number) => {
      const forms: Record<number, string> = {
        1: 'išsaugotas 1 rodmuo',
        2: 'išsaugoti 2 rodmenys',
        11: 'išsaugota 11 rodmenų',
      }
      return `Importavimas baigtas: ${forms[count] ?? ''}`
    },
    choose: 'Pasirinkti failą',
    fileInput: 'ESO eksporto failas (.csv arba .zip)',
    dropHere: 'Nuvilkite failą čia',
    dropOne: 'Nuvilkite vieną failą.',
    dropHint: 'Naudokite ESO eksportą iš Mano ESO: .csv arba .zip failą.',
    stepOf: (step: number) => `${String(step)} iš 4`,
    step2Announce: '2 žingsnis iš 4: Tikrinami duomenys',
    removalIntro:
      'Faile yra duomenų, kurių Watt-Wise nesaugo. Failas skaitomas jūsų naršyklėje, o šių duomenų niekur nesiunčiame.',
    summaryTitle: 'Kas yra faile',
    seriesLine: 'P+: nuo 2025-01-01 iki 2025-01-01, 2 rodmenys',
    seriesDetail: 'kas 60 min., trūksta 1 laiko tarpo, 1 įvertintas rodmuo',
    powerLine: 'Leistinoji galia: 11 kW',
    powerChange: 'Leistinoji galia keisis iš 7,5 kW į 11 kW.',
    powerChanged: 'Leistinoji galia pakeista iš 7,5 kW į 11 kW.',
    powerWasSet: 'Leistinoji galia nustatyta: 11 kW.',
    keptAnnounce: 'Importavimas baigtas: rodmenys neišsaugoti, palikti išsaugoti rodmenys',
    noneAnnounce: 'Importavimas baigtas: naujų rodmenų nėra, visi failo rodmenys jau išsaugoti',
    keptNotice: 'Rodmenys neišsaugoti: palikti išsaugoti rodmenys.',
    noneNotice: 'Naujų rodmenų nėra: visi failo rodmenys jau išsaugoti.',
    fixesTitle: 'Pataisyta automatiškai',
    fixLineEndings: 'Suvienodintos eilučių pabaigos.',
    fixBlankLines: 'Praleistos 2 tuščios eilutės.',
    fixByteOrderMark: 'Pataisytas failo baitų tvarkos ženklas.',
    removalTitle: 'Dalis failo į importą nepateks',
    removalColumns: 'Praleisti stulpeliai: Objekto adresas, Vartotojo kodas',
    removalReactive: 'Praleistos reaktyviosios energijos eilutės: Q+ 3, Q- 2',
    removalFileName: 'Failo pavadinimas taip pat nesaugomas.',
    duplicateTitle: 'Kai kurie rodmenys kartojasi',
    duplicateBody: '2 laiko tarpai faile turi du skirtingus rodmenis. Kurį naudoti?',
    later: 'Vėlesnė eilutė',
    earlier: 'Ankstesnė eilutė',
    continue: 'Tęsti',
    cancel: 'Atšaukti',
    conflictTitle: 'Kai kurie išsaugoti rodmenys skiriasi nuo failo',
    conflictRange: 'Failas apima laikotarpį nuo 2025-01-01 iki 2025-01-01.',
    newReadings: 'Nauji rodmenys',
    identicalReadings: 'Identiški rodmenys',
    differingReadings: 'Besiskiriantys rodmenys',
    manualReadings: 'Iš jų pakeisti rankiniu būdu',
    samples: 'Besiskiriančių rodmenų pavyzdžiai',
    manualCell: '0,4 (pakeista rankiniu būdu)',
    overwrite: 'Perrašyti',
    fillMissing: 'Palikti išsaugotus, užpildyti trūkstamus',
    import: 'Importuoti',
    fileErrorTitle: 'Failo importuoti nepavyko',
    failedTitle: 'Importavimas sustojo',
    newFile: 'Naujas failas',
    retry: 'Bandyti dar kartą',
    errorCancel: 'Atšaukti',
    exportHint:
      'Mano ESO eksportuokite „Valandiniai“ (valandinius arba 15 minučių) duomenis ir importuokite tą failą.',
    importedNotice: (count: number) => {
      const forms: Record<number, string> = {
        1: 'Importuotas 1 rodmuo.',
        2: 'Importuoti 2 rodmenys.',
        10: 'Importuota 10 rodmenų.',
        11: 'Importuota 11 rodmenų.',
        21: 'Importuotas 21 rodmuo.',
      }
      return forms[count] ?? ''
    },
  },
} as const
