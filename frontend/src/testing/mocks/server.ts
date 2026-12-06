import { setupServer } from 'msw/node'
import { aboutHandlers } from './handlers/about'
import { authHandlers } from './handlers/auth'
import { consumptionObjectsHandlers } from './handlers/consumption-objects'
import { consumptionReadingsHandlers } from './handlers/consumption-readings'

export const server = setupServer(
  ...aboutHandlers,
  ...authHandlers,
  ...consumptionObjectsHandlers,
  ...consumptionReadingsHandlers,
)
