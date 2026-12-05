import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { PermittedPowerChangeResponse } from '@wattwise/api-client'
import usePermittedPowerText from '../hooks/use-permitted-power-text'
import usePowerChangeText from '../hooks/use-power-change-text'
import type { EsoSummary } from '../parser/types'
import { formatVilniusDay } from '../utils/format-vilnius-time'
import hasRemovedData from '../utils/has-removed-data'
import ImportFixes from './import-fixes'

export interface ImportSummaryProps {
  summary: EsoSummary
  /** The permitted power change the dry run reported. */
  powerChange: PermittedPowerChangeResponse | null
  /** The import is saved: the power change is told in the past tense. */
  done: boolean
}

// What the parser found, in an inset panel below the circle: a line per series, the permitted power
// of the file, the permitted power change once the dry run knows it, and the fixes (unless the
// removal notice already listed them).
const ImportSummary = ({ summary, powerChange, done }: ImportSummaryProps) => {
  const { t, i18n } = useTranslation('consumption')
  const titleId = useId()
  const powerText = usePermittedPowerText()
  const powerChangeText = usePowerChangeText(done)
  const language = i18n.resolvedLanguage
  return (
    <Paper
      elevation={0}
      component="section"
      aria-labelledby={titleId}
      sx={{ p: 2, bgcolor: 'surface2', width: '100%' }}
    >
      <Stack spacing={1.5}>
        <Typography id={titleId} variant="h2" component="h2">
          {t('import.summary.title')}
        </Typography>
        {summary.series.map((series) => (
          <div key={series.energyType}>
            <Typography>
              {t('import.summary.series', {
                type: series.energyType,
                from: formatVilniusDay(series.firstStartUtc, language),
                to: formatVilniusDay(series.lastStartUtc, language),
                count: series.readings,
              })}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {[
                t('import.summary.resolution', { minutes: series.resolutionMinutes }),
                series.missingSlots > 0
                  ? t('import.summary.missing', { count: series.missingSlots })
                  : null,
                series.estimatedReadings > 0
                  ? t('import.summary.estimated', { count: series.estimatedReadings })
                  : null,
              ]
                .filter((part) => part !== null)
                .join(', ')}
            </Typography>
          </div>
        ))}
        {summary.permittedPowerKw !== null ? (
          <Typography>{powerText(summary.permittedPowerKw)}</Typography>
        ) : null}
        {summary.permittedPowerVaried ? (
          <Typography variant="body2" color="text.secondary">
            {t('import.summary.powerVaried')}
          </Typography>
        ) : null}
        {powerChange !== null ? <Typography>{powerChangeText(powerChange)}</Typography> : null}
        {hasRemovedData(summary.removed) ? null : <ImportFixes fixes={summary.fixes} />}
      </Stack>
    </Paper>
  )
}

export default ImportSummary
