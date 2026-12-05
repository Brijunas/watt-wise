// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('the parser worker', () => {
  it('answers a request message with the parse result', async () => {
    const fakeSelf = {
      onmessage: null as ((event: { data: unknown }) => void) | null,
      postMessage: vi.fn<(message: unknown) => void>(),
    }
    vi.stubGlobal('self', fakeSelf)
    await import('./eso-parser.worker.ts')

    fakeSelf.onmessage?.({ data: { bytes: new Uint8Array(0) } })

    expect(fakeSelf.postMessage.mock.calls).toEqual([
      [{ status: 'failed', errors: [{ kind: 'empty', count: 1, lines: [] }] }],
    ])
  })
})
