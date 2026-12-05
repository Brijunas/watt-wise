import { useLayoutEffect, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'

const sideMargin = 16
const verticalMargin = 32

/**
 * Where the dialog's paper goes to sit on the circle: horizontal padding on the container, a
 * vertical shift on the paper, and the zoom's origin.
 */
export interface CircleAnchor {
  style: CSSProperties
  paperTransform: string
  origin: string
}

// Horizontal padding shifts the centred paper: the free box [a, b] has its centre on `c` and
// stays `margin` from both viewport edges.
const clampedPadding = (centre: number, size: number, margin: number): [number, number] => {
  const before = Math.max(margin, 2 * centre - size + margin)
  const after = Math.max(margin, size - 2 * centre + margin)
  return [before, after]
}

const measure = (element: HTMLElement | null): CircleAnchor | null => {
  if (element === null) {
    return null
  }
  const rect = element.getBoundingClientRect()
  // Nothing to measure (jsdom, a hidden circle): the dialog keeps MUI's own centring.
  if (rect.width === 0 || rect.height === 0) {
    return null
  }
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const [left, right] = clampedPadding(x, window.innerWidth, sideMargin)
  // Vertically the paper keeps the whole viewport height less the margins, so it can be as tall as
  // it needs. Its centre sits on the circle's centre, clamped so the paper stays inside the
  // margins: the shift from the viewport's centre is clamped with the paper's own height (50%).
  const half = window.innerHeight / 2
  const margin = `${String(verticalMargin)}px`
  // Whole pixels, so the paper's text doesn't blur on a half pixel.
  const halfPx = `${String(Math.round(half))}px`
  const offsetPx = `${String(Math.round(y - half))}px`
  const shift = `clamp(calc(${margin} + 50% - ${halfPx}), ${offsetPx}, calc(${halfPx} - ${margin} - 50%))`
  return {
    style: { boxSizing: 'border-box', paddingLeft: left, paddingRight: right },
    paperTransform: `translateY(${shift})`,
    origin: `${String(x)}px ${String(y)}px`,
  }
}

// Where a dialog opens: centred on the progress circle, measured when the dialog mounts and again
// when the window resizes. `enabled` is off where the dialog is full screen or MUI's default
// centring applies.
const useCircleAnchor = (
  circleRef: RefObject<HTMLElement | null>,
  enabled: boolean,
): CircleAnchor | null => {
  const [anchor, setAnchor] = useState<CircleAnchor | null>(null)
  useLayoutEffect(() => {
    if (!enabled) {
      return undefined
    }
    const update = () => {
      const next = measure(circleRef.current)
      // A resize that moves nothing leaves the dialog's props alone.
      setAnchor((previous) =>
        previous?.origin === next?.origin &&
        previous?.paperTransform === next?.paperTransform &&
        JSON.stringify(previous?.style) === JSON.stringify(next?.style)
          ? previous
          : next,
      )
    }
    update()
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('resize', update)
    }
  }, [circleRef, enabled])
  return enabled ? anchor : null
}

export default useCircleAnchor
