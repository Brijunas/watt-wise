import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDeleteConsumptionReadingRangeMutation } from '@wattwise/api-client'
import type { EnergyType } from '@wattwise/api-client'
import { useErrorText, useMounted } from '@wattwise/ui'
import type { ReadingRange } from '../schemas/reading-range-schema'
import { formatIsoDay } from '../utils/format-vilnius-time'

export interface DeleteReadingRangeDialogProps {
  id: string
  energyType: EnergyType
  /** The applied range, the one the table shows: what is confirmed is what is sent. */
  range: ReadingRange
  /** How many readings the range holds, for the question. */
  total: number
  onClose: () => void
  /** The server deleted the readings: how many it says. */
  onDeleted: (deletedReadings: number) => void
}

// The confirmation before every reading of the shown range goes. The count and the dates are the
// applied range's, never what is typed in the From and To fields.
const DeleteReadingRangeDialog = ({
  id,
  energyType,
  range,
  total,
  onClose,
  onDeleted,
}: DeleteReadingRangeDialogProps) => {
  const { t, i18n } = useTranslation('consumption')
  const errorText = useErrorText()
  const titleId = useId()
  const bodyId = useId()
  const mountedRef = useMounted()
  const [remove, { isLoading }] = useDeleteConsumptionReadingRangeMutation()
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const language = i18n.resolvedLanguage

  const handleDelete = async () => {
    setFailure(null)
    const result = await remove({ id, energyType, from: range.from, to: range.to })
    if (!mountedRef.current) {
      return
    }
    if (!('error' in result)) {
      onDeleted(result.data.deletedReadings)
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
      <DialogTitle id={titleId}>
        {t('readings.deleteRangeDialog.title', {
          count: total,
          total: new Intl.NumberFormat(language).format(total),
          type: energyType,
          from: formatIsoDay(range.from, language),
          to: formatIsoDay(range.to, language),
        })}
      </DialogTitle>
      <DialogContent>
        <DialogContentText id={bodyId}>{t('readings.deleteRangeDialog.body')}</DialogContentText>
        {failure ? (
          <Alert severity="error" sx={{ mt: 2 }}>
            {errorText(failure.error)}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button autoFocus disabled={isLoading} onClick={onClose}>
          {t('readings.deleteRangeDialog.cancel')}
        </Button>
        <Button
          variant="outlined"
          loading={isLoading}
          onClick={() => {
            void handleDelete()
          }}
        >
          {t('readings.deleteRangeDialog.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default DeleteReadingRangeDialog
