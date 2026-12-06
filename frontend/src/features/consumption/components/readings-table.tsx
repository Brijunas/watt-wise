import Box from '@mui/material/Box'
import Table from '@mui/material/Table'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { EnergyType, ReadingResponse } from '@wattwise/api-client'
import type { ReadingRange } from '../schemas/reading-range-schema'
import visuallyHiddenSx from '../utils/visually-hidden-sx'
import ReadingsPage from './readings-page'
import type { ReadingsPageState } from './readings-page'

export interface ReadingsTablePage {
  /** The page's place in the chain, from 1. */
  index: number
  /** The previous page's `nextCursor`; the first page has none. */
  cursor: string | undefined
  /** The Vilnius day the previous page ended on. */
  previousDay: string | undefined
}

export interface ReadingsTableProps {
  id: string
  energyType: EnergyType
  range: ReadingRange
  /** The pages to show, in order; each starts where the one before ended. */
  pages: ReadingsTablePage[]
  compact: boolean
  onPageState: (index: number, state: ReadingsPageState | undefined) => void
  onOpenMenu: (reading: ReadingResponse, anchor: HTMLElement) => void
  /** The scroll region, so the list can move the focus to it. */
  regionRef: RefObject<HTMLDivElement | null>
}

// The readings as one table inside its own scrolling box: the fixed layout keeps an appended page
// from measuring the earlier rows again. The pages are table bodies, one memoised component each.
const ReadingsTable = ({
  id,
  energyType,
  range,
  pages,
  compact,
  onPageState,
  onOpenMenu,
  regionRef,
}: ReadingsTableProps) => {
  const { t } = useTranslation('consumption')
  return (
    <TableContainer
      ref={regionRef}
      role="region"
      tabIndex={0}
      aria-label={t('readings.table.label')}
      // The box is the containing block of the hidden Actions header, which is `position: absolute`:
      // without it the span sits outside the box and the whole page scrolls sideways.
      sx={{ position: 'relative' }}
    >
      {/* Fixed layout, so an appended page doesn't measure the earlier rows again, with column widths
          and a minimum width in rem: at a large text size the table is wider than its box and the
          box scrolls, instead of squeezing the columns to a character a line. */}
      {/* Cells pad 8px sideways under 600px: at 320px and normal text the time column then holds the
          longest word of a source ("Importuotas") whole. */}
      <Table
        size="small"
        sx={{
          tableLayout: 'fixed',
          minWidth: compact ? '18rem' : '30rem',
          '& th, & td': { px: { xs: 1, sm: 2 } },
        }}
      >
        <TableHead>
          <TableRow>
            <TableCell scope="col">{t('readings.table.time')}</TableCell>
            <TableCell scope="col" align="right" sx={{ width: compact ? '6rem' : '7rem' }}>
              {t('readings.table.kwh')}
            </TableCell>
            {compact ? null : (
              <TableCell scope="col" sx={{ width: '10rem' }}>
                {t('readings.table.source')}
              </TableCell>
            )}
            <TableCell scope="col" sx={{ width: compact ? '4rem' : '4.5rem' }}>
              <Box component="span" sx={visuallyHiddenSx}>
                {t('readings.table.actions')}
              </Box>
            </TableCell>
          </TableRow>
        </TableHead>
        {pages.map((page) => (
          <ReadingsPage
            key={page.index}
            id={id}
            energyType={energyType}
            range={range}
            cursor={page.cursor}
            index={page.index}
            previousDay={page.previousDay}
            compact={compact}
            onState={onPageState}
            onOpenMenu={onOpenMenu}
          />
        ))}
      </Table>
    </TableContainer>
  )
}

export default ReadingsTable
