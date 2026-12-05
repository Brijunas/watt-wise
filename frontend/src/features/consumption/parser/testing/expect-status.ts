import { expect } from 'vitest'
import type { EsoParseResult } from '../types.ts'

type Status = EsoParseResult['status']

/** Asserts the result's status and narrows its type, so a test reads the fields of that status. */
const expectStatus = <S extends Status>(
  result: EsoParseResult,
  status: S,
): Extract<EsoParseResult, { status: S }> => {
  expect(result.status).toBe(status)
  return result as Extract<EsoParseResult, { status: S }>
}

export default expectStatus
