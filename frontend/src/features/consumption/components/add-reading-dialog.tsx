import { zodResolver } from '@hookform/resolvers/zod'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControl from '@mui/material/FormControl'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormLabel from '@mui/material/FormLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Stack from '@mui/material/Stack'
import { useTheme } from '@mui/material/styles'
import TextField from '@mui/material/TextField'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useAddConsumptionReadingMutation } from '@wattwise/api-client'
import type { EnergyType, ManualReadingOutcome } from '@wattwise/api-client'
import { decodeValidationMessage } from '@wattwise/core'
import { FormTextField, useErrorText, useMounted } from '@wattwise/ui'
import applyFieldErrors from '@/utils/apply-field-errors'
import { addReadingSchema, toKwh } from '../schemas/reading-schema'
import type { AddReadingInput, AddReadingValues } from '../schemas/reading-schema'
import { formatVilniusTime } from '../utils/format-vilnius-time'
import type { Resolution } from '../utils/predominant-resolution'
import vilniusDaySlots, { isClockChangeDay } from '../utils/vilnius-day-slots'

export interface AddReadingDialogProps {
  id: string
  energyType: EnergyType
  /** The day the form opens on: the shown range's last day. */
  defaultDate: string
  defaultResolution: Resolution
  onClose: () => void
  /** The server stored the reading (added it or replaced one). */
  onAdded: (outcome: Exclude<ManualReadingOutcome, 'unchanged'>, startUtc: string) => void
}

