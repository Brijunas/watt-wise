import type { Page } from '@playwright/test'
import { paths } from '../../src/config/routes.ts'
import readEnv from './read-env.ts'
import { tAuth } from './texts.ts'

/** Signs the e2e user in through the real sign-in page and waits until it leaves it. */
const signIn = async (page: Page) => {
  await page.goto(paths.signIn)
  await page
    .getByRole('textbox', { name: tAuth('fields.email'), exact: true })
    .fill(readEnv('E2E_USER_EMAIL'))
  await page
    .getByLabel(tAuth('fields.password'), { exact: true })
    .fill(readEnv('E2E_USER_PASSWORD'))
  await page.getByRole('button', { name: tAuth('signIn.submit'), exact: true }).click()
  await page.waitForURL((url) => url.pathname !== paths.signIn, { timeout: 30_000 })
}

export default signIn
