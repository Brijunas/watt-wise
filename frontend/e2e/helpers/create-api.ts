import { randomBytes } from 'node:crypto'
import type { APIRequestContext, APIResponse } from '@playwright/test'
import type {
  ConsumptionObjectResponse,
  EnergyType,
  ReadingResponse,
  ReadingsPageResponse,
} from '@wattwise/api-client'

export const objectPrefix = 'e2e-'

/**
 * The permitted power every test object starts with. A file without one leaves it alone, and a
 * file with one changes it, so a null start would hide a wrongly written power.
 */
export const initialPermittedPowerKw = 10

export interface Api {
  createObject: () => Promise<ConsumptionObjectResponse>
  getObject: (id: string) => Promise<ConsumptionObjectResponse>
  /** Deletes the object; one that is already gone is fine. */
  deleteObject: (id: string) => Promise<void>
  /** Every reading of one energy type over the Vilnius days `from` to `to`, all pages. */
  listReadings: (
    id: string,
    energyType: EnergyType,
    from: string,
    to: string,
  ) => Promise<ReadingResponse[]>
  /** The earliest and latest stored start of the energy type over all time (`null`: none). */
  readingExtent: (
    id: string,
    energyType: EnergyType,
  ) => Promise<{ firstStartUtc: string | null; lastStartUtc: string | null }>
  /** Deletes the leftover objects of an earlier run: the names starting with `e2e-`, nothing else. */
  sweep: () => Promise<void>
  /** Signs out, best effort, and drops the context. */
  close: () => Promise<void>
}

const base = '/api/v1'
const renewBeforeMs = 60_000

const expectOk = async (response: APIResponse, what: string) => {
  if (!response.ok()) {
    throw new Error(`${what} failed: ${String(response.status())} ${await response.text()}`)
  }
}

/**
 * The suite's own view of the Api, as the smoke user: a request context of its own (no browser, so
 * no Origin header) that sends the access token as a Bearer token and signs in again when under a
 * minute of it is left. The browser signs in on its own: refresh tokens are single-use, so the two
 * never share a session.
 */
const createApi = (context: APIRequestContext, email: string, password: string): Api => {
  let token = ''
  let expiresAtMs = 0

  const signIn = async () => {
    const response = await context.post(`${base}/auth/sign-in`, { data: { email, password } })
    await expectOk(response, 'Signing in the e2e user')
    const body = (await response.json()) as { accessToken: string; accessTokenExpiresAt: string }
    token = body.accessToken
    expiresAtMs = Date.parse(body.accessTokenExpiresAt)
  }

  const send = async (method: string, path: string, data?: unknown) => {
    if (Date.now() > expiresAtMs - renewBeforeMs) {
      await signIn()
    }
    return context.fetch(`${base}${path}`, {
      method,
      data,
      headers: { Authorization: `Bearer ${token}` },
    })
  }

  const listObjects = async () => {
    const response = await send('GET', '/consumption-objects')
    await expectOk(response, 'Listing the objects')
    return (await response.json()) as ConsumptionObjectResponse[]
  }

  const deleteObject = async (id: string) => {
    const response = await send('DELETE', `/consumption-objects/${encodeURIComponent(id)}`)
    if (response.status() !== 404) {
      await expectOk(response, 'Deleting an object')
    }
  }

  const readPage = async (id: string, query: Record<string, string>) => {
    const search = Object.entries(query)
      .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
      .join('&')
    const response = await send(
      'GET',
      `/consumption-objects/${encodeURIComponent(id)}/readings?${search}`,
    )
    await expectOk(response, 'Listing the readings')
    return (await response.json()) as ReadingsPageResponse
  }

  return {
    createObject: async () => {
      const name = `${objectPrefix}${randomBytes(4).toString('hex')}`
      const response = await send('POST', '/consumption-objects', {
        name,
        permittedPowerKw: initialPermittedPowerKw,
      })
      await expectOk(response, 'Creating an object')
      return (await response.json()) as ConsumptionObjectResponse
    },
    getObject: async (id) => {
      const found = (await listObjects()).find((candidate) => candidate.id === id)
      if (found === undefined) {
        throw new Error(`The object ${id} does not exist`)
      }
      return found
    },
    deleteObject,
    listReadings: async (id, energyType, from, to) => {
      const readings: ReadingResponse[] = []
      let cursor: string | null = null
      do {
        const page: ReadingsPageResponse = await readPage(id, {
          energyType,
          from,
          to,
          ...(cursor === null ? {} : { cursor }),
        })
        readings.push(...page.readings)
        cursor = page.nextCursor
      } while (cursor !== null)
      return readings
    },
    readingExtent: async (id, energyType) => {
      // The extent covers all time whatever the range is, so one old day keeps the page empty.
      const { firstStartUtc, lastStartUtc } = await readPage(id, {
        energyType,
        from: '2000-01-01',
        to: '2000-01-01',
      })
      return { firstStartUtc, lastStartUtc }
    },
    sweep: async () => {
      for (const object of await listObjects()) {
        if (object.name.startsWith(objectPrefix)) {
          await deleteObject(object.id)
        }
      }
    },
    close: async () => {
      try {
        if (token !== '') {
          await send('POST', '/auth/sign-out')
        }
      } catch {
        // Best effort: the session expires on its own.
      }
      await context.dispose()
    },
  }
}

export default createApi
