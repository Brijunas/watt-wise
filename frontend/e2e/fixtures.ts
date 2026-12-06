import { test as base } from '@playwright/test'
import type { Page } from '@playwright/test'
import type { ConsumptionObjectResponse } from '@wattwise/api-client'
import createApi from './helpers/create-api.ts'
import type { Api } from './helpers/create-api.ts'
import readEnv from './helpers/read-env.ts'
import signIn from './helpers/sign-in.ts'

export { expect } from '@playwright/test'

interface TestFixtures {
  /** A consumption object made for this test, deleted afterwards even when the test fails. */
  object: ConsumptionObjectResponse
}

interface WorkerFixtures {
  api: Api
  /** One signed-in page for the whole worker. */
  workerPage: Page
}

// The second argument of a fixture is called `run`, not `use`: ESLint's React rules take `use` for
// a hook.
export const test = base.extend<TestFixtures, WorkerFixtures>({
  api: [
    async ({ playwright }, run) => {
      const context = await playwright.request.newContext({ baseURL: readEnv('API_BASE_URL') })
      const api = createApi(context, readEnv('E2E_USER_EMAIL'), readEnv('E2E_USER_PASSWORD'))
      await api.sweep()
      await run(api)
      await api.close()
    },
    { scope: 'worker' },
  ],

  // The browser signs in once, through the real page, and every test reuses the page: refresh
  // tokens are single-use with reuse detection, so a saved session shared by several contexts would
  // end them all. A context made by hand takes its options from here, not from the config's `use`.
  workerPage: [
    async ({ browser }, run) => {
      const context = await browser.newContext({ baseURL: readEnv('APP_URL'), locale: 'en-US' })
      const page = await context.newPage()
      await signIn(page)
      await run(page)
      await context.close()
    },
    { scope: 'worker' },
  ],

  // The tests use the worker's page; a failed test leaves a screenshot of it.
  page: async ({ workerPage }, run, testInfo) => {
    await run(workerPage)
    if (testInfo.status !== testInfo.expectedStatus) {
      await testInfo.attach('page', {
        body: await workerPage.screenshot(),
        contentType: 'image/png',
      })
    }
  },

  object: async ({ api }, run) => {
    const created = await api.createObject()
    await run(created)
    await api.deleteObject(created.id)
  },
})
