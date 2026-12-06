import Button from '@mui/material/Button'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import { useTheme } from '@mui/material/styles'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { EnergyType, ReadingResponse, ReadingsPageResponse } from '@wattwise/api-client'
import type { ReadingRange } from '../schemas/reading-range-schema'
import {
  formatVilniusDay,
  formatVilniusSampleTime,
  vilniusDayOf,
} from '../utils/format-vilnius-time'
import DeleteReadingDialog from './delete-reading-dialog'
import EditReadingDialog from './edit-reading-dialog'
import ReadingsEmpty from './readings-empty'
import ReadingsTable from './readings-table'
import type { ReadingsPageState } from './readings-page'
import type { ReadingsTablePage } from './readings-table'

/** Pages of 1000 readings loaded at once: 10,000 rows. The rest needs a shorter range. */
const maxPages = 10

export interface ReadingsListProps {
  id: string
  energyType: EnergyType
  /** The applied range. */
  range: ReadingRange
  /** The first page's answer: the totals and the stored extent. */
  first: ReadingsPageResponse
  onAdd: () => void
  onDeleteRange: () => void
  /** Moves the range to the last day with readings. */
  onGoToLast: (day: string) => void
  /** Moves the focus to the From field. */
  onChangeRange: () => void
  /** A write succeeded: the notice text. */
  onNotice: (text: string) => void
  /** A deleted row's button is gone: the focus goes to the region's heading. */
  onRowDeleted: () => void
}

type Dialog = { kind: 'edit' | 'delete'; reading: ReadingResponse } | null

const sameState = (a: ReadingsPageState | undefined, b: ReadingsPageState | undefined): boolean => {
  if (a === undefined || b === undefined) {
    return a === b
  }
  if (a.status !== 'data' || b.status !== 'data') {
    return a.status === b.status
  }
  return a.count === b.count && a.nextCursor === b.nextCursor && a.lastDay === b.lastDay
}

