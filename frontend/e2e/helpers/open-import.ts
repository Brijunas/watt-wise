import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { paths } from '../../src/config/routes.ts'
import signIn from './sign-in.ts'
import { t, tAuth } from './texts.ts'

/**
 * Opens an object's import screen. The page is shared by the whole run and a full load restores the
 * session from the refresh cookie, so one lost rotation would leave it signed out: when the app
 * lands on the sign-in page, this signs in again through the form and goes back.
 */
const openImport = async (page: Page, objectId: string) => {
  const heading = page.getByRole('heading', { name: t('import.title'), level: 1 })
  const signInButton = page.getByRole('button', { name: tAuth('signIn.submit'), exact: true })
  await page.goto(paths.consumptionImport(objectId))
  await expect(heading.or(signInButton)).toBeVisible()
  if (await signInButton.isVisible()) {
    await signIn(page)
    await page.goto(paths.consumptionImport(objectId))
  }
  await expect(
    heading,
    'The import page did not open: the shared page may be signed out',
  ).toBeVisible()
}

export default openImport
