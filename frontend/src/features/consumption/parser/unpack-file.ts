import { unzipSync } from 'fflate'
import type { EsoErrorKind } from './types.ts'

export const MAX_UNPACKED_BYTES = 128 * 1024 * 1024

export type Unpacked = { ok: true; bytes: Uint8Array } | { ok: false; kind: EsoErrorKind }

// A local file header, or the end record that an empty archive consists of.
const isZip = (bytes: Uint8Array) =>
  bytes.length >= 4 &&
  bytes[0] === 0x50 &&
  bytes[1] === 0x4b &&
  ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))

const isIgnoredEntry = (name: string) => name.endsWith('/') || name.startsWith('__MACOSX/')

/** Gives the CSV bytes: the input itself, or the one `.csv` of a ZIP. Never throws. */
const unpackFile = (input: Uint8Array): Unpacked => {
  if (input.length === 0) return { ok: false, kind: 'empty' }
  if (input.length > MAX_UNPACKED_BYTES) return { ok: false, kind: 'tooLarge' }
  if (!isZip(input)) return { ok: true, bytes: input }

  const seen = { entries: 0, csvName: '', tooLarge: false }
  try {
    // The filter runs on the central directory before anything is inflated, so only the one
    // acceptable entry is ever inflated.
    const files = unzipSync(input, {
      filter: ({ name, originalSize }) => {
        if (isIgnoredEntry(name)) return false
        seen.entries += 1
        if (seen.entries > 1 || !name.toLowerCase().endsWith('.csv')) return false
        if (originalSize > MAX_UNPACKED_BYTES) {
          seen.tooLarge = true
          return false
        }
        seen.csvName = name
        return true
      },
    })
    if (seen.tooLarge) return { ok: false, kind: 'tooLarge' }
    const csv = files[seen.csvName]
    if (seen.entries !== 1 || csv === undefined) return { ok: false, kind: 'zipNotOneCsv' }
    return { ok: true, bytes: csv }
  } catch {
    return { ok: false, kind: 'badZip' }
  }
}

export default unpackFile