// Adds one reading by hand. The time is a choice from the day's real slots, computed from UTC, so a
// day with a clock change offers 23 or 25 hours (92 or 100 quarters) and the repeated hour shows
// both times with their zone names. Overwrite is the default; "Keep stored" that finds a stored
// reading writes nothing, and the dialog stays open to say so.
const AddReadingDialog = ({
  id,
  energyType,
  defaultDate,
  defaultResolution,
  onClose,
  onAdded,
}: AddReadingDialogProps) => {
  const { t, i18n } = useTranslation('consumption')
  const { t: tValidation } = useTranslation('validation')
  const errorText = useErrorText()
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const titleId = useId()
  const resolutionLegendId = useId()
  const policyLegendId = useId()
  const mountedRef = useMounted()
  const unchangedRef = useRef<HTMLDivElement>(null)
  const [add, { isLoading }] = useAddConsumptionReadingMutation()
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const [unchanged, setUnchanged] = useState(false)
  const language = i18n.resolvedLanguage
  const { control, handleSubmit, setError, setValue, getValues } = useForm<
    AddReadingInput,
    unknown,
    AddReadingValues
  >({
    resolver: zodResolver(addReadingSchema),
    defaultValues: {
      date: defaultDate,
      resolutionMinutes: String(defaultResolution) as '15' | '60',
      startUtc: '',
      kwh: '',
      conflictPolicy: 'overwrite',
    },
  })
  const date = useWatch({ control, name: 'date' })
  const resolutionMinutes = useWatch({ control, name: 'resolutionMinutes' })
  const slots = useMemo(
    () => vilniusDaySlots(date, Number(resolutionMinutes)),
    [date, resolutionMinutes],
  )
  const withZone = useMemo(() => isClockChangeDay(date), [date])

  // The chosen slot follows the day and the resolution: it stays when the new list has it, else
  // it is the first of the day.
  useEffect(() => {
    const current = getValues('startUtc')
    if (!slots.includes(current)) {
      setValue('startUtc', slots[0] ?? '')
    }
  }, [slots, getValues, setValue])

  useEffect(() => {
    if (unchanged) {
      unchangedRef.current?.focus()
    }
  }, [unchanged])

  const onValid = async (values: AddReadingValues) => {
    setFailure(null)
    setUnchanged(false)
    const result = await add({
      id,
      addReadingRequest: {
        energyType,
        startUtc: values.startUtc,
        resolutionMinutes: Number(values.resolutionMinutes),
        kwh: toKwh(values.kwh),
        conflictPolicy: values.conflictPolicy,
      },
    })
    if (!mountedRef.current) {
      return
    }
    if ('error' in result) {
      if (!applyFieldErrors(result.error, ['startUtc', 'kwh'], setError)) {
        setFailure({ error: result.error })
      }
      return
    }
    if (result.data.outcome === 'unchanged') {
      setUnchanged(true)
      return
    }
    onAdded(result.data.outcome, values.startUtc)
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
      <DialogTitle id={titleId}>{t('readings.addDialog.title')}</DialogTitle>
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
              name="date"
              type="date"
              label={t('readings.addDialog.date')}
              autoComplete="off"
              autoFocus
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { lang: language } }}
            />
            <Controller
              control={control}
              name="resolutionMinutes"
              render={({ field }) => (
                <FormControl>
                  <FormLabel id={resolutionLegendId}>
                    {t('readings.addDialog.resolution')}
                  </FormLabel>
                  <RadioGroup
                    row
                    aria-labelledby={resolutionLegendId}
                    value={field.value}
                    onChange={(_event, value) => {
                      field.onChange(value === '15' ? '15' : '60')
                    }}
                  >
                    <FormControlLabel
                      value="15"
                      control={<Radio />}
                      label={t('readings.addDialog.minutes15')}
                    />
                    <FormControlLabel
                      value="60"
                      control={<Radio />}
                      label={t('readings.addDialog.minutes60')}
                    />
                  </RadioGroup>
                </FormControl>
              )}
            />
            <Controller
              control={control}
              name="startUtc"
              render={({ field, fieldState }) => {
                const message =
                  fieldState.error === undefined
                    ? undefined
                    : decodeValidationMessage(fieldState.error.message)
                return (
                  <TextField
                    select
                    fullWidth
                    label={t('readings.addDialog.time')}
                    name={field.name}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    inputRef={field.ref}
                    error={message !== undefined}
                    helperText={
                      message === undefined
                        ? undefined
                        : tValidation(message.key, message.params ?? {})
                    }
                    slotProps={{ select: { native: true } }}
                  >
                    {slots.map((slot) => (
                      <option key={slot} value={slot}>
                        {formatVilniusTime(slot, language, withZone)}
                      </option>
                    ))}
                  </TextField>
                )
              }}
            />
            <FormTextField
              control={control}
              name="kwh"
              label={t('readings.addDialog.kwh')}
              autoComplete="off"
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
            />
            <Controller
              control={control}
              name="conflictPolicy"
              render={({ field }) => (
                <FormControl>
                  <FormLabel id={policyLegendId}>{t('readings.addDialog.policy')}</FormLabel>
                  <RadioGroup
                    aria-labelledby={policyLegendId}
                    value={field.value}
                    onChange={(_event, value) => {
                      field.onChange(value === 'fillMissing' ? 'fillMissing' : 'overwrite')
                    }}
                  >
                    <FormControlLabel
                      value="overwrite"
                      control={<Radio />}
                      label={t('readings.addDialog.overwrite')}
                    />
                    <FormControlLabel
                      value="fillMissing"
                      control={<Radio />}
                      label={t('readings.addDialog.fillMissing')}
                    />
                  </RadioGroup>
                </FormControl>
              )}
            />
            {unchanged ? (
              <Alert severity="info">
                <div ref={unchangedRef} tabIndex={-1}>
                  {t('readings.addDialog.unchanged')}
                </div>
              </Alert>
            ) : null}
            {failure ? <Alert severity="error">{errorText(failure.error)}</Alert> : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={isLoading} onClick={onClose}>
            {t('readings.addDialog.cancel')}
          </Button>
          <Button type="submit" variant="outlined" loading={isLoading}>
            {t('readings.addDialog.submit')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}

export default AddReadingDialog
