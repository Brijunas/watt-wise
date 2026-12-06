import createTranslator from './create-translator.ts'

/** The consumption feature's English texts. */
export const t = createTranslator(
  new URL('../../src/features/consumption/locales/en.json', import.meta.url),
)

/** The shared sign-in texts (`@wattwise/i18n`, namespace `auth`). */
export const tAuth = createTranslator(
  new URL('../../../packages/i18n/src/locales/en/auth.json', import.meta.url),
)
