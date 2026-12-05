import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import Zoom from '@mui/material/Zoom'
import { useId } from 'react'
import type { ReactNode, RefObject } from 'react'
import useCircleAnchor from '../hooks/use-circle-anchor'

export interface ImportDialogProps {
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  /** Cancel, or Escape. A click on the backdrop does nothing. */
  onCancel: () => void
  /** The progress circle: from 840px the dialog opens over it. */
  circleRef: RefObject<HTMLElement | null>
}

// The shell of the import's three questions. They open without a trigger, so the dialog doesn't
// restore focus; the screen puts it on the circle when the dialog closes. Full screen under 600px,
// MUI's own centring from 600 to 839px, and from 840px centred on the circle.
const ImportDialog = ({
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  circleRef,
}: ImportDialogProps) => {
  const theme = useTheme()
  const titleId = useId()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const expanded = useMediaQuery(theme.breakpoints.up('md'))
  const anchor = useCircleAnchor(circleRef, expanded)
  return (
    <Dialog
      open
      fullScreen={fullScreen}
      fullWidth
      maxWidth="sm"
      disableRestoreFocus
      aria-labelledby={titleId}
      slots={anchor === null ? undefined : { transition: Zoom }}
      slotProps={{
        container: anchor === null ? undefined : { style: anchor.style },
        transition: anchor === null ? undefined : { style: { transformOrigin: anchor.origin } },
        paper:
          anchor === null
            ? undefined
            : { sx: { m: 0, width: '100%', transform: anchor.paperTransform } },
      }}
      onClose={(_event, reason) => {
        if (reason !== 'backdropClick') {
          onCancel()
        }
      }}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{cancelLabel}</Button>
        <Button variant="contained" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default ImportDialog
