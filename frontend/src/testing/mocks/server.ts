import { setupServer } from 'msw/node'
import { aboutHandlers } from './handlers/about'
import { authHandlers } from './handlers/auth'
import { consumptionObjectsHandlers } from './handlers/consumption-objects'

export const server = setupServer(...aboutHandlers, ...authHandlers, ...consumptionObjectsHandlers)
