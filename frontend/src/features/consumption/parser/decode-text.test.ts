// @vitest-environment node
import { describe, expect, it } from 'vitest'
import decodeText from './decode-text.ts'
import BYTE_ORDER_MARK from './testing/byte-order-mark.ts'

const bytes = (...values: number[]) => new Uint8Array(values)
const utf8 = (text: string) => new TextEncoder().encode(text)

describe('decodeText', () => {
  it('reads UTF-8 with a byte order mark and reports no fix', () => {
    const input = bytes(0xef, 0xbb, 0xbf, ...utf8('Šilainių'))
    expect(decodeText(input)).toEqual({ text: 'Šilainių', fixes: [] })
  })

  it('reads UTF-8 without a byte order mark and reports the missing mark', () => {
    expect(decodeText(utf8('Šilainių'))).toEqual({
      text: 'Šilainių',
      fixes: [{ kind: 'byteOrderMark' }],
    })
  })

  it('strips a repeated UTF-8 byte order mark and reports it', () => {
    const input = bytes(0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf, 0x61)
    expect(decodeText(input)).toEqual({ text: 'a', fixes: [{ kind: 'byteOrderMark' }] })
  })

  it('keeps a mark in the middle of the text', () => {
    const text = `a${BYTE_ORDER_MARK}b`
    expect(decodeText(utf8(text)).text).toBe(text)
  })

  it('falls back to windows-1257 when the bytes are not UTF-8', () => {
    // 0xD0 is Š and 0xF8 is ų in windows-1257.
    expect(decodeText(bytes(0xd0, 0x69, 0x6c, 0xf8))).toEqual({
      text: 'Šilų',
      fixes: [{ kind: 'encoding', from: 'windows-1257' }],
    })
  })

  it('reads UTF-16 little endian by its mark and drops the mark', () => {
    expect(decodeText(bytes(0xff, 0xfe, 0x41, 0x00, 0x60, 0x01))).toEqual({
      text: 'AŠ',
      fixes: [{ kind: 'encoding', from: 'utf-16le' }],
    })
  })

  it('reads UTF-16 big endian by its mark and drops the mark', () => {
    expect(decodeText(bytes(0xfe, 0xff, 0x00, 0x41, 0x01, 0x60))).toEqual({
      text: 'AŠ',
      fixes: [{ kind: 'encoding', from: 'utf-16be' }],
    })
  })

  it('reports a repeated mark after the UTF-16 mark as well', () => {
    expect(decodeText(bytes(0xff, 0xfe, 0xff, 0xfe, 0x41, 0x00))).toEqual({
      text: 'A',
      fixes: [{ kind: 'encoding', from: 'utf-16le' }, { kind: 'byteOrderMark' }],
    })
  })

  it('does not take 0xFF 0xFF for a UTF-16 mark', () => {
    expect(decodeText(bytes(0xff, 0xff)).fixes).toEqual([
      { kind: 'encoding', from: 'windows-1257' },
    ])
  })

  it('reads bytes after a UTF-8 mark leniently, with the replacement character and no fix', () => {
    expect(decodeText(bytes(0xef, 0xbb, 0xbf, 0xf8))).toEqual({ text: '�', fixes: [] })
  })

  it.each([
    ['00 BB BF', [0x00, 0xbb, 0xbf]],
    ['EF 00 BF', [0xef, 0x00, 0xbf]],
    ['00 FE', [0x00, 0xfe]],
    ['FE 00', [0xfe, 0x00]],
    ['FF 00', [0xff, 0x00]],
    ['00 FF', [0x00, 0xff]],
  ])('does not take the near-miss mark %s for a mark', (_name, input) => {
    expect(decodeText(bytes(...input)).fixes).toEqual([{ kind: 'encoding', from: 'windows-1257' }])
  })

  it('does not take 0xEF 0xBB without 0xBF for a UTF-8 mark', () => {
    expect(decodeText(bytes(0xef, 0xbb, 0x61)).fixes).toEqual([
      { kind: 'encoding', from: 'windows-1257' },
    ])
  })
})
