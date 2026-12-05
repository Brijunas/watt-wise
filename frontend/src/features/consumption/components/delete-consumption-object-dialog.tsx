import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDeleteConsumptionObjectMutation } from '@wattwise/api-client'
import type { ConsumptionObjectResponse } from '@wattwise/api-client'
import { useErrorText, useMounted } from '@wattwise/ui'

export interface DeleteConsumptionObjectDialogProps {
  object: ConsumptionObjectResponse
  onClose: () => void
  /** The server deleted the object. */
  onDeleted: () => void
}

// The confirmation before a delete, at every width. The focus starts on Cancel, so a stray Enter
// never deletes; Delete is an outlined default-colour button (style.md's destructive rule).
const DeleteConsumptionObjectDialog = ({
  object,
  onClose,
  onDeleted,
}: DeleteConsumptionObjectDialogProps) => {
  const { t } = useTranslation('consumption')
  const errorText = useErrorText()
  const titleId = useId()
  const bodyId = useId()
  const mountedRef = useMounted()
  const [remove, { isLoading }] = useDeleteConsumptionObjectMutation()
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  const handleDelete = async () => {
    setFailure(null)
    const result = await remove({ id: object.id })
    if (!mountedRef.current) {
      return
    }
    if (!('error' in result)) {
      onDeleted()
      return
    }
    setFailure({ error: result.error })
  }

  return (
    <Dialog
      open
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      slotProps={{ paper: { 'aria-busy': isLoading } }}
      onClose={() => {
        if (!isLoading) {
          onClose()
        }
      }}
    >
      <DialogTitle id={titleId}>{t('delete.title', { name: object.name })}</DialogTitle>
      <DialogContent>
        <DialogContentText id={bodyId}>{t('delete.body')}</DialogContentText>
        {failure ? (
          <Alert severity="error" sx={{ mt: 2 }}>
            {errorText(failure.error)}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button autoFocus disabled={isLoading} onClick={onClose}>
          {t('delete.cancel')}
        </Button>
        <Button
          variant="outlined"
          loading={isLoading}
          onClick={() => {
            void handleDelete()
          }}
        >
          {t('delete.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default DeleteConsumptionObjectDialog
