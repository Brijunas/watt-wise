import Typography from '@mui/material/Typography'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

export interface PageHeadingProps {
  children: ReactNode
  /** Moves the focus to the heading when it mounts: its trigger left the page. */
  focusOnMount?: boolean
}

// The page's h1. It can take the focus when the control that led here (a closed dialog's button)
// is gone, so a keyboard or screen reader user lands on the new page's start.
const PageHeading = ({ children, focusOnMount = false }: PageHeadingProps) => {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusOnMount) {
      ref.current?.focus()
    }
  }, [focusOnMount])
  return (
    <Typography ref={ref} component="h1" variant="h1" tabIndex={-1}>
      {children}
    </Typography>
  )
}

export default PageHeading
