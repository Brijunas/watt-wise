import { http, HttpResponse } from 'msw'
import { sessionEnded } from '@wattwise/core'
import { createGate } from '@wattwise/core/testing'
import type { renderRoutesAt } from './test-utils'
import {
  consumptionObjectsResponse,
  consumptionObjectsUrl,
} from './mocks/handlers/consumption-objects'
import type { ConsumptionObjectFixture } from './mocks/handlers/consumption-objects'
import { createReadingsApi } from './mocks/handlers/consumption-readings'
import type { InstallReadingsOptions, ReadingFixture } from './mocks/handlers/consumption-readings'
import { server } from './mocks/server'

/**
 * Installs the stateful readings Api (see `createReadingsApi`) for the test. Without it every list
 * answers an energy type with no readings (the default handler in `server.ts`, which
 * `installConsumptionApi` leaves alone so that it can't shadow this one).
 */
export const installReadingsApi = (
  initial: readonly ReadingFixture[] = [],
  options: InstallReadingsOptions = {},
) => {
  const api = createReadingsApi(initial, options)
  server.use(...api.handlers)
  return api
}

export const createdId = '11111111-aaaa-4aaa-8aaa-0000000000ff'

export interface RecordedRequest {
  method: 'POST' | 'PUT' | 'DELETE'
  id?: string
  body?: unknown
}

/**
 * Installs an in-memory copy of the consumption objects Api for the test: the list answers what
 * the writes left, and every write is recorded with its body. A later `server.use` in the test
 * overrides one endpoint.
 */
