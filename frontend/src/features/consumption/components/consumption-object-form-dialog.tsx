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
import {
  useCreateConsumptionObjectMutation,
  useUpdateConsumptionObjectMutation,
} from '@wattwise/api-client'
import type { ConsumptionObjectResponse } from '@wattwise/api-client'
import { encodeValidationMessage, errorCode } from '@wattwise/core'
import { FormTextField, useErrorText, useMounted } from '@wattwise/ui'
import applyFieldErrors from '@/utils/apply-field-errors'
import formatPermittedPower from '../utils/format-permitted-power'
import { consumptionObjectSchema, toPermittedPowerKw } from '../schemas/consumption-object-schema'
import type {
  ConsumptionObjectInput,
  ConsumptionObjectValues,
} from '../schemas/consumption-object-schema'

export interface ConsumptionObjectFormDialogProps {
  /** The object to edit; without it the dialog creates one. */
  object?: ConsumptionObjectResponse
  onClose: () => void
  /** The server saved the object. */
  onSaved: (saved: ConsumptionObjectResponse) => void
}

// The create and edit form of an object, in a dialog (full screen under 600px). The page renders it
// only while open, so every opening starts from the object's current values. An update is a full
// replace, so name and permitted power are always sent together.
const ConsumptionObjectFormDialog = ({
  object,
  onClose,
  onSaved,
}: ConsumptionObjectFormDialogProps) => {
  const { t, i18n } = useTranslation('consumption')
  const errorText = useErrorText()
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const titleId = useId()
  const mountedRef = useMounted()
  const [create, createState] = useCreateConsumptionObjectMutation()
  const [update, updateState] = useUpdateConsumptionObjectMutation()
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const busy = createState.isLoading || updateState.isLoading
  const { control, handleSubmit, setError } = useForm<
    ConsumptionObjectInput,
    unknown,
    ConsumptionObjectValues
  >({
    resolver: zodResolver(consumptionObjectSchema),
    defaultValues: {
      name: object?.name ?? '',
      permittedPowerKw:
        object?.permittedPowerKw == null
          ? ''
          : formatPermittedPower(object.permittedPowerKw, i18n.resolvedLanguage, false),
    },
  })

  const onValid = async (values: ConsumptionObjectValues) => {
    setFailure(null)
    const body = {
      name: values.name,
      permittedPowerKw: toPermittedPowerKw(values.permittedPowerKw),
    }
    const result =
      object === undefined ? await create({ body }) : await update({ id: object.id, body })
    // The page is gone (signed out, navigated away): nothing to show or open.
    if (!mountedRef.current) {
      return
    }
    if (!('error' in result)) {
      onSaved(result.data)
      return
    }
    const code = errorCode(result.error)
    if (code === 'Consumption.NameTaken') {
      setError('name', { message: encodeValidationMessage('nameTaken') }, { shouldFocus: true })
      return
    }
    if (!applyFieldErrors(result.error, ['name', 'permittedPowerKw'], setError)) {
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
      slotProps={{ paper: { 'aria-busy': busy } }}
      onClose={() => {
        if (!busy) {
          onClose()
        }
      }}
    >
      <DialogTitle id={titleId}>
        {object === undefined ? t('form.createTitle') : t('form.editTitle', { name: object.name })}
      </DialogTitle>
      {/* The form sits inside the dialog's paper, which keeps its dialog role. */}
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
              name="name"
              label={t('form.name')}
              autoComplete="off"
              autoFocus
            />
            <FormTextField
              control={control}
              name="permittedPowerKw"
              label={t('form.power')}
              autoComplete="off"
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
            />
            {failure ? <Alert severity="error">{errorText(failure.error)}</Alert> : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={onClose}>
            {t('form.cancel')}
          </Button>
          <Button type="submit" variant="contained" loading={busy}>
            {object === undefined ? t('form.create') : t('form.save')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}

export default ConsumptionObjectFormDialog
