import { zodResolver } from '@hookform/resolvers/zod'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Stack from '@mui/material/Stack'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useId, useState } from 'react'
import type { SyntheticEvent } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { api, useEditConsumptionReadingMutation } from '@wattwise/api-client'
import type { EnergyType, ReadingResponse } from '@wattwise/api-client'
import { errorCode } from '@wattwise/core'
import { FormTextField, useErrorText, useMounted } from '@wattwise/ui'
import { useAppDispatch } from '@/stores/hooks'
import applyFieldErrors from '@/utils/apply-field-errors'
import { editReadingSchema, toKwh } from '../schemas/reading-schema'
import type { EditReadingInput, EditReadingValues } from '../schemas/reading-schema'
import formatPermittedPower from '../utils/format-permitted-power'
import { formatVilniusSampleTime } from '../utils/format-vilnius-time'

export interface EditReadingDialogProps {
  id: string
  energyType: EnergyType
  reading: ReadingResponse
  onClose: () => void
  /** The server saved the reading. */
  onSaved: (reading: ReadingResponse) => void
}

// Edits one reading's kWh. The time is part of the title and can't change: the edit is of the
// reading that starts there. The reading may be gone (a write from another tab, an import): the
// answer says so, and the list is read again, because a failed request leaves the cache alone.
const EditReadingDialog = ({
  id,
  energyType,
  reading,
  onClose,
  onSaved,
}: EditReadingDialogProps) => {
  const { t, i18n } = useTranslation('consumption')
  const errorText = useErrorText()
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const dispatch = useAppDispatch()
  const titleId = useId()
  const mountedRef = useMounted()
  const [edit, { isLoading }] = useEditConsumptionReadingMutation()
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const { control, handleSubmit, setError } = useForm<EditReadingInput, unknown, EditReadingValues>(
    {
      resolver: zodResolver(editReadingSchema),
      defaultValues: { kwh: formatPermittedPower(reading.kwh, i18n.resolvedLanguage, false) },
    },
  )

  const onValid = async (values: EditReadingValues) => {
    setFailure(null)
    const result = await edit({
      id,
      editReadingRequest: { energyType, startUtc: reading.startUtc, kwh: toKwh(values.kwh) },
    })
    if (!mountedRef.current) {
      return
    }
    if (!('error' in result)) {
      onSaved(result.data)
      return
    }
    if (errorCode(result.error) === 'Consumption.ReadingNotFound') {
      dispatch(api.util.invalidateTags([{ type: 'Reading', id }]))
      setFailure({ error: result.error })
      return
    }
    if (!applyFieldErrors(result.error, ['kwh'], setError)) {
      setFailure({ error: result.error })
    }
  }

  return (
    <Dialog
      open
      fullScreen={fullScreen}
      fullWidth
      maxWidth="sm"
      aria-labelledby={titleId}
      slotProps={{ paper: { 'aria-busy': isLoading } }}
      onClose={() => {
        if (!isLoading) {
          onClose()
        }
      }}
    >
      <DialogTitle id={titleId}>
        {t('readings.edit.title', {
          time: formatVilniusSampleTime(reading.startUtc, i18n.resolvedLanguage),
        })}
      </DialogTitle>
      <Box
        component="form"
        noValidate
        onSubmit={(event: SyntheticEvent) => {
          void handleSubmit(onValid)(event)
        }}
        sx={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0 }}
      >
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <FormTextField
              control={control}
              name="kwh"
              label={t('readings.edit.kwh')}
              autoComplete="off"
              autoFocus
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
            />
            {failure ? (
              <Alert severity="error">
                {errorCode(failure.error) === 'Consumption.ReadingNotFound'
                  ? t('readings.gone')
                  : errorText(failure.error)}
              </Alert>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={isLoading} onClick={onClose}>
            {t('readings.edit.cancel')}
          </Button>
          <Button type="submit" variant="outlined" loading={isLoading}>
            {t('readings.edit.save')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}

export default EditReadingDialog
