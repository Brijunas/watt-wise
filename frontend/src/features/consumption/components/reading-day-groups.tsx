import Box from '@mui/material/Box'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReadingResponse } from '@wattwise/api-client'
import { formatVilniusDayLong, formatVilniusTime } from '../utils/format-vilnius-time'
import type { DayGroup } from '../utils/group-readings-by-day'
import { isClockChangeDay } from '../utils/vilnius-day-slots'
import ReadingRowActions from './reading-row-actions'

export interface ReadingDayGroupsProps {
  groups: DayGroup[]
  /** Under 600px the source folds into the time cell. */
  compact: boolean
  onOpenMenu: (reading: ReadingResponse, anchor: HTMLElement) => void
}

// The rows of one page, a table body per Vilnius day. A day header row (a row group header) names
// the day, so a row shows the time only; on a clock change day every row also shows the zone's
// name, which tells the two 03:00 apart. A day that continues from the page before has no header.
// Memoised: an append of the next page doesn't render these rows again.
const ReadingDayGroups = ({ groups, compact, onOpenMenu }: ReadingDayGroupsProps) => {
  const { t, i18n } = useTranslation('consumption')
  const language = i18n.resolvedLanguage
  // Always three decimals (the most a reading has), so the decimal points line up in the column.
  const number = new Intl.NumberFormat(language, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })
  const columns = compact ? 3 : 4
  const sourceText = (reading: ReadingResponse) => {
    const source = t(`readings.source.${reading.source}`)
    if (reading.quality !== 'estimated') {
      return source
    }
    // "Source, estimated": the comma stays with the source word, which never breaks, so a line
    // can't start with it.
    // `withComma` and `estimated` are two halves of one phrase, rendered in this order
    // ("Imported, estimated"): a translation must keep the comma in `withComma` and not reorder them.
    return (
      <>
        <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
          {t('readings.source.withComma', { source })}
        </Box>{' '}
        {t('readings.source.estimated')}
      </>
    )
  }

  return groups.map((group) => {
    const withZone = isClockChangeDay(group.day)
    const first = group.readings[0]
    return (
      <TableBody key={`${group.day}${first?.startUtc ?? ''}`}>
        {group.continued || first === undefined ? null : (
          <TableRow>
            <TableCell component="th" scope="rowgroup" colSpan={columns}>
              <Typography component="span" variant="h3">
                {formatVilniusDayLong(first.startUtc, language)}
              </Typography>
            </TableCell>
          </TableRow>
        )}
        {group.readings.map((reading) => (
          <TableRow key={reading.startUtc}>
            <TableCell component="th" scope="row">
              {/* A time never breaks across lines; the source under it may wrap. */}
              <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                {formatVilniusTime(reading.startUtc, language, withZone)}
              </Box>
              {compact ? (
                <Typography variant="body2" color="text.secondary">
                  {sourceText(reading)}
                </Typography>
              ) : null}
            </TableCell>
            <TableCell
              align="right"
              sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
            >
              {number.format(reading.kwh)}
            </TableCell>
            {compact ? null : <TableCell>{sourceText(reading)}</TableCell>}
            <TableCell align="right">
              <ReadingRowActions reading={reading} onOpen={onOpenMenu} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    )
  })
}

export default memo(ReadingDayGroups)
