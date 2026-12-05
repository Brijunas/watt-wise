// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import unpackFile, { MAX_UNPACKED_BYTES } from './unpack-file.ts'

interface EntryInfo {
  name: string
  size: number
  originalSize: number
  compression: number
}

const recorded = vi.hoisted(() => ({
  entries: [] as EntryInfo[],
  answers: [] as boolean[],
}))

// The filter runs before anything is inflated, so its answers are what keep an unwanted or huge
// entry out of memory. The fake archive calls it for each entry and notes the answer.
vi.mock('fflate', () => ({
  unzipSync: (_input: Uint8Array, options: { filter: (info: EntryInfo) => boolean }) => {
    recorded.answers = recorded.entries.map((entry) => options.filter(entry))
    return {}
  },
}))

const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04])
const entry = (name: string, originalSize = 10): EntryInfo => ({
  name,
  size: 5,
  originalSize,
  compression: 8,
})
const answersFor = (...entries: EntryInfo[]) => {
  recorded.entries = entries
  unpackFile(ZIP)
  return recorded.answers
}

beforeEach(() => {
  recorded.entries = []
  recorded.answers = []
})

describe('the unzip filter of unpackFile', () => {
  it('takes the single CSV', () => {
    expect(answersFor(entry('export.csv'))).toEqual([true])
  })

  it('takes a CSV whose name is in capitals', () => {
    expect(answersFor(entry('EXPORT.CSV'))).toEqual([true])
  })

  it('takes a CSV that declares exactly 128 MiB', () => {
    expect(answersFor(entry('export.csv', MAX_UNPACKED_BYTES))).toEqual([true])
  })

  it('refuses a CSV that declares 128 MiB plus 1 byte', () => {
    expect(answersFor(entry('export.csv', MAX_UNPACKED_BYTES + 1))).toEqual([false])
  })

  it('refuses a __MACOSX entry', () => {
    expect(answersFor(entry('__MACOSX/._export.csv'))).toEqual([false])
  })

  it('refuses a directory entry', () => {
    expect(answersFor(entry('folder/'))).toEqual([false])
  })

  it('refuses a second CSV', () => {
    expect(answersFor(entry('a.csv'), entry('b.csv'))).toEqual([true, false])
  })

  it('refuses an entry that is not a CSV', () => {
    expect(answersFor(entry('readme.txt'))).toEqual([false])
  })

  it('refuses a CSV that comes after an entry that is not a CSV', () => {
    expect(answersFor(entry('readme.txt'), entry('export.csv'))).toEqual([false, false])
  })

  it('does not count a directory or a __MACOSX entry as an entry', () => {
    expect(
      answersFor(entry('__MACOSX/._export.csv'), entry('folder/'), entry('export.csv')),
    ).toEqual([false, false, true])
  })
})
