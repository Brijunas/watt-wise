import { describe, expect, it } from 'vitest'
import predominantResolution from './predominant-resolution'

const of = (minutes: number, count: number) =>
  Array.from({ length: count }, () => ({ resolutionMinutes: minutes }))

describe('predominantResolution', () => {
  it.each([
    ['mostly quarters', [...of(15, 3), ...of(60, 2)], 15],
    ['mostly hours', [...of(15, 2), ...of(60, 3)], 60],
    ['one quarter', of(15, 1), 15],
    ['one hour', of(60, 1), 60],
    ['a tie, which the hourly export wins', [...of(15, 2), ...of(60, 2)], 60],
    ['quarters only', of(15, 96), 15],
    ['hours only', of(60, 24), 60],
  ])('is the answer for %s', (_name, readings, expected) => {
    expect(predominantResolution(readings)).toBe(expected)
  })

  it.each([
    ['no readings', []],
    ['readings of another resolution only', of(30, 4)],
  ])('has none for %s', (_name, readings) => {
    expect(predominantResolution(readings)).toBeUndefined()
  })

  it('ignores other resolutions when counting', () => {
    expect(predominantResolution([...of(30, 10), ...of(15, 1)])).toBe(15)
  })
})
