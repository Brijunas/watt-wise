import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import useCircleAnchor from './use-circle-anchor'

// jsdom's window is 1024 x 768. `measure` is the spy on the element's getBoundingClientRect.
const circleAt = (left: number, top: number, size: number, height = size) => {
  const element = document.createElement('div')
  const measure = vi
    .spyOn(element, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(left, top, size, height))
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
      },
      // The circle's centre is 164 px above the middle of the 768 px window.
      paperTransform:
        'translateY(clamp(calc(32px + 50% - 384px), -164px, calc(384px - 32px - 50%)))',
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

  it('shifts the paper to the circle height, clamped 32 px inside the window', () => {
    const topRef = { current: circleAt(300, 0, 40).element }
    const bottomRef = { current: circleAt(300, 728, 40).element }

    const top = renderHook(() => useCircleAnchor(topRef, true))
    const bottom = renderHook(() => useCircleAnchor(bottomRef, true))

    // Circle centres 364 px above and below the middle of the 768 px window.
    expect(top.result.current?.paperTransform).toBe(
      'translateY(clamp(calc(32px + 50% - 384px), -364px, calc(384px - 32px - 50%)))',
    )
    expect(bottom.result.current?.paperTransform).toBe(
      'translateY(clamp(calc(32px + 50% - 384px), 364px, calc(384px - 32px - 50%)))',
    )
  })

  it('rounds the pixel terms of the shift to whole pixels', () => {
    const height = window.innerHeight
    window.innerHeight = 767
    // Half the window is 383.5 (384 rounded); the circle centre is 120.4, so 263.1 above it (263).
    const ref = { current: circleAt(300, 99.9, 40, 41).element }

    const { result } = renderHook(() => useCircleAnchor(ref, true))
    window.innerHeight = height

    expect(result.current?.paperTransform).toBe(
      'translateY(clamp(calc(32px + 50% - 384px), -263px, calc(384px - 32px - 50%)))',
    )
  })

  it('has no vertical padding: the container only shifts the paper sideways', () => {
    const ref = { current: circleAt(300, 100, 240).element }

    const { result } = renderHook(() => useCircleAnchor(ref, true))

    expect(Object.keys(result.current?.style ?? {}).sort()).toEqual([
      'boxSizing',
      'paddingLeft',
      'paddingRight',
    ])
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

  it('updates the shift when only the window height changes', () => {
    const height = window.innerHeight
    const ref = { current: circleAt(300, 100, 240).element }
    const { result } = renderHook(() => useCircleAnchor(ref, true))
    expect(result.current?.paperTransform).toBe(
      'translateY(clamp(calc(32px + 50% - 384px), -164px, calc(384px - 32px - 50%)))',
    )

    window.innerHeight = 600
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    window.innerHeight = height

    // Half the window is now 300; the circle centre (220) is 80 px above it.
    expect(result.current?.paperTransform).toBe(
      'translateY(clamp(calc(32px + 50% - 300px), -80px, calc(300px - 32px - 50%)))',
    )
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
