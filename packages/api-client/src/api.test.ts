import { createStore, sessionEnded, sessionSlice, sessionStarted } from '@wattwise/core'
import { combineReducers } from '@reduxjs/toolkit'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { api } from './api'

const server = setupServer()
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})
afterEach(() => {
  vi.unstubAllGlobals()
  server.resetHandlers()
})
afterAll(() => {
  server.close()
})

const makeStore = () =>
  createStore({
    reducer: combineReducers({ [api.reducerPath]: api.reducer, session: sessionSlice.reducer }),
    api,
    baseUrl: 'http://api.test',
    devTools: false,
  })

const signedInStore = () => {
  const store = makeStore()
  store.dispatch(sessionStarted({ accessToken: 'token-1' }))
  return store
}

const signedInResponse = (accessToken: string) =>
  HttpResponse.json({ accessToken, accessTokenExpiresAt: '2026-01-01T00:15:00Z' })

describe('api', () => {
  it('is the single slice under the api key with the generated endpoint', () => {
    expect(api.reducerPath).toBe('api')
    expect(api.endpoints.getAbout).toBeDefined()
  })

  it('loads the about data through a store from core', async () => {
    server.use(
      http.get('http://api.test/api/v1/about', () =>
        HttpResponse.json({ name: 'Watt-Wise API', version: '1.2.3' }),
      ),
    )
    const store = makeStore()

    const result = await store.dispatch(api.endpoints.getAbout.initiate())

    expect(result.data).toEqual({ name: 'Watt-Wise API', version: '1.2.3' })
  })

  describe('session wiring', () => {
    it('sends the generated refreshSession endpoint through the shared refresh', async () => {
      const lockNames: string[] = []
      vi.stubGlobal('navigator', {
        locks: {
          request: (name: string, callback: () => Promise<unknown>) => {
            lockNames.push(name)
            return callback()
          },
        },
      })
      let requests = 0
      server.use(
        http.post('http://api.test/api/v1/auth/refresh', () => {
          requests += 1
          return signedInResponse('refreshed')
        }),
      )
      const store = signedInStore()

      const result = await store.dispatch(api.endpoints.refreshSession.initiate())

      expect(result.data).toEqual({
        accessToken: 'refreshed',
        accessTokenExpiresAt: '2026-01-01T00:15:00Z',
      })
      expect(requests).toBe(1)
      expect(lockNames).toEqual(['wattwise-refresh'])
      expect(store.getState().session).toMatchObject({
        status: 'signedIn',
        accessToken: 'refreshed',
      })
    })

    it('fails the refreshSession endpoint and ends the session when the cookie is rejected', async () => {
      server.use(
        http.post(
          'http://api.test/api/v1/auth/refresh',
          () => new HttpResponse(null, { status: 401 }),
        ),
      )
      const store = signedInStore()

      const result = await store.dispatch(api.endpoints.refreshSession.initiate())

      expect(result).toMatchObject({ error: expect.anything() as unknown })
      expect(store.getState().session.status).toBe('signedOut')
    })

    it('stores the access token a sign-in returns', async () => {
      server.use(http.post('http://api.test/api/v1/auth/sign-in', () => signedInResponse('abc')))
      const store = makeStore()

      await store.dispatch(
        api.endpoints.signIn.initiate({ body: { email: 'a@b.test', password: 'x' } }),
      )

      expect(store.getState().session).toMatchObject({ status: 'signedIn', accessToken: 'abc' })
    })

    it('leaves the session alone when sign-in fails', async () => {
      server.use(
        http.post(
          'http://api.test/api/v1/auth/sign-in',
          () => new HttpResponse(null, { status: 401 }),
        ),
      )
      const store = makeStore()

      await store.dispatch(
        api.endpoints.signIn.initiate({ body: { email: 'a@b.test', password: 'x' } }),
      )

      expect(store.getState().session.accessToken).toBeNull()
    })

    it('replaces the access token after a password change', async () => {
      server.use(
        http.post('http://api.test/api/v1/auth/change-password', () => signedInResponse('new')),
      )
      const store = signedInStore()

      await store.dispatch(
        api.endpoints.changePassword.initiate({
          body: { currentPassword: 'x', newPassword: 'y' },
        }),
      )

      expect(store.getState().session.accessToken).toBe('new')
    })

    it('ends the session and clears the cache on sign-out', async () => {
      server.use(
        http.get('http://api.test/api/v1/about', () =>
          HttpResponse.json({ name: 'a', version: '1' }),
        ),
        http.post(
          'http://api.test/api/v1/auth/sign-out',
          () => new HttpResponse(null, { status: 204 }),
        ),
      )
      const store = signedInStore()
      await store.dispatch(api.endpoints.getAbout.initiate())

      await store.dispatch(api.endpoints.signOut.initiate())

      expect(store.getState().session).toMatchObject({ status: 'signedOut', accessToken: null })
      expect(Object.keys(store.getState().api.queries)).toEqual([])
    })

    it('ends the session on sign-out even when the request fails', async () => {
      server.use(http.post('http://api.test/api/v1/auth/sign-out', () => HttpResponse.error()))
      const store = signedInStore()

      await store.dispatch(api.endpoints.signOut.initiate())

      expect(store.getState().session.status).toBe('signedOut')
    })

    it('ends the session when signing out everywhere succeeds', async () => {
      server.use(
        http.post(
          'http://api.test/api/v1/auth/sign-out-everywhere',
          () => new HttpResponse(null, { status: 204 }),
        ),
      )
      const store = signedInStore()

      await store.dispatch(api.endpoints.signOutEverywhere.initiate())

      expect(store.getState().session.status).toBe('signedOut')
    })

    it('ends the session when a password reset succeeds', async () => {
      server.use(
        http.post(
          'http://api.test/api/v1/auth/reset-password',
          () => new HttpResponse(null, { status: 204 }),
        ),
      )
      const store = signedInStore()

      await store.dispatch(
        api.endpoints.resetPassword.initiate({ body: { id: 'a', token: 't', newPassword: 'x' } }),
      )

      expect(store.getState().session).toMatchObject({ status: 'signedOut', accessToken: null })
    })

    it('keeps the session when a password reset fails', async () => {
      server.use(
        http.post(
          'http://api.test/api/v1/auth/reset-password',
          () => new HttpResponse(null, { status: 400 }),
        ),
      )
      const store = signedInStore()

      await store.dispatch(
        api.endpoints.resetPassword.initiate({ body: { id: 'a', token: 't', newPassword: 'x' } }),
      )

      expect(store.getState().session).toMatchObject({ status: 'signedIn', accessToken: 'token-1' })
    })

    it('keeps the session when signing out everywhere fails', async () => {
      server.use(
        http.post(
          'http://api.test/api/v1/auth/sign-out-everywhere',
          () => new HttpResponse(null, { status: 500 }),
        ),
      )
      const store = signedInStore()

      await store.dispatch(api.endpoints.signOutEverywhere.initiate())

      expect(store.getState().session).toMatchObject({ status: 'signedIn', accessToken: 'token-1' })
    })
  })
  describe('consumption objects', () => {
    const objectsUrl = 'http://api.test/api/v1/consumption-objects'
    const listAnswers = (answers: unknown[][]) => {
      let requests = 0
      server.use(
        http.get(objectsUrl, () => {
          const answer = answers[Math.min(requests, answers.length - 1)]
          requests += 1
          return HttpResponse.json(answer)
        }),
      )
      return () => requests
    }
    const first = { id: 'a', name: 'Namas', permittedPowerKw: null }
    const second = { id: 'b', name: 'Garažas', permittedPowerKw: 7.5 }

    it('refetches the list after a create', async () => {
      const requests = listAnswers([[first], [first, second]])
      server.use(http.post(objectsUrl, () => HttpResponse.json(second, { status: 201 })))
      const store = signedInStore()
      const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
      await subscription

      await store.dispatch(
        api.endpoints.createConsumptionObject.initiate({
          body: { name: 'Garažas', permittedPowerKw: 7.5 },
        }),
      )

      await vi.waitFor(() => {
        expect(api.endpoints.listConsumptionObjects.select()(store.getState()).data).toEqual([
          first,
          second,
        ])
      })
      expect(requests()).toBe(2)
      subscription.unsubscribe()
    })

    it('refetches the list after an update', async () => {
      const requests = listAnswers([[first], [{ ...first, name: 'Naujas' }]])
      server.use(http.put(`${objectsUrl}/a`, () => HttpResponse.json({ ...first, name: 'Naujas' })))
      const store = signedInStore()
      const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
      await subscription

      await store.dispatch(
        api.endpoints.updateConsumptionObject.initiate({
          id: 'a',
          body: { name: 'Naujas', permittedPowerKw: null },
        }),
      )

      await vi.waitFor(() => {
        expect(api.endpoints.listConsumptionObjects.select()(store.getState()).data).toEqual([
          { ...first, name: 'Naujas' },
        ])
      })
      expect(requests()).toBe(2)
      subscription.unsubscribe()
    })

    it('refetches the list after a delete', async () => {
      const requests = listAnswers([[first], []])
      server.use(http.delete(`${objectsUrl}/a`, () => new HttpResponse(null, { status: 204 })))
      const store = signedInStore()
      const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
      await subscription

      await store.dispatch(api.endpoints.deleteConsumptionObject.initiate({ id: 'a' }))

      await vi.waitFor(() => {
        expect(api.endpoints.listConsumptionObjects.select()(store.getState()).data).toEqual([])
      })
      expect(requests()).toBe(2)
      subscription.unsubscribe()
    })

    // The pages rely on this: a 404 or a failure of a write still reads the list again, which is
    // how a page learns that the object is gone.
    it.each([404, 500])('refetches the list after an update that answers %i', async (status) => {
      const requests = listAnswers([[first], []])
      server.use(http.put(`${objectsUrl}/a`, () => new HttpResponse(null, { status })))
      const store = signedInStore()
      const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
      await subscription

      await store.dispatch(
        api.endpoints.updateConsumptionObject.initiate({
          id: 'a',
          body: { name: 'Naujas', permittedPowerKw: null },
        }),
      )

      await vi.waitFor(() => {
        expect(api.endpoints.listConsumptionObjects.select()(store.getState()).data).toEqual([])
      })
      expect(requests()).toBe(2)
      subscription.unsubscribe()
    })

    it.each([404, 500])('refetches the list after a delete that answers %i', async (status) => {
      const requests = listAnswers([[first], []])
      server.use(http.delete(`${objectsUrl}/a`, () => new HttpResponse(null, { status })))
      const store = signedInStore()
      const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
      await subscription

      await store.dispatch(api.endpoints.deleteConsumptionObject.initiate({ id: 'a' }))

      await vi.waitFor(() => {
        expect(api.endpoints.listConsumptionObjects.select()(store.getState()).data).toEqual([])
      })
      expect(requests()).toBe(2)
      subscription.unsubscribe()
    })

    describe('imports', () => {
      const importArg = (dryRun: boolean) => ({
        id: 'a',
        importReadingsRequest: {
          series: [],
          permittedPowerKw: 11,
          conflictPolicy: 'overwrite' as const,
          dryRun,
        },
      })
      const importAnswer = (dryRun: boolean) => ({
        dryRun,
        newReadings: 0,
        identicalReadings: 0,
        differingReadings: 0,
        differingManualReadings: 0,
        writtenReadings: 0,
        samples: [],
        permittedPowerChange: { fromKw: null, toKw: 11 },
      })
      // A pause long enough for a refetch the rule would wrongly cause to have started.
      const pause = () => new Promise((resolve) => setTimeout(resolve, 100))

      it('refetches the list after a committed import: it may have changed the permitted power', async () => {
        const requests = listAnswers([[first], [{ ...first, permittedPowerKw: 11 }]])
        server.use(
          http.post(`${objectsUrl}/a/imports`, () => HttpResponse.json(importAnswer(false))),
        )
        const store = signedInStore()
        const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
        await subscription

        await store.dispatch(api.endpoints.importConsumptionReadings.initiate(importArg(false)))

        await vi.waitFor(() => {
          expect(api.endpoints.listConsumptionObjects.select()(store.getState()).data).toEqual([
            { ...first, permittedPowerKw: 11 },
          ])
        })
        expect(requests()).toBe(2)
        subscription.unsubscribe()
      })

      it('leaves the list alone after a dry run', async () => {
        const requests = listAnswers([[first], [second]])
        server.use(
          http.post(`${objectsUrl}/a/imports`, () => HttpResponse.json(importAnswer(true))),
        )
        const store = signedInStore()
        const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
        await subscription

        await store.dispatch(api.endpoints.importConsumptionReadings.initiate(importArg(true)))
        await pause()

        expect(requests()).toBe(1)
        expect(api.endpoints.listConsumptionObjects.select()(store.getState()).data).toEqual([
          first,
        ])
        subscription.unsubscribe()
      })

      it.each([404, 500])(
        'leaves the list alone after a committed import that answers %i',
        async (status) => {
          const requests = listAnswers([[first], [second]])
          server.use(http.post(`${objectsUrl}/a/imports`, () => new HttpResponse(null, { status })))
          const store = signedInStore()
          const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
          await subscription

          await store.dispatch(api.endpoints.importConsumptionReadings.initiate(importArg(false)))
          await pause()

          expect(requests()).toBe(1)
          subscription.unsubscribe()
        },
      )

      it('leaves the list alone after a dry run that answers 500', async () => {
        const requests = listAnswers([[first], [second]])
        server.use(
          http.post(`${objectsUrl}/a/imports`, () => new HttpResponse(null, { status: 500 })),
        )
        const store = signedInStore()
        const subscription = store.dispatch(api.endpoints.listConsumptionObjects.initiate())
        await subscription

        await store.dispatch(api.endpoints.importConsumptionReadings.initiate(importArg(true)))
        await pause()

        expect(requests()).toBe(1)
        subscription.unsubscribe()
      })
    })
  })

  describe('readings', () => {
    const objectsUrl = 'http://api.test/api/v1/consumption-objects'
    const readingsUrl = (id: string) => `${objectsUrl}/${id}/readings`
    const page = {
      readings: [],
      nextCursor: null,
      totalReadings: 0,
      firstStartUtc: null,
      lastStartUtc: null,
    }
    const listArg = (id: string) => ({
      id,
      energyType: 'P+' as const,
      from: '2025-10-26',
      to: '2025-10-26',
    })
    // Counts the list requests of each object.
    const countLists = () => {
      const urls: string[] = []
      server.use(
        http.get(`${objectsUrl}/:id/readings`, ({ request }) => {
          urls.push(request.url)
          return HttpResponse.json(page)
        }),
      )
      return urls
    }
    const pause = () => new Promise((resolve) => setTimeout(resolve, 100))
    const writes = {
      add: (store: ReturnType<typeof makeStore>) =>
        store.dispatch(
          api.endpoints.addConsumptionReading.initiate({
            id: 'a',
            addReadingRequest: {
              energyType: 'P+',
              startUtc: '2025-10-26T01:00:00Z',
              resolutionMinutes: 60,
              kwh: 1,
              conflictPolicy: 'overwrite',
            },
          }),
        ),
      edit: (store: ReturnType<typeof makeStore>) =>
        store.dispatch(
          api.endpoints.editConsumptionReading.initiate({
            id: 'a',
            editReadingRequest: { energyType: 'P+', startUtc: '2025-10-26T01:00:00Z', kwh: 2 },
          }),
        ),
      delete: (store: ReturnType<typeof makeStore>) =>
        store.dispatch(
          api.endpoints.deleteConsumptionReading.initiate({
            id: 'a',
            energyType: 'P+',
            startUtc: '2025-10-26T01:00:00Z',
          }),
        ),
      deleteRange: (store: ReturnType<typeof makeStore>) =>
        store.dispatch(
          api.endpoints.deleteConsumptionReadingRange.initiate({
            id: 'a',
            energyType: 'P+',
            from: '2025-10-26',
            to: '2025-10-26',
          }),
        ),
    }
    const successes = {
      add: () =>
        http.post(readingsUrl('a'), () =>
          HttpResponse.json({ outcome: 'added', reading: null }, { status: 201 }),
        ),
      edit: () =>
        http.put(readingsUrl('a'), () =>
          HttpResponse.json({
            startUtc: '2025-10-26T01:00:00+00:00',
            resolutionMinutes: 60,
            kwh: 2,
            source: 'manual',
            quality: 'measured',
          }),
        ),
      delete: () => http.delete(readingsUrl('a'), () => new HttpResponse(null, { status: 204 })),
      deleteRange: () =>
        http.delete(`${readingsUrl('a')}/range`, () => HttpResponse.json({ deletedReadings: 3 })),
    }
    const failures = {
      add: (status: number) =>
        http.post(readingsUrl('a'), () => new HttpResponse(null, { status })),
      edit: (status: number) =>
        http.put(readingsUrl('a'), () => new HttpResponse(null, { status })),
      delete: (status: number) =>
        http.delete(readingsUrl('a'), () => new HttpResponse(null, { status })),
      deleteRange: (status: number) =>
        http.delete(`${readingsUrl('a')}/range`, () => new HttpResponse(null, { status })),
    }

    it('sends the energy type of a list request as P%2B', async () => {
      const urls = countLists()
      const store = signedInStore()

      await store.dispatch(api.endpoints.listConsumptionReadings.initiate(listArg('a')))

      expect(urls).toEqual([`${readingsUrl('a')}?energyType=P%2B&from=2025-10-26&to=2025-10-26`])
    })

    it.each(Object.keys(writes) as (keyof typeof writes)[])(
      'refetches the readings after a successful %s',
      async (name) => {
        const urls = countLists()
        server.use(successes[name]())
        const store = signedInStore()
        const subscription = store.dispatch(
          api.endpoints.listConsumptionReadings.initiate(listArg('a')),
        )
        await subscription

        await writes[name](store)

        await vi.waitFor(() => {
          expect(urls).toHaveLength(2)
        })
        subscription.unsubscribe()
      },
    )

    it.each(
      (Object.keys(writes) as (keyof typeof writes)[]).flatMap((name) =>
        [404, 500].map((status) => [name, status] as const),
      ),
    )('leaves the readings alone after a %s that answers %i', async (name, status) => {
      const urls = countLists()
      server.use(failures[name](status))
      const store = signedInStore()
      const subscription = store.dispatch(
        api.endpoints.listConsumptionReadings.initiate(listArg('a')),
      )
      await subscription

      await writes[name](store)
      await pause()

      expect(urls).toHaveLength(1)
      subscription.unsubscribe()
    })

    it('leaves the readings of another object alone after a write', async () => {
      const urls = countLists()
      server.use(successes.edit())
      const store = signedInStore()
      const subscription = store.dispatch(
        api.endpoints.listConsumptionReadings.initiate(listArg('b')),
      )
      await subscription

      await writes.edit(store)
      await pause()

      expect(urls).toHaveLength(1)
      subscription.unsubscribe()
    })

    describe('after an import', () => {
      const importArg = (dryRun: boolean) => ({
        id: 'a',
        importReadingsRequest: {
          series: [],
          permittedPowerKw: null,
          conflictPolicy: 'overwrite' as const,
          dryRun,
        },
      })
      const importAnswer = (dryRun: boolean) => ({
        dryRun,
        newReadings: 0,
        identicalReadings: 0,
        differingReadings: 0,
        differingManualReadings: 0,
        writtenReadings: 0,
        samples: [],
        permittedPowerChange: null,
      })

      it('refetches the readings after a committed import', async () => {
        const urls = countLists()
        server.use(
          http.post(`${objectsUrl}/a/imports`, () => HttpResponse.json(importAnswer(false))),
        )
        const store = signedInStore()
        const subscription = store.dispatch(
          api.endpoints.listConsumptionReadings.initiate(listArg('a')),
        )
        await subscription

        await store.dispatch(api.endpoints.importConsumptionReadings.initiate(importArg(false)))

        await vi.waitFor(() => {
          expect(urls).toHaveLength(2)
        })
        subscription.unsubscribe()
      })

      it('leaves the readings alone after a dry run', async () => {
        const urls = countLists()
        server.use(
          http.post(`${objectsUrl}/a/imports`, () => HttpResponse.json(importAnswer(true))),
        )
        const store = signedInStore()
        const subscription = store.dispatch(
          api.endpoints.listConsumptionReadings.initiate(listArg('a')),
        )
        await subscription

        await store.dispatch(api.endpoints.importConsumptionReadings.initiate(importArg(true)))
        await pause()

        expect(urls).toHaveLength(1)
        subscription.unsubscribe()
      })

      it('leaves the readings alone after a committed import that fails', async () => {
        const urls = countLists()
        server.use(
          http.post(`${objectsUrl}/a/imports`, () => new HttpResponse(null, { status: 500 })),
        )
        const store = signedInStore()
        const subscription = store.dispatch(
          api.endpoints.listConsumptionReadings.initiate(listArg('a')),
        )
        await subscription

        await store.dispatch(api.endpoints.importConsumptionReadings.initiate(importArg(false)))
        await pause()

        expect(urls).toHaveLength(1)
        subscription.unsubscribe()
      })
    })
  })

  describe('retry-after on errors', () => {
    const signInArg = { body: { email: 'a@b.test', password: 'x' } }
    const lockedOut = (retryAfter?: string) =>
      HttpResponse.json(
        { status: 423, code: 'Accounts.LockedOut' },
        { status: 423, headers: retryAfter === undefined ? {} : { 'Retry-After': retryAfter } },
      )

    it('adds the seconds of Retry-After to a failed sign-in and keeps status and data', async () => {
      server.use(http.post('http://api.test/api/v1/auth/sign-in', () => lockedOut('120')))

      const result = await makeStore().dispatch(api.endpoints.signIn.initiate(signInArg))

      expect(result.error).toEqual({
        status: 423,
        data: { status: 423, code: 'Accounts.LockedOut' },
        retryAfterSeconds: 120,
      })
    })

    it('adds the seconds of Retry-After to a failed password change', async () => {
      server.use(http.post('http://api.test/api/v1/auth/change-password', () => lockedOut('30')))

      const result = await signedInStore().dispatch(
        api.endpoints.changePassword.initiate({
          body: { currentPassword: 'x', newPassword: 'y' },
        }),
      )

      expect(result.error).toMatchObject({ status: 423, retryAfterSeconds: 30 })
    })

    it.each([[undefined], ['soon'], ['1.5'], ['-3'], ['']])(
      'ignores the Retry-After value %j',
      async (value) => {
        server.use(http.post('http://api.test/api/v1/auth/sign-in', () => lockedOut(value)))

        const result = await makeStore().dispatch(api.endpoints.signIn.initiate(signInArg))

        expect(result.error).toEqual({
          status: 423,
          data: { status: 423, code: 'Accounts.LockedOut' },
        })
      },
    )
  })

  describe('sessions', () => {
    const list = [
      {
        id: 'a',
        deviceLabel: 'Phone',
        signedInAt: '2026-01-01T00:00:00Z',
        lastUsedAt: '2026-01-01T00:00:00Z',
        current: true,
      },
      {
        id: 'b',
        deviceLabel: 'Laptop',
        signedInAt: '2026-01-01T00:00:00Z',
        lastUsedAt: '2026-01-01T00:00:00Z',
        current: false,
      },
    ]

    const useSessions = (store: ReturnType<typeof makeStore>, counter: { gets: number }) => {
      server.use(
        http.get('http://api.test/api/v1/auth/sessions', () => {
          counter.gets += 1
          return HttpResponse.json(list)
        }),
      )
      return store.dispatch(api.endpoints.listSessions.initiate())
    }

    it('refetches the list after ending another session', async () => {
      const counter = { gets: 0 }
      const store = signedInStore()
      const subscription = useSessions(store, counter)
      await subscription
      server.use(
        http.delete(
          'http://api.test/api/v1/auth/sessions/b',
          () => new HttpResponse(null, { status: 204 }),
        ),
      )

      await store.dispatch(api.endpoints.endSession.initiate({ id: 'b' }))

      await vi.waitFor(() => {
        expect(counter.gets).toBe(2)
      })
      expect(store.getState().session.status).toBe('signedIn')
      subscription.unsubscribe()
    })

    it('ends the session and clears the cache when the current one is ended', async () => {
      const counter = { gets: 0 }
      const store = signedInStore()
      const subscription = useSessions(store, counter)
      await subscription
      server.use(
        http.delete(
          'http://api.test/api/v1/auth/sessions/a',
          () => new HttpResponse(null, { status: 204 }),
        ),
      )

      await store.dispatch(api.endpoints.endSession.initiate({ id: 'a' }))

      expect(store.getState().session).toMatchObject({ status: 'signedOut', accessToken: null })
      expect(Object.keys(store.getState().api.queries)).toEqual([])
      expect(counter.gets).toBe(1)
      subscription.unsubscribe()
    })

    it('keeps the session and the list when ending a session fails', async () => {
      const counter = { gets: 0 }
      const store = signedInStore()
      const subscription = useSessions(store, counter)
      await subscription
      server.use(
        http.delete(
          'http://api.test/api/v1/auth/sessions/a',
          () => new HttpResponse(null, { status: 500 }),
        ),
      )

      await store.dispatch(api.endpoints.endSession.initiate({ id: 'a' }))

      expect(store.getState().session.status).toBe('signedIn')
      expect(counter.gets).toBe(1)
      subscription.unsubscribe()
    })

    it('waits for a deferred answer before ending the session', async () => {
      const counter = { gets: 0 }
      const store = signedInStore()
      const subscription = useSessions(store, counter)
      await subscription
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      server.use(
        http.delete('http://api.test/api/v1/auth/sessions/a', async () => {
          await gate
          return new HttpResponse(null, { status: 204 })
        }),
      )

      const pending = store.dispatch(api.endpoints.endSession.initiate({ id: 'a' }))
      await vi.waitFor(() => {
        expect(store.getState().api.mutations).not.toEqual({})
      })
      expect(store.getState().session.status).toBe('signedIn')

      release()
      await pending

      expect(store.getState().session.status).toBe('signedOut')
      subscription.unsubscribe()
    })
  })

  describe('late answers', () => {
    const gated = (method: 'post' | 'delete', path: string, body: () => Response) => {
      let release: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      server.use(
        http[method](`http://api.test/api/v1/auth${path}`, async () => {
          await gate
          return body()
        }),
      )
      return release
    }
    const started = async (store: ReturnType<typeof makeStore>) =>
      vi.waitFor(() => {
        expect(store.getState().api.mutations).not.toEqual({})
      })

    it('does not sign the user back in when a password change answers after a sign-out', async () => {
      const release = gated('post', '/change-password', () => signedInResponse('late'))
      const store = signedInStore()
      const pending = store.dispatch(
        api.endpoints.changePassword.initiate({ body: { currentPassword: 'x', newPassword: 'y' } }),
      )
      await started(store)
      store.dispatch(sessionEnded())

      release()
      await pending

      expect(store.getState().session).toMatchObject({ status: 'signedOut', accessToken: null })
    })

    it('does not sign the user in when a sign-in answers after a sign-out', async () => {
      const release = gated('post', '/sign-in', () => signedInResponse('late'))
      const store = makeStore()
      store.dispatch(sessionEnded())
      const revisionBefore = store.getState().session.revision
      const pending = store.dispatch(
        api.endpoints.signIn.initiate({ body: { email: 'a@b.test', password: 'x' } }),
      )
      await started(store)
      store.dispatch(sessionEnded())
      expect(store.getState().session.revision).not.toBe(revisionBefore)

      release()
      await pending

      expect(store.getState().session).toMatchObject({ status: 'signedOut', accessToken: null })
    })

    it('does not replace a newer sign-in when a password change answers late', async () => {
      const release = gated('post', '/change-password', () => signedInResponse('late'))
      const store = signedInStore()
      const pending = store.dispatch(
        api.endpoints.changePassword.initiate({ body: { currentPassword: 'x', newPassword: 'y' } }),
      )
      await started(store)
      store.dispatch(sessionStarted({ accessToken: 'newer' }))

      release()
      await pending

      expect(store.getState().session.accessToken).toBe('newer')
    })

    it('keeps a new sign-in when ending the old current session answers late', async () => {
      const store = signedInStore()
      server.use(
        http.get('http://api.test/api/v1/auth/sessions', () =>
          HttpResponse.json([
            {
              id: 'a',
              deviceLabel: 'Phone',
              signedInAt: '2026-01-01T00:00:00Z',
              lastUsedAt: '2026-01-01T00:00:00Z',
              current: true,
            },
          ]),
        ),
      )
      const subscription = store.dispatch(api.endpoints.listSessions.initiate())
      await subscription
      const release = gated('delete', '/sessions/a', () => new HttpResponse(null, { status: 204 }))
      const pending = store.dispatch(api.endpoints.endSession.initiate({ id: 'a' }))
      await started(store)
      store.dispatch(sessionEnded())
      store.dispatch(sessionStarted({ accessToken: 'new-session' }))

      release()
      await pending

      expect(store.getState().session).toMatchObject({
        status: 'signedIn',
        accessToken: 'new-session',
      })
      subscription.unsubscribe()
    })

    it('keeps a newer session when signing out everywhere answers late', async () => {
      const release = gated(
        'post',
        '/sign-out-everywhere',
        () => new HttpResponse(null, { status: 204 }),
      )
      const store = signedInStore()
      const pending = store.dispatch(api.endpoints.signOutEverywhere.initiate())
      await started(store)
      store.dispatch(sessionStarted({ accessToken: 'newer' }))

      release()
      await pending

      expect(store.getState().session).toMatchObject({ status: 'signedIn', accessToken: 'newer' })
    })
  })
})
