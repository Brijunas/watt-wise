import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, useDeleteConsumptionReadingMutation } from '@wattwise/api-client'
import type { EnergyType, ReadingResponse } from '@wattwise/api-client'
import { errorCode } from '@wattwise/core'
import { useErrorText, useMounted } from '@wattwise/ui'
import { useAppDispatch } from '@/stores/hooks'
import { formatVilniusSampleTime } from '../utils/format-vilnius-time'

export interface DeleteReadingDialogProps {
  id: string
  energyType: EnergyType
  reading: ReadingResponse
  onClose: () => void
  /** The server deleted the reading. */
  onDeleted: () => void
}

// The confirmation before a delete of one reading, at every width: the focus starts on Cancel and
// Delete is an outlined default-colour button. A reading that is already gone says so and the list
// is read again.
const DeleteReadingDialog = ({
  id,
  energyType,
  reading,
  onClose,
  onDeleted,
}: DeleteReadingDialogProps) => {
  const { t, i18n } = useTranslation('consumption')
  const errorText = useErrorText()
  const dispatch = useAppDispatch()
  const titleId = useId()
  const bodyId = useId()
  const mountedRef = useMounted()
  const [remove, { isLoading }] = useDeleteConsumptionReadingMutation()
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)

  const handleDelete = async () => {
    setFailure(null)
    const result = await remove({ id, energyType, startUtc: reading.startUtc })
    if (!mountedRef.current) {
      return
    }
    if (!('error' in result)) {
      onDeleted()
      return
    }
    if (errorCode(result.error) === 'Consumption.ReadingNotFound') {
      dispatch(api.util.invalidateTags([{ type: 'Reading', id }]))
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
      <DialogTitle id={titleId}>
        {t('readings.delete.title', {
          time: formatVilniusSampleTime(reading.startUtc, i18n.resolvedLanguage),
        })}
      </DialogTitle>
      <DialogContent>
        <DialogContentText id={bodyId}>{t('readings.delete.body')}</DialogContentText>
        {failure ? (
          <Alert severity="error" sx={{ mt: 2 }}>
            {errorCode(failure.error) === 'Consumption.ReadingNotFound'
              ? t('readings.gone')
              : errorText(failure.error)}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button autoFocus disabled={isLoading} onClick={onClose}>
          {t('readings.delete.cancel')}
        </Button>
        <Button
          variant="outlined"
          loading={isLoading}
          onClick={() => {
            void handleDelete()
          }}
        >
          {t('readings.delete.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default DeleteReadingDialog
