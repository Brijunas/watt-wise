import Alert from '@mui/material/Alert'
import { useEffect, useState } from 'react'

export interface StatusNoticeProps {
  /** The notice's text; none shows nothing. */
  text: string | undefined
  /** Space above the notice, where it follows other content. */
  spaced?: boolean
}

// A success notice after an action on another page (a delete, an import). The live region is on
// the page empty and its text is added after mount, because some screen readers don't announce a
// region that arrives with its content. The Alert has no live role of its own, so only the polite
// region announces.
const StatusNotice = ({ text, spaced = false }: StatusNoticeProps) => {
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
  return (
    <div role="status">
      {shownText === undefined ? null : (
        <Alert severity="success" role="none" sx={spaced ? { mt: 2 } : undefined}>
          {shownText}
        </Alert>
      )}
    </div>
  )
}

export default StatusNotice
