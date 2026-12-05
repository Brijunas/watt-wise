// @vitest-environment node
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import corpus, {
  type FailedExpect,
  type ParsedExpect,
  type QuestionsExpect,
} from '../fixtures/eso/corpus.ts'
import parseEsoFile from './parse-eso-file.ts'
import expectStatus from './testing/expect-status.ts'
import readEsoFixture from './testing/read-eso-fixture.ts'
import type { EsoParseResult } from './types.ts'

const expectParsed = (result: EsoParseResult, expected: ParsedExpect) => {
  const parsed = expectStatus(result, 'parsed')
  expect(parsed.summary.series).toMatchObject(expected.series)
  expect(
    parsed.payload.series.map(({ energyType, resolutionMinutes }) => [
      energyType,
      resolutionMinutes,
    ]),
  ).toEqual(
    expected.series.map(({ energyType, resolutionMinutes }) => [energyType, resolutionMinutes]),
  )
  expect(parsed.payload.permittedPowerKw).toBe(expected.permittedPowerKw)
  expect(parsed.summary.permittedPowerKw).toBe(expected.permittedPowerKw)
  expect(parsed.summary.fixes).toEqual(expected.fixes)
  if (expected.reactiveRows !== undefined) {
    expect(parsed.summary.removed.reactiveRows).toEqual(expected.reactiveRows)
  }
}

const entries = <S extends 'parsed' | 'failed' | 'questions'>(status: S) =>
  corpus.filter((entry) => entry.expect.status === status) as {
    file: string
    expect: Extract<ParsedExpect | FailedExpect | QuestionsExpect, { status: S }>
  }[]

describe('corpus: files that fail', () => {
  it.each(entries('failed'))('$file fails with its error groups', ({ file, expect: expected }) => {
    const result = expectStatus(parseEsoFile(readEsoFixture(file)), 'failed')
    expect(result.errors).toEqual(expected.errors)
  })
})

describe('corpus: files that parse', () => {
  it.each(entries('parsed'))(
    '$file parses to its series and fixes',
    ({ file, expect: expected }) => {
      expectParsed(parseEsoFile(readEsoFixture(file)), expected)
    },
  )
})

describe('corpus: files that raise a question', () => {
  it.each(entries('questions'))('$file asks its questions', ({ file, expect: expected }) => {
    const result = expectStatus(parseEsoFile(readEsoFixture(file)), 'questions')
    expect(result.questions).toMatchObject(expected.questions)
  })

  it.each(entries('questions'))('$file parses with "later"', ({ file, expect: expected }) => {
    expectParsed(
      parseEsoFile(readEsoFixture(file), { duplicateSlots: 'later' }),
      expected.answered.later,
    )
  })

  it.each(entries('questions'))('$file parses with "earlier"', ({ file, expect: expected }) => {
    expectParsed(
      parseEsoFile(readEsoFixture(file), { duplicateSlots: 'earlier' }),
      expected.answered.earlier,
    )
  })
})

describe('corpus manifest', () => {
  it('lists each file once', () => {
    const files = corpus.map((entry) => entry.file)
    expect(new Set(files).size).toBe(files.length)
  })

  it('lists every file of corpus/ and every S7.1 fixture, and nothing else', () => {
    const folder = fileURLToPath(new URL('../fixtures/eso/', import.meta.url))
    const onDisk = [
      ...readdirSync(path.join(folder, 'corpus')).map((name) => `corpus/${name}`),
      ...readdirSync(folder).filter((name) => name.endsWith('.csv') || name.endsWith('.zip')),
    ]
    expect(corpus.map((entry) => entry.file).sort()).toEqual(onDisk.sort())
  })
})
