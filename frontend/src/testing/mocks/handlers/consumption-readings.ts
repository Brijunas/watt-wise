import { http, HttpResponse } from 'msw'
import type { EnergyType, ReadingResponse, ReadingsPageResponse } from '@wattwise/api-client'
import { problemResponse } from '@wattwise/core/testing'
import { consumptionObjectsUrl } from './consumption-objects'

/** The URL of one object's readings endpoint (`/range` for the range delete). */
export const readingsUrl = (id: string, suffix = '') =>
  `${consumptionObjectsUrl(id)}/readings${suffix}`

/** What an energy type with no readings at all answers. */
export const emptyReadingsPage: ReadingsPageResponse = {
  readings: [],
  nextCursor: null,
  totalReadings: 0,
  firstStartUtc: null,
  lastStartUtc: null,
}

/**
 * The default for every test: no readings of either type. A test with readings installs its own
 * through `installReadingsApi`, whose handlers `server.use` puts in front of this one.
 */
export const consumptionReadingsHandlers = [
  http.get(readingsUrl(':id'), () => HttpResponse.json(emptyReadingsPage)),
]

/** A stored reading as a test writes it down; the times are UTC ISO text with `Z`. */
export interface ReadingFixture {
  energyType: EnergyType
  startUtc: string
  resolutionMinutes: 15 | 60
  kwh: number
  source?: ReadingResponse['source']
  quality?: ReadingResponse['quality']
}

export interface ReadingsSeries {
  energyType: EnergyType
  /** The first slot, UTC ISO text with `Z`. */
  firstUtc: string
  count: number
  resolutionMinutes: 15 | 60
  /** The kWh of the slot at this index; defaults to `index + 1`. */
  kwh?: (index: number) => number
  source?: ReadingResponse['source']
  quality?: ReadingResponse['quality']
}

/** `count` consecutive slots from `firstUtc`, as fixtures. */
export const readingsSeries = ({
  energyType,
  firstUtc,
  count,
  resolutionMinutes,
  kwh = (index) => index + 1,
  source,
  quality,
}: ReadingsSeries): ReadingFixture[] => {
  const first = Date.parse(firstUtc)
  return Array.from({ length: count }, (_unused, index) => ({
    energyType,
    startUtc: new Date(first + index * resolutionMinutes * 60_000).toISOString(),
    resolutionMinutes,
    kwh: kwh(index),
    source,
    quality,
  }))
}

interface Stored {
  energyType: EnergyType
  startMs: number
  resolutionMinutes: number
  kwh: number
  source: ReadingResponse['source']
  quality: ReadingResponse['quality']
}

export interface RecordedReadingRequest {
  method: 'POST' | 'PUT' | 'DELETE'
  /** The query string of the request exactly as sent (`?energyType=P%2B&...`), empty for a body. */
  search: string
  /** The query string of a DELETE, as `name=value` pairs. */
  query: Record<string, string>
  body?: unknown
}

export interface InstallReadingsOptions {
  /** How many readings a page holds. The Api's is 1000; a small one makes the 10-page cap cheap. */
  pageSize?: number
  /**
   * Awaited after a request is recorded and before it is answered, so a test can hold an answer
   * back (`createGate`) and know the request has arrived.
   */
  hold?: (request: { method: string; url: URL }) => Promise<void> | undefined
}

const msPerMinute = 60_000

// The API writes the UTC offset as +00:00; a cursor is the last start with Z.
const asApiTime = (ms: number) => new Date(ms).toISOString().replace('.000Z', '+00:00')
const asCursor = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')

// The Vilnius day of an instant as ISO text, read from Intl with its own code: the handler does not
// share production's day arithmetic.
const vilniusDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Vilnius',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const vilniusDay = (ms: number) => vilniusDayFormat.format(new Date(ms))

// Strict like the Api: an unencoded `+` reaches the server as a space, and that is a 400.
const energyOf = (value: string | null): EnergyType | undefined =>
  value === 'P+' || value === 'P-' ? value : undefined

const badEnergy = () =>
  problemResponse({
    status: 400,
    code: 'Validation.Failed',
    errors: { energyType: ['Energy type must be P+ or P-.'] },
  })

const normalise = (fixture: ReadingFixture): Stored => ({
  energyType: fixture.energyType,
  startMs: Date.parse(fixture.startUtc),
  resolutionMinutes: fixture.resolutionMinutes,
  kwh: fixture.kwh,
  source: fixture.source ?? 'imported',
  quality: fixture.quality ?? 'measured',
})

const toResponse = (stored: Stored): ReadingResponse => ({
  startUtc: asApiTime(stored.startMs),
  resolutionMinutes: stored.resolutionMinutes,
  kwh: stored.kwh,
  source: stored.source,
  quality: stored.quality,
})

const notFound = () => problemResponse({ status: 404, code: 'Consumption.ReadingNotFound' })

/**
 * An in-memory copy of the readings endpoints of one object: the list pages with a cursor (oldest
 * first, the cursor is the last start with `Z`) and answers the totals and the stored extent of the
 * energy type like the Api, and every write changes what the next list answers. Writes are
 * recorded; list requests are kept as URLs. `installReadingsApi` in `testing/consumption.ts` hands
 * `handlers` to the server (this file can't import it: the server imports the default handlers).
 */
