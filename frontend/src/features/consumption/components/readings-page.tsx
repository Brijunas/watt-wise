import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableRow from '@mui/material/TableRow'
import { memo, useEffect, useMemo } from 'react'
import { useListConsumptionReadingsQuery } from '@wattwise/api-client'
import type { EnergyType, ReadingResponse } from '@wattwise/api-client'
import { PageLoading } from '@wattwise/ui'
import type { ReadingRange } from '../schemas/reading-range-schema'
import groupReadingsByDay from '../utils/group-readings-by-day'
import ReadingDayGroups from './reading-day-groups'
import QueryError from './query-error'

/**
 * What a page tells the table. With data: how many readings it holds, where the next page starts
 * and the Vilnius day it ends on (the next page's `previousDay`).
 */
export type ReadingsPageState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'data'; count: number; nextCursor: string | null; lastDay: string | undefined }

export interface ReadingsPageProps {
  id: string
  energyType: EnergyType
  range: ReadingRange
  /** Where this page starts, the previous page's `nextCursor`; the first page has none. */
  cursor: string | undefined
  /** This page's place in the chain, from 1. */
  index: number
  /** The Vilnius day the page before ended on. */
  previousDay: string | undefined
  compact: boolean
  /** Tells the table about the page; `undefined` when the page goes away. */
  onState: (index: number, state: ReadingsPageState | undefined) => void
  onOpenMenu: (reading: ReadingResponse, anchor: HTMLElement) => void
}

// One page of the readings, as table bodies. It owns its query, so a refetch after a write
// refreshes every page in place. The table gives it the previous page's current `nextCursor`, so
// after a refetch the chain stays continuous, with no gap or repeat. Every prop is a primitive or
// stable, so showing one more page leaves the earlier ones alone (memo).
const ReadingsPageContent = ({
  id,
  energyType,
  range,
  cursor,
  index,
  previousDay,
  compact,
  onState,
  onOpenMenu,
}: ReadingsPageProps) => {
  const { data, error, isLoading, refetch } = useListConsumptionReadingsQuery({
    id,
    energyType,
    from: range.from,
    to: range.to,
    cursor,
  })
  const groups = useMemo(
    () => groupReadingsByDay(data?.readings ?? [], previousDay),
    [data, previousDay],
  )
  const lastDay = groups[groups.length - 1]?.day ?? previousDay

  const status = data !== undefined ? 'data' : isLoading ? 'loading' : 'error'
  const count = data?.readings.length ?? 0
  const nextCursor = data?.nextCursor ?? null
  useEffect(() => {
    onState(index, status === 'data' ? { status, count, nextCursor, lastDay } : { status })
  }, [status, count, nextCursor, lastDay, index, onState])
  useEffect(
    () => () => {
      onState(index, undefined)
    },
    [index, onState],
  )

  if (data !== undefined) {
    return <ReadingDayGroups groups={groups} compact={compact} onOpenMenu={onOpenMenu} />
  }
  return (
    <TableBody>
      <TableRow>
        <TableCell colSpan={compact ? 3 : 4}>
          {isLoading ? (
            <PageLoading />
          ) : (
            <QueryError
              error={error}
              onRetry={() => {
                void refetch()
              }}
            />
          )}
        </TableCell>
      </TableRow>
    </TableBody>
  )
}

const ReadingsPage = memo(ReadingsPageContent)

export default ReadingsPage
