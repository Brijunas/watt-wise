import { cleanup, configure, getConfig } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './mocks/server'

// `renderRoutesAt` raises the async timeout for every test that calls it; this restores Testing Library's default (1000 ms) so no other test sees it.
const defaultAsyncUtilTimeout = getConfig().asyncUtilTimeout

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})
afterEach(() => {
  cleanup()
  configure({ asyncUtilTimeout: defaultAsyncUtilTimeout })
  if (typeof window !== 'undefined') window.localStorage.clear()
  server.resetHandlers()
})
afterAll(() => {
  server.close()
})
