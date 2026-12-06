import { zodResolver } from '@hookform/resolvers/zod'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import FormControl from '@mui/material/FormControl'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormLabel from '@mui/material/FormLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Stack from '@mui/material/Stack'
import { useEffect, useId } from 'react'
import type { SyntheticEvent } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { EnergyType } from '@wattwise/api-client'
import { FormTextField } from '@wattwise/ui'
import applyFieldErrors from '@/utils/apply-field-errors'
import { readingRangeSchema } from '../schemas/reading-range-schema'
import type {
  ReadingRange,
  ReadingRangeInput,
  ReadingRangeValues,
} from '../schemas/reading-range-schema'

export interface ReadingsControlsProps {
  energyType: EnergyType
  onEnergyTypeChange: (energyType: EnergyType) => void
  /** The range the table shows. */
  range: ReadingRange
  /** The user chose another range. */
  onApply: (range: ReadingRange) => void
  /** The error of the list request: a field error of the API marks From and To. */
  serverError: unknown
  /** The id of the From input, so the page can move the focus to it. */
  fromId: string
}

// The energy type as a segmented choice and the range as two native date fields with a Show
// button, so typing a date doesn't refetch per keystroke. The schema mirrors the API's rules.
const ReadingsControls = ({
  energyType,
  onEnergyTypeChange,
  range,
  onApply,
  serverError,
  fromId,
}: ReadingsControlsProps) => {
  const { t, i18n } = useTranslation('consumption')
  const legendId = useId()
  const { control, handleSubmit, setError } = useForm<
    ReadingRangeInput,
    unknown,
    ReadingRangeValues
  >({
    resolver: zodResolver(readingRangeSchema),
    // The fields follow the range when the page moves it (Go to the last day).
    values: range,
  })

  useEffect(() => {
    if (serverError !== undefined) {
      applyFieldErrors(serverError, ['from', 'to'], setError)
    }
  }, [serverError, setError])

  const dateField = {
    autoComplete: 'off',
    type: 'date',
    slotProps: {
      inputLabel: { shrink: true },
      htmlInput: { lang: i18n.resolvedLanguage },
    },
  } as const

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <FormControl>
            <FormLabel id={legendId}>{t('readings.energyType.legend')}</FormLabel>
            <RadioGroup
              row
              aria-labelledby={legendId}
              value={energyType}
              onChange={(_event, value) => {
                onEnergyTypeChange(value === 'P-' ? 'P-' : 'P+')
              }}
            >
              <FormControlLabel
                value="P+"
                control={<Radio />}
                label={t('readings.energyType.P+')}
              />
              <FormControlLabel
                value="P-"
                control={<Radio />}
                label={t('readings.energyType.P-')}
              />
            </RadioGroup>
          </FormControl>
          <Box
            component="form"
            noValidate
            aria-label={t('readings.range.label')}
            onSubmit={(event: SyntheticEvent) => {
              void handleSubmit((values) => {
                onApply({ from: values.from, to: values.to })
              })(event)
            }}
          >
            {/* `direction`, not `sx` flexDirection: Stack spaces its children from `direction`. */}
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              sx={{ alignItems: { sm: 'flex-start' } }}
            >
              <FormTextField
                {...dateField}
                id={fromId}
                control={control}
                name="from"
                label={t('readings.range.from')}
              />
              <FormTextField
                {...dateField}
                control={control}
                name="to"
                label={t('readings.range.to')}
              />
              <Button
                type="submit"
                variant="outlined"
                // From 600px the button is as tall as the 56px date fields beside it.
                sx={(theme) => ({
                  flexShrink: 0,
                  [theme.breakpoints.up('sm')]: { height: theme.spacing(7) },
                })}
              >
                {t('readings.range.show')}
              </Button>
            </Stack>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  )
}

export default ReadingsControls
