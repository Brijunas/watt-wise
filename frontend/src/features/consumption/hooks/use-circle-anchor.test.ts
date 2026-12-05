import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import useCircleAnchor from './use-circle-anchor'

// jsdom's window is 1024 x 768. `measure` is the spy on the element's getBoundingClientRect.
const circleAt = (left: number, top: number, size: number) => {
  const element = document.createElement('div')
  const measure = vi
    .spyOn(element, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(left, top, size, size))
  return { element, measure }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useCircleAnchor', () => {
  it('centres the dialog on the circle: the free box around the paper has the circle centre as its centre', () => {
    const ref = { current: circleAt(300, 100, 240).element }

    const { result } = renderHook(() => useCircleAnchor(ref, true))

    expect(result.current).toEqual({
      style: {
        boxSizing: 'border-box',
        paddingLeft: 16,
        paddingRight: 200,
        paddingTop: 32,
        paddingBottom: 360,
      },
      origin: '420px 220px',
    })
  })

  it('keeps 16 px from the left side when the circle is near it', () => {
    const ref = { current: circleAt(0, 100, 40).element }

    const { result } = renderHook(() => useCircleAnchor(ref, true))

    expect(result.current?.style).toMatchObject({ paddingLeft: 16, paddingRight: 1000 })
  })

  it('keeps 16 px from the right side when the circle is near it', () => {
    const ref = { current: circleAt(980, 100, 40).element }

    const { result } = renderHook(() => useCircleAnchor(ref, true))

    expect(result.current?.style).toMatchObject({ paddingLeft: 992, paddingRight: 16 })
  })

  it('keeps 32 px from the top and the bottom', () => {
    const topRef = { current: circleAt(300, 0, 40).element }
    const bottomRef = { current: circleAt(300, 728, 40).element }

    const top = renderHook(() => useCircleAnchor(topRef, true))
    const bottom = renderHook(() => useCircleAnchor(bottomRef, true))

    expect(top.result.current?.style).toMatchObject({ paddingTop: 32, paddingBottom: 760 })
    expect(bottom.result.current?.style).toMatchObject({ paddingTop: 760, paddingBottom: 32 })
  })

  it('falls back to the default centring where nothing can be measured', () => {
    const ref = { current: circleAt(0, 0, 0).element }

    const { result } = renderHook(() => useCircleAnchor(ref, true))

    expect(result.current).toBeNull()
  })

  it.each([
    ['no width', 0, 240],
    ['no height', 240, 0],
  ])('falls back to the default centring for a circle with %s', (_name, width, height) => {
    const element = document.createElement('div')
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 100, width, height))

    const { result } = renderHook(() => useCircleAnchor({ current: element }, true))

    expect(result.current).toBeNull()
  })

  it('measures when it is switched on after the first render', () => {
    const { element, measure } = circleAt(300, 100, 240)
    const ref = { current: element }
    const { result, rerender } = renderHook(({ enabled }) => useCircleAnchor(ref, enabled), {
      initialProps: { enabled: false },
    })
    expect(result.current).toBeNull()

    rerender({ enabled: true })

    expect(measure).toHaveBeenCalled()
    expect(result.current?.origin).toBe('420px 220px')
  })

  it('has nothing to measure before the circle exists', () => {
    const { result } = renderHook(() => useCircleAnchor({ current: null }, true))

    expect(result.current).toBeNull()
  })

  it('does not measure when it is switched off', () => {
    const { element, measure } = circleAt(300, 100, 240)

    const { result } = renderHook(() => useCircleAnchor({ current: element }, false))

    expect(result.current).toBeNull()
    expect(measure).not.toHaveBeenCalled()
  })

  it('measures again when the window is resized, and stops after it is unmounted', () => {
    const { element, measure } = circleAt(300, 100, 240)
    const ref = { current: element }
    const { result, unmount } = renderHook(() => useCircleAnchor(ref, true))
    measure.mockReturnValue(new DOMRect(100, 100, 40, 40))

    act(() => {
      window.dispatchEvent(new Event('resize'))
    })

    expect(result.current?.origin).toBe('120px 120px')
    unmount()
    measure.mockClear()
    window.dispatchEvent(new Event('resize'))
    expect(measure).not.toHaveBeenCalled()
  })
})
