import { useLayoutEffect, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'

const sideMargin = 16
const verticalMargin = 32

/** The dialog container's padding and zoom origin that centre the dialog's paper on the circle. */
export interface CircleAnchor {
  style: CSSProperties
  origin: string
}

// Padding on the container shifts the centred paper: the free box [a, b] has its centre on `c`
// and stays `margin` from both viewport edges, so a tall paper is clamped and scrolls inside.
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
  const [top, bottom] = clampedPadding(y, window.innerHeight, verticalMargin)
  return {
    style: {
      boxSizing: 'border-box',
      paddingLeft: left,
      paddingRight: right,
      paddingTop: top,
      paddingBottom: bottom,
    },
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
