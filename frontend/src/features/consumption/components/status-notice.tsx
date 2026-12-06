import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import { useTheme } from '@mui/material/styles'
import { useEffect, useRef, useState } from 'react'

export interface StatusNoticeProps {
  /** The notice's text; none shows nothing. */
  text: string | undefined
  /** Space above the notice, where it follows other content. */
  spaced?: boolean
  /**
   * Keeps the notice at the top of the viewport while its section is scrolled, so a sighted user
   * sees the outcome of a write made far down a long list. It stays until replaced: no timeout.
   */
  sticky?: boolean
}

// A success notice after an action on another page (a delete, an import) or in the page (a write
// in the readings). The live region is on the page empty and its text is added after mount, because
// some screen readers don't announce a region that arrives with its content. The Alert has no live
// role of its own, so only the polite region announces.
const StatusNotice = ({ text, spaced = false, sticky = false }: StatusNoticeProps) => {
  const [shownText, setShownText] = useState<string | undefined>(undefined)
  useEffect(() => {
    // A timer, so the empty region has been painted and read before its text arrives.
    const timer = setTimeout(() => {
      setShownText(text)
    }, 0)
    return () => {
      clearTimeout(timer)
    }
  }, [text])

  // A sticky notice covers a band under the app bar. The shell's scroll padding clears only the
  // bar, so a focused row scrolled to "just in view" could sit under the notice (2.4.11): while the
  // notice shows, the padding grows by its height. An inline style on <html> beats the shell's.
  // Only one sticky notice may be mounted at a time: the cleanup removes the property for all.
  const theme = useTheme()
  const gap = theme.spacing(1)
  const noticeRef = useRef<HTMLDivElement>(null)
  const covering = sticky && shownText !== undefined
  useEffect(() => {
    const notice = noticeRef.current
    if (!covering || notice === null) {
      return undefined
    }
    const root = document.documentElement
    const apply = () => {
      // The notice's height (its top strip included) plus one spacing step of room below it.
      root.style.scrollPaddingTop = `calc(var(--ww-shell-inset-top, 0px) + ${gap} + ${String(notice.offsetHeight)}px)`
    }
    apply()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(apply)
    observer?.observe(notice)
    return () => {
      observer?.disconnect()
      root.style.removeProperty('scroll-padding-top')
    }
  }, [covering, gap])

  const alert =
    shownText === undefined ? null : (
      <Alert severity="success" role="none" sx={spaced ? { mt: 2 } : undefined}>
        {shownText}
      </Alert>
    )

  if (!sticky) {
    return <div role="status">{alert}</div>
  }
  return (
    <Box
      ref={noticeRef}
      role="status"
      sx={{
        position: 'sticky',
        // Directly under the shell's fixed bars, whose height the shell publishes. The strip above
        // the notice is the page background, so no row shows through it.
        top: 'var(--ww-shell-inset-top, 0px)',
        zIndex: 1,
        backgroundColor: 'background.default',
        paddingTop: shownText === undefined ? 0 : gap,
      }}
    >
      {/* The Alert's tint is see-through: rows must not show behind it either. */}
      <Box
        sx={{ backgroundColor: 'background.paper', borderRadius: (t) => t.vars.shape.radius.panel }}
      >
        {alert}
      </Box>
    </Box>
  )
}

export default StatusNotice
