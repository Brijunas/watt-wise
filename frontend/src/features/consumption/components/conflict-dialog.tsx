import FormControl from '@mui/material/FormControl'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormLabel from '@mui/material/FormLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConflictPolicy, ImportReadingsResponse } from '@wattwise/api-client'
import usePowerChangeText from '../hooks/use-power-change-text'
import type { EsoSummary } from '../parser/types'
import { formatVilniusDay } from '../utils/format-vilnius-time'
import ConflictSamples from './conflict-samples'
import ImportDialog from './import-dialog'

export interface ConflictDialogProps {
  summary: EsoSummary
  result: ImportReadingsResponse
  circleRef: RefObject<HTMLElement | null>
  onImport: (policy: ConflictPolicy) => void
  onCancel: () => void
}

const counts = [
  'newReadings',
  'identicalReadings',
  'differingReadings',
  'differingManualReadings',
] as const

// The question when stored readings differ from the file: the dry run's counts and samples, the
// file's date range, the permitted power change and the policy (Overwrite is the default).
const ConflictDialog = ({
  summary,
  result,
  circleRef,
  onImport,
  onCancel,
}: ConflictDialogProps) => {
  const { t, i18n } = useTranslation('consumption')
  const powerChangeText = usePowerChangeText()
  const legendId = useId()
  const [policy, setPolicy] = useState<ConflictPolicy>('overwrite')
  const language = i18n.resolvedLanguage
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 3 })
  const starts = summary.series.map((series) => series.firstStartUtc).sort()
  const ends = summary.series.map((series) => series.lastStartUtc).sort()
  const first = starts[0]
  const last = ends[ends.length - 1]
  return (
    <ImportDialog
      title={t('import.conflict.title')}
      confirmLabel={t('import.conflict.import')}
      cancelLabel={t('import.conflict.cancel')}
      circleRef={circleRef}
      onConfirm={() => {
        onImport(policy)
      }}
      onCancel={onCancel}
    >
      <Stack spacing={2}>
        {first !== undefined && last !== undefined ? (
          <Typography>
            {t('import.conflict.range', {
              from: formatVilniusDay(first, language),
              to: formatVilniusDay(last, language),
            })}
          </Typography>
        ) : null}
        <Stack component="dl" spacing={0.5} sx={{ m: 0 }}>
          {counts.map((key) => (
            <Stack key={key} direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
              <Typography component="dt">{t(`import.conflict.${key}`)}</Typography>
              <Typography component="dd" sx={{ m: 0, fontWeight: 'fontWeightBold' }}>
                {number.format(result[key])}
              </Typography>
            </Stack>
          ))}
        </Stack>
        {result.permittedPowerChange !== null ? (
          <Typography>{powerChangeText(result.permittedPowerChange)}</Typography>
        ) : null}
        {/* The choice comes before the examples, so it is in view however many there are. */}
        <FormControl>
          <FormLabel id={legendId}>{t('import.conflict.legend')}</FormLabel>
          <RadioGroup
            aria-labelledby={legendId}
            value={policy}
            onChange={(_event, value) => {
              setPolicy(value === 'fillMissing' ? 'fillMissing' : 'overwrite')
            }}
          >
            <FormControlLabel
              value="overwrite"
              control={<Radio />}
              label={t('import.conflict.overwrite')}
            />
            <FormControlLabel
              value="fillMissing"
              control={<Radio />}
              label={t('import.conflict.fillMissing')}
            />
          </RadioGroup>
        </FormControl>
        {result.samples.length > 0 ? <ConflictSamples samples={result.samples} /> : null}
      </Stack>
    </ImportDialog>
  )
}

export default ConflictDialog
