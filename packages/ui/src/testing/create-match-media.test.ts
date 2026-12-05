import { describe, expect, it, vi } from 'vitest'
import createMatchMedia from './create-match-media'

describe('createMatchMedia', () => {
  it('evaluates min-width against the width', () => {
    const matchMedia = createMatchMedia({ width: 900 })
    expect(matchMedia('(min-width:900px)').matches).toBe(true)
    expect(matchMedia('(min-width: 901px)').matches).toBe(false)
    expect(matchMedia('(min-width:600.5px)').matches).toBe(true)
  })

  it('evaluates max-width against the width', () => {
    const matchMedia = createMatchMedia({ width: 360 })
    expect(matchMedia('(max-width:360px)').matches).toBe(true)
    expect(matchMedia('(max-width: 359.95px)').matches).toBe(false)
  })

  it('requires every part of a combined query', () => {
    const matchMedia = createMatchMedia({ width: 700 })
    expect(matchMedia('(min-width:600px) and (max-width:899.95px)').matches).toBe(true)
    expect(matchMedia('(min-width:800px) and (max-width:899.95px)').matches).toBe(false)
  })

  it('strips a leading @media', () => {
    const matchMedia = createMatchMedia({ width: 900 })
    expect(matchMedia('@media (min-width:900px)').matches).toBe(true)
  })

  it('answers prefers-color-scheme', () => {
    expect(createMatchMedia({ width: 900 })('(prefers-color-scheme: dark)').matches).toBe(false)
    expect(
      createMatchMedia({ width: 900, prefersDark: true })('(prefers-color-scheme: dark)').matches,
    ).toBe(true)
  })

  it('answers prefers-reduced-motion', () => {
    expect(createMatchMedia({ width: 900 })('(prefers-reduced-motion: reduce)').matches).toBe(false)
    expect(
      createMatchMedia({ width: 900, prefersReducedMotion: true })(
        '(prefers-reduced-motion: reduce)',
      ).matches,
    ).toBe(true)
  })

  it('does not take reduced motion for dark mode or the other way round', () => {
    const reduced = createMatchMedia({ width: 900, prefersReducedMotion: true })
    const dark = createMatchMedia({ width: 900, prefersDark: true })
    expect(reduced('(prefers-color-scheme: dark)').matches).toBe(false)
    expect(dark('(prefers-reduced-motion: reduce)').matches).toBe(false)
  })

  it('does not match prefers-reduced-motion: no-preference when reduced motion is on', () => {
    const matchMedia = createMatchMedia({ width: 900, prefersReducedMotion: true })
    expect(matchMedia('(prefers-reduced-motion: no-preference)').matches).toBe(false)
  })

  it('does not match unknown queries', () => {
    expect(createMatchMedia({ width: 900 })('(orientation: portrait)').matches).toBe(false)
  })

  it('answers the new width after resize and tells the change listeners', () => {
    const matchMedia = createMatchMedia({ width: 360 })
    const listener = vi.fn()
    matchMedia('(min-width:600px)').addEventListener('change', listener)
    matchMedia.resize(900)
    expect(matchMedia('(min-width:600px)').matches).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('stops telling a removed listener', () => {
    const matchMedia = createMatchMedia({ width: 360 })
    const listener = vi.fn()
    const list = matchMedia('(min-width:600px)')
    list.addEventListener('change', listener)
    list.removeEventListener('change', listener)
    matchMedia.resize(900)
    expect(listener).not.toHaveBeenCalled()
  })

  it('keeps the query as media and ignores listeners', () => {
    const list = createMatchMedia({ width: 900 })('(min-width:900px)')
    expect(list.media).toBe('(min-width:900px)')
    expect(list.onchange).toBe(null)
    expect(list.dispatchEvent(new Event('change'))).toBe(false)
  })
})