// The summary, the actions and the table of one energy type over one range. The page keys it by
// type and range, so a change of either starts again from the first page.
const ReadingsList = ({
  id,
  energyType,
  range,
  first,
  onAdd,
  onDeleteRange,
  onGoToLast,
  onChangeRange,
  onNotice,
  onRowDeleted,
}: ReadingsListProps) => {
  const { t, i18n } = useTranslation('consumption')
  const theme = useTheme()
  const compact = useMediaQuery(theme.breakpoints.down('sm'))
  const language = i18n.resolvedLanguage
  const [pagesShown, setPagesShown] = useState(1)
  const [pageStates, setPageStates] = useState<Record<number, ReadingsPageState | undefined>>({})
  const [menu, setMenu] = useState<{ reading: ReadingResponse; anchor: HTMLElement } | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  // The row button the menu came from, to give the focus back to it when a dialog closes.
  const anchorRef = useRef<HTMLElement | null>(null)
  const menuId = useId()

  const onPageState = useCallback((index: number, state: ReadingsPageState | undefined) => {
    setPageStates((previous) =>
      sameState(previous[index], state) ? previous : { ...previous, [index]: state },
    )
  }, [])
  const onOpenMenu = useCallback((reading: ReadingResponse, anchor: HTMLElement) => {
    anchorRef.current = anchor
    setMenu({ reading, anchor })
  }, [])

  const number = new Intl.NumberFormat(language)
  const total = first.totalReadings
  // The pages shown: up to `pagesShown`, but a page only exists while the one before it has data and
  // a cursor, so a write that shrinks the chain (or a page that failed) shortens it by itself, and
  // Load more continues from the real end.
  const pages: ReadingsTablePage[] = [{ index: 1, cursor: undefined, previousDay: undefined }]
  let shown = 0
  for (let index = 1; index <= pagesShown; index += 1) {
    const state = pageStates[index]
    if (state?.status === 'data') {
      shown += state.count
    }
    if (index === pagesShown || state?.status !== 'data' || state.nextCursor === null) {
      break
    }
    pages.push({ index: index + 1, cursor: state.nextCursor, previousDay: state.lastDay })
  }
  const pageCount = pages.length
  const lastPage = pageStates[pageCount]
  const hasMore = lastPage?.status === 'data' && lastPage.nextCursor !== null
  // While the page just asked for loads, "Load more" stays in the tree (and does nothing): a button
  // that left the tree would drop the keyboard focus on the page body (2.4.3). A page that failed
  // shows its own error and retry, so it isn't "loading".
  const loadingMore = pageCount > 1 && (lastPage === undefined || lastPage.status === 'loading')
  const lastDay = first.lastStartUtc === null ? undefined : vilniusDayOf(first.lastStartUtc)
  const atLastDay = lastDay !== undefined && range.from === lastDay && range.to === lastDay
  const timeOf = (reading: ReadingResponse) => formatVilniusSampleTime(reading.startUtc, language)

  // The row button that opened the menu says so (4.1.2). The rows are memoised, so the attributes
  // go on the one open button directly instead of through props that would render every row again.
  useEffect(() => {
    const anchor = menu?.anchor
    if (anchor === undefined) {
      return undefined
    }
    anchor.setAttribute('aria-expanded', 'true')
    anchor.setAttribute('aria-controls', menuId)
    return () => {
      anchor.removeAttribute('aria-expanded')
      anchor.removeAttribute('aria-controls')
    }
  }, [menu?.anchor, menuId])

  // Where the focus goes when the Load more button it is on leaves the tree: the last page arrived,
  // so the table's scroll region takes it, or the cap replaced the button, so the cap message's
  // button does. Without this it would fall to the page body (2.4.3). The focus moves only when it
  // really fell to the body: a blur to another element, or to nothing while the button is still in
  // the page (a click on empty space), ends the wait; a blur from the button leaving does not.
  const regionRef = useRef<HTMLDivElement>(null)
  const capButtonRef = useRef<HTMLButtonElement>(null)
  const loadMoreFocusedRef = useRef(false)
  const showLoadMore = (hasMore || loadingMore) && pageCount < maxPages
  const showCap = hasMore && pageCount >= maxPages
  const waitingAtCap =
    pageCount >= maxPages && (lastPage === undefined || lastPage.status === 'loading')
  useEffect(() => {
    if (!loadMoreFocusedRef.current) {
      return
    }
    const active = document.activeElement
    const fellToBody = active === null || active === document.body
    if (showCap) {
      loadMoreFocusedRef.current = false
      if (fellToBody) {
        capButtonRef.current?.focus()
      }
    } else if (!showLoadMore && !waitingAtCap) {
      loadMoreFocusedRef.current = false
      if (fellToBody) {
        regionRef.current?.focus()
      }
    }
  }, [showLoadMore, showCap, waitingAtCap])

  // The focus timer of closeDialog, cleared when the list goes away.
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(
    () => () => {
      clearTimeout(focusTimerRef.current)
    },
    [],
  )

  // Edit and Cancel: the row's button is still there and gets the focus back. A delete has its own
  // path (`setDialog(null)` and `onRowDeleted`), because the deleted row's button is gone and the
  // region's heading takes the focus.
  const closeDialog = () => {
    setDialog(null)
    // The row menu has already closed when the dialog opens, so MUI's own focus restore wouldn't
    // land on the row's Actions button in a browser: after the dialog has closed, the button gets
    // the focus here.
    clearTimeout(focusTimerRef.current)
    focusTimerRef.current = setTimeout(() => {
      if (anchorRef.current?.isConnected === true) {
        anchorRef.current.focus()
      }
    }, 0)
  }

  return (
    <Stack spacing={2}>
      <Stack spacing={0.5}>
        <Typography aria-live="polite">
          {t('readings.summary', {
            count: total,
            shown: number.format(shown),
            total: number.format(total),
          })}
        </Typography>
        {first.firstStartUtc !== null && first.lastStartUtc !== null ? (
          <Typography variant="body2" color="text.secondary">
            {t('readings.extent', {
              from: formatVilniusDay(first.firstStartUtc, language),
              to: formatVilniusDay(first.lastStartUtc, language),
            })}
          </Typography>
        ) : null}
      </Stack>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Button variant="outlined" onClick={onAdd}>
          {t('readings.add')}
        </Button>
        <Button variant="outlined" disabled={total === 0} onClick={onDeleteRange}>
          {t('readings.deleteRange')}
        </Button>
        {lastDay === undefined || atLastDay ? null : (
          <Button
            onClick={() => {
              onGoToLast(lastDay)
            }}
          >
            {t('readings.goToLast')}
          </Button>
        )}
      </Stack>
      {total === 0 ? (
        <ReadingsEmpty kind="range" energyType={energyType} />
      ) : (
        <>
          <ReadingsTable
            id={id}
            energyType={energyType}
            range={range}
            pages={pages}
            compact={compact}
            onPageState={onPageState}
            onOpenMenu={onOpenMenu}
            regionRef={regionRef}
          />
          {showLoadMore ? (
            <Button
              variant="outlined"
              sx={{ alignSelf: 'flex-start' }}
              onFocus={() => {
                loadMoreFocusedRef.current = true
              }}
              onBlur={(event) => {
                const button = event.currentTarget
                if (event.relatedTarget !== null) {
                  loadMoreFocusedRef.current = false
                } else {
                  // Still in the page a tick later: the user clicked elsewhere. Gone: it left.
                  queueMicrotask(() => {
                    if (button.isConnected) {
                      loadMoreFocusedRef.current = false
                    }
                  })
                }
              }}
              onClick={() => {
                if (hasMore) {
                  setPagesShown(pageCount + 1)
                }
              }}
            >
              {t('readings.loadMore')}
            </Button>
          ) : null}
          {showCap ? (
            <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
              <Typography>
                {t('readings.capped', {
                  shown: number.format(shown),
                  total: number.format(total),
                })}
              </Typography>
              <Button ref={capButtonRef} onClick={onChangeRange}>
                {t('readings.range.change')}
              </Button>
            </Stack>
          ) : null}
        </>
      )}
      <Menu
        open={menu !== null}
        anchorEl={menu?.anchor}
        slotProps={{ list: { id: menuId, 'aria-label': t('readings.table.actions') } }}
        onClose={() => {
          setMenu(null)
        }}
      >
        <MenuItem
          onClick={() => {
            if (menu !== null) {
              setDialog({ kind: 'edit', reading: menu.reading })
            }
            setMenu(null)
          }}
        >
          {t('object.edit')}
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (menu !== null) {
              setDialog({ kind: 'delete', reading: menu.reading })
            }
            setMenu(null)
          }}
        >
          {t('object.delete')}
        </MenuItem>
      </Menu>
      {dialog?.kind === 'edit' ? (
        <EditReadingDialog
          id={id}
          energyType={energyType}
          reading={dialog.reading}
          onClose={closeDialog}
          onSaved={(saved) => {
            onNotice(t('readings.notice.edited', { time: timeOf(saved) }))
            closeDialog()
          }}
        />
      ) : null}
      {dialog?.kind === 'delete' ? (
        <DeleteReadingDialog
          id={id}
          energyType={energyType}
          reading={dialog.reading}
          onClose={closeDialog}
          onDeleted={() => {
            onNotice(t('readings.notice.deleted', { time: timeOf(dialog.reading) }))
            setDialog(null)
            onRowDeleted()
          }}
        />
      ) : null}
    </Stack>
  )
}

export default ReadingsList
