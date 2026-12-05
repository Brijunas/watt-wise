import { createMatchMedia } from '@wattwise/ui/testing'
import { vi } from 'vitest'

const stubMatchMedia = ({
  width = 360,
  prefersReducedMotion = false,
}: { width?: number; prefersReducedMotion?: boolean } = {}) => {
  vi.stubGlobal('matchMedia', createMatchMedia({ width, prefersReducedMotion }))
}

export default stubMatchMedia
