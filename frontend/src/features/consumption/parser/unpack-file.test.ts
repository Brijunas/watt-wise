// @vitest-environment node
import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import unpackFile, { MAX_UNPACKED_BYTES } from './unpack-file.ts'

const utf8 = (text: string) => new TextEncoder().encode(text)
const csv = utf8('a;b\n1;2\n')

const FOUR_GIB = 0xffffffff

// Sets the declared uncompressed size of the named entry in the central directory.
const declareSize = (zip: Uint8Array, size: number, name = 'export.csv') => {
  const copy = new Uint8Array(zip)
  const view = new DataView(copy.buffer)
  for (let i = 0; i + 46 <= copy.length; i += 1) {
    const isHeader =
      copy[i] === 0x50 && copy[i + 1] === 0x4b && copy[i + 2] === 0x01 && copy[i + 3] === 0x02
    if (!isHeader) continue
    const entryName = new TextDecoder().decode(
      copy.subarray(i + 46, i + 46 + view.getUint16(i + 28, true)),
    )
    if (entryName === name) {
      view.setUint32(i + 24, size, true)
      return copy
    }
  }
  throw new Error(`no central directory entry named ${name}`)
}

describe('unpackFile', () => {
  it('fails an empty input as empty', () => {
    expect(unpackFile(new Uint8Array(0))).toEqual({ ok: false, kind: 'empty' })
  })

  it('gives a plain file back as it is', () => {
    const input = utf8('not a zip')
    expect(unpackFile(input)).toEqual({ ok: true, bytes: input })
  })

  it('does not take text that starts with PK for a ZIP', () => {
    const input = utf8('PKxx;a')
    expect(unpackFile(input)).toEqual({ ok: true, bytes: input })
  })

  it('does not take a short input for a ZIP', () => {
    const input = new Uint8Array([0x50, 0x4b, 0x03])
    expect(unpackFile(input)).toEqual({ ok: true, bytes: input })
  })

  it('fails an input over 128 MiB as too large', () => {
    expect(unpackFile(new Uint8Array(MAX_UNPACKED_BYTES + 1))).toEqual({
      ok: false,
      kind: 'tooLarge',
    })
  })

  it('accepts an input of exactly 128 MiB', () => {
    expect(unpackFile(new Uint8Array(MAX_UNPACKED_BYTES))).toMatchObject({ ok: true })
  })

  it('gives the bytes of the one CSV in a ZIP', () => {
    expect(unpackFile(zipSync({ 'export.csv': csv }))).toEqual({ ok: true, bytes: csv })
  })

  it('matches the .csv extension without regard to case', () => {
    expect(unpackFile(zipSync({ 'EXPORT.CSV': csv }))).toEqual({ ok: true, bytes: csv })
  })

  it('finds a CSV inside a folder of the ZIP', () => {
    expect(unpackFile(zipSync({ 'folder/export.csv': csv }))).toEqual({ ok: true, bytes: csv })
  })

  it('ignores directory entries and __MACOSX entries', () => {
    const zip = zipSync({
      'folder/': new Uint8Array(0),
      'folder/export.csv': csv,
      '__MACOSX/._export.csv': utf8('x'),
    })
    expect(unpackFile(zip)).toEqual({ ok: true, bytes: csv })
  })

  it.each([
    ['two CSVs', { 'a.csv': csv, 'b.csv': csv }],
    ['a CSV and a text file', { 'a.csv': csv, 'readme.txt': utf8('x') }],
    ['a text file only', { 'readme.txt': utf8('x') }],
    ['a name that only contains csv', { 'csv.txt': utf8('x') }],
    ['no entries', {}],
  ])('fails a ZIP with %s as not one CSV', (_name, files) => {
    expect(unpackFile(zipSync(files))).toEqual({ ok: false, kind: 'zipNotOneCsv' })
  })

  it('fails a broken ZIP as bad', () => {
    const input = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...utf8('this is not an archive')])
    expect(unpackFile(input)).toEqual({ ok: false, kind: 'badZip' })
  })

  it('fails an entry that declares more than 128 MiB as too large, without inflating it', () => {
    const zip = declareSize(zipSync({ 'export.csv': csv }), FOUR_GIB)
    expect(unpackFile(zip)).toEqual({ ok: false, kind: 'tooLarge' })
  })

  it('fails an entry that declares 128 MiB plus 1 byte as too large', () => {
    const zip = declareSize(zipSync({ 'export.csv': csv }), MAX_UNPACKED_BYTES + 1)
    expect(unpackFile(zip)).toEqual({ ok: false, kind: 'tooLarge' })
  })

  it('reads an entry that declares exactly 128 MiB', () => {
    const zip = declareSize(zipSync({ 'export.csv': csv }), MAX_UNPACKED_BYTES)
    expect(unpackFile(zip)).toEqual({ ok: true, bytes: csv })
  })

  it('never inflates a __MACOSX entry, whatever size it declares', () => {
    const zip = declareSize(
      zipSync({ 'export.csv': csv, '__MACOSX/._export.csv': utf8('x') }),
      FOUR_GIB,
      '__MACOSX/._export.csv',
    )
    expect(unpackFile(zip)).toEqual({ ok: true, bytes: csv })
  })

  it('never inflates a second CSV, whatever size it declares', () => {
    const zip = declareSize(zipSync({ 'a.csv': csv, 'b.csv': csv }), FOUR_GIB, 'b.csv')
    expect(unpackFile(zip)).toEqual({ ok: false, kind: 'zipNotOneCsv' })
  })

  it('never inflates a text file, whatever size it declares', () => {
    const zip = declareSize(
      zipSync({ 'export.csv': csv, 'readme.txt': utf8('x') }),
      FOUR_GIB,
      'readme.txt',
    )
    expect(unpackFile(zip)).toEqual({ ok: false, kind: 'zipNotOneCsv' })
  })

  it.each([
    ['PK 03 05', [0x50, 0x4b, 0x03, 0x05]],
    ['PK 05 04', [0x50, 0x4b, 0x05, 0x04]],
    ['00 K 03 04', [0x00, 0x4b, 0x03, 0x04]],
    ['P 00 03 04', [0x50, 0x00, 0x03, 0x04]],
    ['PK 00 06', [0x50, 0x4b, 0x00, 0x06]],
    ['PK 07 06', [0x50, 0x4b, 0x07, 0x06]],
  ])('does not take the near-miss signature %s for a ZIP', (_name, bytes) => {
    const input = new Uint8Array(bytes)
    expect(unpackFile(input)).toEqual({ ok: true, bytes: input })
  })

  it.each([
    ['a local file header', [0x50, 0x4b, 0x03, 0x04]],
    ['an end record', [0x50, 0x4b, 0x05, 0x06]],
  ])('fails 4 bytes that are only %s as a bad ZIP', (_name, bytes) => {
    expect(unpackFile(new Uint8Array(bytes))).toEqual({ ok: false, kind: 'badZip' })
  })
})