export const createReadingsApi = (
  initial: readonly ReadingFixture[] = [],
  { pageSize = 1000, hold }: InstallReadingsOptions = {},
) => {
  let stored = initial.map(normalise)
  const requests: RecordedReadingRequest[] = []
  const listRequests: URL[] = []

  const handlers = [
    http.get(readingsUrl(':id'), async ({ request }) => {
      const url = new URL(request.url)
      listRequests.push(url)
      await hold?.({ method: 'GET', url })
      const energyType = energyOf(url.searchParams.get('energyType'))
      if (energyType === undefined) {
        return badEnergy()
      }
      const from = url.searchParams.get('from') ?? ''
      const to = url.searchParams.get('to') ?? ''
      const cursor = url.searchParams.get('cursor')
      const ofType = stored
        .filter((item) => item.energyType === energyType)
        .sort((a, b) => a.startMs - b.startMs)
      const inRange = ofType.filter((item) => {
        const day = vilniusDay(item.startMs)
        return day >= from && day <= to
      })
      const remaining =
        cursor === null ? inRange : inRange.filter((item) => item.startMs > Date.parse(cursor))
      const page = remaining.slice(0, pageSize)
      const last = page[page.length - 1]
      const first = ofType[0]
      const latest = ofType[ofType.length - 1]
      const body: ReadingsPageResponse = {
        readings: page.map(toResponse),
        nextCursor:
          remaining.length > pageSize && last !== undefined ? asCursor(last.startMs) : null,
        totalReadings: inRange.length,
        firstStartUtc: first === undefined ? null : asApiTime(first.startMs),
        lastStartUtc: latest === undefined ? null : asApiTime(latest.startMs),
      }
      return HttpResponse.json(body)
    }),
    http.post(readingsUrl(':id'), async ({ request }) => {
      const body = (await request.json()) as {
        energyType: EnergyType
        startUtc: string
        resolutionMinutes: 15 | 60
        kwh: number
        conflictPolicy: 'overwrite' | 'fillMissing'
      }
      requests.push({ method: 'POST', search: '', query: {}, body })
      await hold?.({ method: 'POST', url: new URL(request.url) })
      const startMs = Date.parse(body.startUtc)
      const endMs = startMs + body.resolutionMinutes * msPerMinute
      const overlaps = stored.filter(
        (item) =>
          item.energyType === body.energyType &&
          item.startMs < endMs &&
          item.startMs + item.resolutionMinutes * msPerMinute > startMs,
      )
      if (overlaps.length > 0 && body.conflictPolicy === 'fillMissing') {
        return HttpResponse.json({ outcome: 'unchanged', reading: null })
      }
      const added: Stored = {
        energyType: body.energyType,
        startMs,
        resolutionMinutes: body.resolutionMinutes,
        kwh: body.kwh,
        source: 'manual',
        quality: 'measured',
      }
      stored = [...stored.filter((item) => !overlaps.includes(item)), added]
      return HttpResponse.json(
        { outcome: overlaps.length > 0 ? 'replaced' : 'added', reading: toResponse(added) },
        { status: overlaps.length > 0 ? 200 : 201 },
      )
    }),
    http.put(readingsUrl(':id'), async ({ request }) => {
      const body = (await request.json()) as {
        energyType: EnergyType
        startUtc: string
        kwh: number
      }
      requests.push({ method: 'PUT', search: '', query: {}, body })
      await hold?.({ method: 'PUT', url: new URL(request.url) })
      const startMs = Date.parse(body.startUtc)
      const target = stored.find(
        (item) => item.energyType === body.energyType && item.startMs === startMs,
      )
      if (target === undefined) {
        return notFound()
      }
      const changed: Stored = { ...target, kwh: body.kwh, source: 'manual', quality: 'measured' }
      stored = stored.map((item) => (item === target ? changed : item))
      return HttpResponse.json(toResponse(changed))
    }),
    http.delete(readingsUrl(':id'), async ({ request }) => {
      const url = new URL(request.url)
      requests.push({
        method: 'DELETE',
        search: url.search,
        query: Object.fromEntries(url.searchParams),
      })
      await hold?.({ method: 'DELETE', url })
      const energyType = energyOf(url.searchParams.get('energyType'))
      if (energyType === undefined) {
        return badEnergy()
      }
      const startMs = Date.parse(url.searchParams.get('startUtc') ?? '')
      const target = stored.find(
        (item) => item.energyType === energyType && item.startMs === startMs,
      )
      if (target === undefined) {
        return notFound()
      }
      stored = stored.filter((item) => item !== target)
      return new HttpResponse(null, { status: 204 })
    }),
    http.delete(readingsUrl(':id', '/range'), async ({ request }) => {
      const url = new URL(request.url)
      requests.push({
        method: 'DELETE',
        search: url.search,
        query: Object.fromEntries(url.searchParams),
      })
      await hold?.({ method: 'DELETE', url })
      const energyType = energyOf(url.searchParams.get('energyType'))
      if (energyType === undefined) {
        return badEnergy()
      }
      const from = url.searchParams.get('from') ?? ''
      const to = url.searchParams.get('to') ?? ''
      const doomed = stored.filter((item) => {
        const day = vilniusDay(item.startMs)
        return item.energyType === energyType && day >= from && day <= to
      })
      stored = stored.filter((item) => !doomed.includes(item))
      return HttpResponse.json({ deletedReadings: doomed.length })
    }),
  ]

  return {
    handlers,
    /** The writes the page sent, in order. */
    requests,
    /** The list requests the page sent, in order. */
    listRequests,
    /** The readings now stored, as the Api would answer them. */
    get stored() {
      return stored.map((item) => ({ energyType: item.energyType, ...toResponse(item) }))
    },
    /** Replaces what is stored, as another tab's write would. */
    replaceStored: (next: readonly ReadingFixture[]) => {
      stored = next.map(normalise)
    },
  }
}
