import Box from '@mui/material/Box'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { ImportSampleResponse } from '@wattwise/api-client'
import { formatVilniusSampleTime } from '../utils/format-vilnius-time'

export interface ConflictSamplesProps {
  samples: ImportSampleResponse[]
}

// Examples of readings that differ: a table from 600px, a stacked list under it, where four
// columns don't fit the dialog without scrolling sideways.
const ConflictSamples = ({ samples }: ConflictSamplesProps) => {
  const { t, i18n } = useTranslation('consumption')
  const theme = useTheme()
  const stacked = useMediaQuery(theme.breakpoints.down('sm'))
  const captionId = useId()
  const language = i18n.resolvedLanguage
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 3 })
  const stored = (sample: ImportSampleResponse) =>
    `${number.format(sample.storedKwh)}${
      sample.storedSource === 'manual' ? ` (${t('import.conflict.manualEdit')})` : ''
    }`

  if (stacked) {
    return (
      <div>
        <Typography id={captionId} variant="h3" component="p">
          {t('import.conflict.samplesCaption')}
        </Typography>
        <ul aria-labelledby={captionId}>
          {samples.map((sample) => (
            <li key={`${sample.energyType}${sample.startUtc}`}>
              <Typography>
                {sample.energyType}, {formatVilniusSampleTime(sample.startUtc, language)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t(
                  sample.storedSource === 'manual'
                    ? 'import.conflict.sampleLineManual'
                    : 'import.conflict.sampleLine',
                  {
                    stored: number.format(sample.storedKwh),
                    file: number.format(sample.fileKwh),
                  },
                )}
              </Typography>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <TableContainer role="region" tabIndex={0} aria-label={t('import.conflict.samplesCaption')}>
      <Table size="small">
        <Box component="caption" sx={{ '&&': { captionSide: 'top' } }}>
          {t('import.conflict.samplesCaption')}
        </Box>
        <TableHead>
          <TableRow>
            <TableCell>{t('import.conflict.energyType')}</TableCell>
            <TableCell>{t('import.conflict.time')}</TableCell>
            <TableCell align="right">{t('import.conflict.stored')}</TableCell>
            <TableCell align="right">{t('import.conflict.file')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {samples.map((sample) => (
            <TableRow key={`${sample.energyType}${sample.startUtc}`}>
              <TableCell>{sample.energyType}</TableCell>
              <TableCell>{formatVilniusSampleTime(sample.startUtc, language)}</TableCell>
              <TableCell align="right">{stored(sample)}</TableCell>
              <TableCell align="right">{number.format(sample.fileKwh)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

export default ConflictSamples
