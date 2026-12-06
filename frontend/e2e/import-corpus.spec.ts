import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
import type { ConsumptionObjectResponse } from '@wattwise/api-client'
import { paths } from '../src/config/routes.ts'
import corpus from '../src/features/consumption/fixtures/eso/corpus.ts'
import type {
  FailedExpect,
  ParsedExpect,
  QuestionsExpect,
} from '../src/features/consumption/fixtures/eso/corpus.ts'
import parseEsoFile from '../src/features/consumption/parser/parse-eso-file.ts'
import type { EsoParseResult } from '../src/features/consumption/parser/types.ts'
import { expect, test } from './fixtures.ts'
import { initialPermittedPowerKw } from './helpers/create-api.ts'
import type { Api } from './helpers/create-api.ts'
import expectErrorGroups from './helpers/expect-error-groups.ts'
import expectParsed from './helpers/expect-parsed.ts'
import { expectNothingStored, expectStored } from './helpers/expect-stored.ts'
import openImport from './helpers/open-import.ts'
import predictsRemovalDialog from './helpers/predicts-removal-dialog.ts'
import { t } from './helpers/texts.ts'

// Every entry of the parser's corpus manifest goes through the real import screen on the Development
// stack, and the Api is read back. A new file and its entry in `corpus.ts` add a case here with no
// other change. The expected series is the parser's own result in Node (the same code the browser's
// worker runs), checked against the manifest first, so what this suite adds is the round trip:
// browser, Api, database, Api.

const fixtureFolder = fileURLToPath(
  new URL('../src/features/consumption/fixtures/eso/', import.meta.url),
)
const redirectTimeout = 30_000

interface Run {
  page: Page
  api: Api
  object: ConsumptionObjectResponse
}

type Answer = 'later' | 'earlier'
const answers: Answer[] = ['later', 'earlier']

const readFixture = (file: string) => {
  const buffer = readFileSync(path.join(fixtureFolder, file))
  return { buffer, bytes: new Uint8Array(buffer), name: path.basename(file) }
}

const expectStatus = <S extends EsoParseResult['status']>(result: EsoParseResult, status: S) => {
  if (result.status !== status) {
    throw new Error(`The parser answered "${result.status}", the manifest says "${status}"`)
  }
  return result as Extract<EsoParseResult, { status: S }>
}

// Opens the object's import screen and hands the file to the page's file input.
const upload = async ({ page, object }: Run, file: ReturnType<typeof readFixture>) => {
  await openImport(page, object.id)
  await page.getByLabel(t('import.fileInput')).setInputFiles({
    name: file.name,
    mimeType: file.name.endsWith('.zip') ? 'application/zip' : 'text/csv',
    buffer: file.buffer,
  })
}

// From the moment the file is read and every question is answered: the removal notice when the file
// holds data the import leaves out, then the redirect to the object's page with its notice, and the
// stored readings equal to the file's.
const finishImport = async (run: Run, parsed: Extract<EsoParseResult, { status: 'parsed' }>) => {
  const { page, api, object } = run
  const removalPredicted = predictsRemovalDialog(parsed.summary.removed)
  if (removalPredicted) {
    const dialog = page.getByRole('dialog', { name: t('import.removal.title') })
    await expect(dialog).toBeVisible()
    await expectNothingStored(api, object.id)
    await dialog.getByRole('button', { name: t('import.removal.continue'), exact: true }).click()
  }
  await expect(page).toHaveURL(paths.consumptionObject(object.id), { timeout: redirectTimeout })
  // With no dialog predicted there is no assertion for its absence: an unpredicted one would block
  // this redirect.
  const count = parsed.payload.series.reduce(
    (sum, { values }) => sum + values.filter((value) => value !== null).length,
    0,
  )
  await expect(page.getByText(t('imported', { count }), { exact: true })).toBeVisible()

  await expectStored(api, object.id, parsed.payload)
  // A file without a permitted power leaves the object's alone.
  expect((await api.getObject(object.id)).permittedPowerKw).toBe(
    parsed.payload.permittedPowerKw ?? initialPermittedPowerKw,
  )
}

const runFailed = async (run: Run, file: string, expected: FailedExpect) => {
  const fixture = readFixture(file)
  const result = expectStatus(parseEsoFile(fixture.bytes), 'failed')
  expect(result.errors).toEqual(expected.errors)

  await upload(run, fixture)
  const heading = run.page.getByRole('heading', { name: t('import.error.fileTitle') })
  await expect(heading).toBeVisible()
  await expect(heading).toBeFocused()
  await expectErrorGroups(run.page, expected.errors)
  await expectNothingStored(run.api, run.object.id)
  // The API calls took time: the focus must not have moved off the error.
  await expect(heading).toBeFocused()
}

const runParsed = async (run: Run, file: string, expected: ParsedExpect) => {
  const fixture = readFixture(file)
  const parsed = expectParsed(parseEsoFile(fixture.bytes), expected)

  await upload(run, fixture)
  await finishImport(run, parsed)
}

const runQuestions = async (run: Run, file: string, expected: QuestionsExpect, answer: Answer) => {
  const fixture = readFixture(file)
  const asked = expectStatus(parseEsoFile(fixture.bytes), 'questions')
  expect(asked.questions).toMatchObject(expected.questions)
  const parsed = expectParsed(
    parseEsoFile(fixture.bytes, { duplicateSlots: answer }),
    expected.answered[answer],
  )

  await upload(run, fixture)
  const dialog = run.page.getByRole('dialog', { name: t('import.duplicate.title') })
  await expect(dialog).toBeVisible()
  await expectNothingStored(run.api, run.object.id)
  // "later" is the default choice, so checking it changes nothing: the two answers are told apart
  // by the different totals of their expected series.
  await dialog.getByRole('radio', { name: t(`import.duplicate.${answer}`), exact: true }).check()
  await dialog.getByRole('button', { name: t('import.duplicate.continue'), exact: true }).click()
  await finishImport(run, parsed)
}

for (const { file, expect: expected } of corpus) {
  switch (expected.status) {
    case 'failed':
      test(file, async ({ page, api, object }) => {
        await runFailed({ page, api, object }, file, expected)
      })
      break
    case 'parsed':
      test(file, async ({ page, api, object }) => {
        await runParsed({ page, api, object }, file, expected)
      })
      break
    case 'questions':
      for (const answer of answers) {
        test(`${file} (answer: ${answer})`, async ({ page, api, object }) => {
          await runQuestions({ page, api, object }, file, expected, answer)
        })
      }
      break
  }
}
