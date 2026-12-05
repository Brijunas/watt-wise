import type { EsoFix } from './types.ts'

export interface DecodedText {
  text: string
  fixes: EsoFix[]
}

// U+FEFF, written as a code so it isn't an invisible character in the source.
const BYTE_ORDER_MARK = String.fromCodePoint(0xfeff)

const decodeBytes = (bytes: Uint8Array, label: string, fatal = false) =>
  new TextDecoder(label, { fatal }).decode(bytes)

// With no byte order mark the file is UTF-8 if it is valid UTF-8, windows-1257 (the ESO portal's
// older exports) otherwise. The decoder drops one leading byte order mark itself.
const decodeByMark = (bytes: Uint8Array): DecodedText => {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: decodeBytes(bytes, 'utf-8'), fixes: [] }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: decodeBytes(bytes, 'utf-16le'), fixes: [{ kind: 'encoding', from: 'utf-16le' }] }
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: decodeBytes(bytes, 'utf-16be'), fixes: [{ kind: 'encoding', from: 'utf-16be' }] }
  }
  try {
    return { text: decodeBytes(bytes, 'utf-8', true), fixes: [{ kind: 'byteOrderMark' }] }
  } catch {
    return {
      text: decodeBytes(bytes, 'windows-1257'),
      fixes: [{ kind: 'encoding', from: 'windows-1257' }],
    }
  }
}

/** Decodes the CSV bytes to text. Throws only if the platform has no decoder for an encoding. */
const decodeText = (bytes: Uint8Array): DecodedText => {
  const { text, fixes } = decodeByMark(bytes)
  let start = 0
  while (text.startsWith(BYTE_ORDER_MARK, start)) start += 1
  if (start === 0) return { text, fixes }
  // Only a text that began with a mark reaches here, and those paths report no mark fix yet.
  return { text: text.slice(start), fixes: [...fixes, { kind: 'byteOrderMark' }] }
}

export default decodeText