export const installConsumptionApi = (
  initial: readonly ConsumptionObjectFixture[] = consumptionObjectsResponse,
) => {
  let items = initial.map((item) => ({ ...item }))
  const requests: RecordedRequest[] = []
  let listRequests = 0
  server.use(
    http.get(consumptionObjectsUrl(), () => {
      listRequests += 1
      return HttpResponse.json(items)
    }),
    http.post(consumptionObjectsUrl(), async ({ request }) => {
      const body = (await request.json()) as Omit<ConsumptionObjectFixture, 'id'>
      requests.push({ method: 'POST', body })
      const created = { id: createdId, ...body }
      items = [...items, created]
      return HttpResponse.json(created, { status: 201 })
    }),
    http.put(consumptionObjectsUrl(':id'), async ({ request, params }) => {
      const body = (await request.json()) as Omit<ConsumptionObjectFixture, 'id'>
      const id = String(params.id)
      requests.push({ method: 'PUT', id, body })
      items = items.map((item) => (item.id === id ? { id, ...body } : item))
      return HttpResponse.json({ id, ...body })
    }),
    http.delete(consumptionObjectsUrl(':id'), ({ params }) => {
      const id = String(params.id)
      requests.push({ method: 'DELETE', id })
      items = items.filter((item) => item.id !== id)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return {
    requests,
    get items() {
      return items
    },
    set items(next: ConsumptionObjectFixture[]) {
      items = next
    },
    get listRequests() {
      return listRequests
    },
  }
}

/**
 * Installs a list answer held back until `open()`. `requested` turns true when the request has
 * reached the handler, so a test can act after the page is really waiting for it.
 */
export const installGatedConsumptionList = (items: readonly ConsumptionObjectFixture[]) => {
  const gate = createGate()
  let requested = false
  server.use(
    http.get(consumptionObjectsUrl(), async () => {
      requested = true
      await gate.wait
      return HttpResponse.json(items)
    }),
  )
  return {
    open: gate.open,
    get requested() {
      return requested
    },
  }
}

type Rendered = ReturnType<typeof renderRoutesAt>

/**
 * Ways to leave a page while an answer is still on its way: [name, leave, path after, session
 * status after]. For the late-answer tests, which each run every case.
 */
export const leaveCases: [
  string,
  (rendered: Rendered) => Promise<void>,
  string,
  'signedIn' | 'signedOut',
][] = [
  [
    'the user left the page',
    async ({ router }) => {
      await router.navigate('/about')
    },
    '/about',
    'signedIn',
  ],
  [
    'the user signed out',
    ({ store }) => {
      store.dispatch(sessionEnded())
      return Promise.resolve()
    },
    '/sign-in',
    'signedOut',
  ],
]

export type Language = 'en' | 'lt'

/** Hand-written literals of the Consumption pages, per language. */
export const consumptionText = {
  en: {
    title: 'Consumption',
    add: 'Add object',
    retry: 'Try again',
    empty: 'You have no consumption objects yet. Add one to import its readings from ESO.',
    createTitle: 'Add a consumption object',
    editTitle: (name: string) => `Edit “${name}”`,
    name: 'Name',
    power: 'Permitted power, kW (optional)',
    create: 'Add',
    save: 'Save',
    cancel: 'Cancel',
    importReadings: 'Import readings',
    edit: 'Edit',
    delete: 'Delete',
    deleteTitle: (name: string) => `Delete “${name}”?`,
    deleteBody: "Its readings are deleted too. This can't be undone.",
    deleted: (name: string) => `“${name}” was deleted.`,
    notFoundTitle: 'Object not found',
    notFoundBack: 'Back to consumption',
    notFoundMessage: 'This object does not exist or was deleted.',
    readings: 'Readings',
    readingsEmpty: 'No P+ readings yet. Import an ESO file or add one by hand.',
    notSet: 'Permitted power: Not set',
    powerLine: (value: string) => `Permitted power: ${value} kW`,
    importTitle: 'Import readings',
    signInTitle: 'Sign in',
    required: 'This field is required',
    invalid: 'This value is not valid',
    nameTaken: 'This name is already in use',
    number: 'Enter a number',
    positive: 'Enter a number greater than 0',
    tooLong: 'Use at most 60 characters',
    maxDecimals: 'Use at most 3 decimal places',
    validationFailed: 'Some of the entered values are not valid. Check them and try again.',
    network: 'Could not reach the server. Check your connection and try again.',
    unexpected: 'Something went wrong on our side. Try again in a moment.',
    gone: 'This object no longer exists.',
    loading: 'Loading',
    mainNavigation: 'Main navigation',
  },
  lt: {
    title: 'Suvartojimas',
    add: 'Pridėti objektą',
    retry: 'Bandyti dar kartą',
    empty:
      'Dar neturite suvartojimo objektų. Pridėkite objektą, kad galėtumėte importuoti jo rodmenis iš ESO.',
    createTitle: 'Pridėti suvartojimo objektą',
    editTitle: (name: string) => `Redaguoti „${name}“`,
    name: 'Pavadinimas',
    power: 'Leistinoji galia, kW (neprivaloma)',
    create: 'Pridėti',
    save: 'Įrašyti',
    cancel: 'Atšaukti',
    importReadings: 'Importuoti rodmenis',
    edit: 'Redaguoti',
    delete: 'Ištrinti',
    deleteTitle: (name: string) => `Ištrinti „${name}“?`,
    deleteBody: 'Kartu bus ištrinti ir jo rodmenys. Šio veiksmo atšaukti negalėsite.',
    deleted: (name: string) => `Objektas „${name}“ ištrintas.`,
    notFoundTitle: 'Objektas nerastas',
    notFoundBack: 'Grįžti į suvartojimą',
    notFoundMessage: 'Šio objekto nėra arba jis buvo ištrintas.',
    readings: 'Rodmenys',
    readingsEmpty:
      'P+ rodmenų dar nėra. Importuokite ESO failą arba pridėkite rodmenį rankiniu būdu.',
    notSet: 'Leistinoji galia: Nenurodyta',
    powerLine: (value: string) => `Leistinoji galia: ${value} kW`,
    importTitle: 'Rodmenų importavimas',
    signInTitle: 'Prisijungimas',
    required: 'Privalomas laukas',
    invalid: 'Neteisinga reikšmė',
    nameTaken: 'Toks pavadinimas jau naudojamas',
    number: 'Įveskite skaičių',
    positive: 'Įveskite skaičių, didesnį už 0',
    tooLong: 'Naudokite ne daugiau kaip 60 simbolių',
    maxDecimals: 'Naudokite ne daugiau kaip 3 skaitmenis po kablelio',
    validationFailed:
      'Kai kurios įvestos reikšmės neteisingos. Patikrinkite jas ir bandykite dar kartą.',
    network: 'Nepavyko pasiekti serverio. Patikrinkite ryšį ir bandykite dar kartą.',
    unexpected: 'Mūsų pusėje įvyko klaida. Bandykite dar kartą po akimirkos.',
    gone: 'Šio objekto nebėra.',
    loading: 'Kraunama',
    mainNavigation: 'Pagrindinė navigacija',
  },
} as const
