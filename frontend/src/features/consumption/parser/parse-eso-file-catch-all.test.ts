// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

// The platform may lack a decoder, or something unforeseen may throw: parseEsoFile still answers.
vi.mock('./decode-text.ts', () => ({
  default: () => {
    throw new RangeError('no such encoding')
  },
}))

const { default: parseEsoFile } = await import('./parse-eso-file.ts')

describe('parseEsoFile when a step throws', () => {
  it('returns the unreadable text failure instead of throwing', () => {
    const bytes = new TextEncoder().encode('Data, valanda;Energijos tipas\n')
    expect(parseEsoFile(bytes)).toEqual({
      status: 'failed',
      errors: [{ kind: 'unreadableText', count: 1, lines: [] }],
    })
  })
})
