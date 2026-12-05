// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import handleParseRequest from './handle-parse-request.ts'
import type { EsoParseResult } from './types.ts'

const HEADER = '"Data, valanda";"Energijos tipas";"Suvartojimas";"Kiekis, kWh"'
const csv = (...lines: string[]) => new TextEncoder().encode([HEADER, ...lines].join('\n'))

const handle = (data: Parameters<typeof handleParseRequest>[1]['data']) => {
  const post = vi.fn<(result: EsoParseResult) => void>()
  handleParseRequest(post, { data })
  return post
}

describe('handleParseRequest', () => {
  it('posts the failed result of an empty file once', () => {
    const post = handle({ bytes: new Uint8Array(0) })
    expect(post.mock.calls).toEqual([
      [{ status: 'failed', errors: [{ kind: 'empty', count: 1, lines: [] }] }],
    ])
  })

  it('passes the answers on to the parser', () => {
    const bytes = csv(
      '2025-01-15T00:00:00+02:00;P+;Faktinis;1',
      '2025-01-15T00:00:00+02:00;P+;Faktinis;2',
    )
    const post = handle({ bytes, answers: { duplicateSlots: 'earlier' } })
    expect(post.mock.calls[0]?.[0]).toMatchObject({
      status: 'parsed',
      payload: { series: [{ values: [1] }] },
    })
  })

  it('asks the question when there is no answer', () => {
    const bytes = csv(
      '2025-01-15T00:00:00+02:00;P+;Faktinis;1',
      '2025-01-15T00:00:00+02:00;P+;Faktinis;2',
    )
    expect(handle({ bytes }).mock.calls[0]?.[0]).toMatchObject({ status: 'questions' })
  })
})
