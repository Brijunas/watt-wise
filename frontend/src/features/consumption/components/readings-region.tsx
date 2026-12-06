import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListConsumptionReadingsQuery } from '@wattwise/api-client'
import type { EnergyType, ManualReadingOutcome } from '@wattwise/api-client'
import { errorCode, errorFieldMessages } from '@wattwise/core'
import { PageLoading } from '@wattwise/ui'
import useReadingsOpeningRange from '../hooks/use-readings-opening-range'
import type { ReadingRange } from '../schemas/reading-range-schema'
import { formatVilniusSampleTime } from '../utils/format-vilnius-time'
import predominantResolution from '../utils/predominant-resolution'
import type { Resolution } from '../utils/predominant-resolution'
import { vilniusRangeContains } from '../utils/vilnius-day-slots'
import AddReadingDialog from './add-reading-dialog'
import DeleteReadingRangeDialog from './delete-reading-range-dialog'
import QueryError from './query-error'
import ReadingsControls from './readings-controls'
import ReadingsEmpty from './readings-empty'
import ReadingsList from './readings-list'
import StatusNotice from './status-notice'

export interface ReadingsRegionProps {
  /** The consumption object whose readings the region shows. */
  objectId: string
}

type Dialogs = 'add' | 'deleteRange' | null

interface Notice {
  /** A new id per notice, so the same text announces again. */
  id: number
  text: string
}

// A 400 that marks the From or To field: the controls show it, so no retry is offered.
const isRangeFieldError = (error: unknown): boolean => {
  if (errorCode(error) !== 'Validation.Failed') {
    return false
  }
  const messages = errorFieldMessages(error)
  return Object.hasOwn(messages, 'from') || Object.hasOwn(messages, 'to')
}

// The readings of one object: the energy type and range controls, the totals, the actions and the
// table. The region opens on the last Vilnius day that holds a reading; the range then stays where
// the user puts it, whatever a write does. A notice (a polite live region) says what a write did.
// Once the range is known the controls stay on screen whatever the list is doing, so a typed range
// and the focus survive a load, and a failed range can be changed.
const ReadingsRegion = ({ objectId }: ReadingsRegionProps) => {
  const { t, i18n } = useTranslation('consumption')
  const headingId = useId()
  const fromId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [energyType, setEnergyType] = useState<EnergyType>('P+')
  const [chosen, setChosen] = useState<ReadingRange | null>(null)
  const [dialog, setDialog] = useState<Dialogs>(null)
  const [notice, setNotice] = useState<Notice | undefined>(undefined)
  const [headingFocus, setHeadingFocus] = useState(0)
  const [seenResolution, setSeenResolution] = useState<Resolution | undefined>(undefined)

  const opening = useReadingsOpeningRange(objectId, energyType, chosen === null)
  const range = chosen ?? opening.range
  const first = useListConsumptionReadingsQuery(
    { id: objectId, energyType, from: range?.from ?? '', to: range?.to ?? '' },
    { skip: range === undefined },
  )
  const firstPage = first.currentData
  // The controls show the last range there was while another energy type's opening range settles,
  // so they (the radios included) never unmount on a type change.
  const [lastRange, setLastRange] = useState<ReadingRange | undefined>(undefined)
  if (range !== undefined && (lastRange?.from !== range.from || lastRange.to !== range.to)) {
    setLastRange(range)
  }
  const controlsRange = range ?? lastRange

  // The resolution the add dialog opens with: the readings in view, else the last ones seen (the
  // opening day's, at first), else hourly. The API has no per-object figure.
  const inView = predominantResolution(firstPage?.readings ?? [])
  if (inView !== undefined && inView !== seenResolution) {
    setSeenResolution(inView)
  }

  // After a delete the button that opened the dialog is gone: the heading takes the focus.
  useEffect(() => {
    if (headingFocus > 0) {
      headingRef.current?.focus()
    }
  }, [headingFocus])

  const closeDialog = () => {
    setDialog(null)
  }
  // A write's notice. The id changes each time, so the live region is made again and announces even
  // the text it showed last.
  const announce = (text: string) => {
    setNotice((previous) => ({ id: (previous?.id ?? 0) + 1, text }))
  }
  // Another range or type makes an earlier notice stale.
  const changeEnergyType = (next: EnergyType) => {
    setNotice(undefined)
    setEnergyType(next)
  }
  const changeRange = (next: ReadingRange) => {
    setNotice(undefined)
    setChosen(next)
  }
  const language = i18n.resolvedLanguage

  const heading = (
    <Typography ref={headingRef} component="h2" variant="h2" id={headingId} tabIndex={-1}>
      {t('object.readings')}
    </Typography>
  )

  let body
  if (controlsRange === undefined) {
    // Only the very first opening probe has no range at all, and so no controls.
    body =
      opening.error === undefined ? (
        <Stack aria-busy>
          <PageLoading />
        </Stack>
      ) : (
        <QueryError
          error={opening.error}
          onRetry={() => {
            void opening.refetch()
          }}
        />
      )
  } else {
    const addButton = (
      <Button
        variant="outlined"
        onClick={() => {
          setDialog('add')
        }}
      >
        {t('readings.add')}
      </Button>
    )
    let below
    if (range === undefined) {
      // The other energy type's opening range is settling: the controls stay, the list waits.
      below =
        opening.error === undefined ? (
          <PageLoading />
        ) : (
          <QueryError
            error={opening.error}
            onRetry={() => {
              void opening.refetch()
            }}
          />
        )
    } else if (firstPage === undefined) {
      below =
        first.error === undefined ? (
          <PageLoading />
        ) : isRangeFieldError(first.error) ? null : (
          <QueryError
            error={first.error}
            onRetry={() => {
              void first.refetch()
            }}
          />
        )
    } else if (firstPage.firstStartUtc === null) {
      below = (
        <ReadingsEmpty kind="none" energyType={energyType}>
          {addButton}
        </ReadingsEmpty>
      )
    } else {
      below = (
        <ReadingsList
          key={`${energyType}|${range.from}|${range.to}`}
          id={objectId}
          energyType={energyType}
          range={range}
          first={firstPage}
          onAdd={() => {
            setDialog('add')
          }}
          onDeleteRange={() => {
            setDialog('deleteRange')
          }}
          onGoToLast={(day) => {
            changeRange({ from: day, to: day })
            // The button leaves with the list, which starts again on the new range: the heading
            // takes the focus, as after a delete, so the user keeps their place in the region.
            setHeadingFocus((count) => count + 1)
          }}
          onChangeRange={() => {
            // The From input's ref belongs to react-hook-form (FormTextField takes no `inputRef`),
            // so the page reaches it by its id.
            document.getElementById(fromId)?.focus()
          }}
          onNotice={announce}
          onRowDeleted={() => {
            setHeadingFocus((count) => count + 1)
          }}
        />
      )
    }
    body = (
      <>
        <ReadingsControls
          energyType={energyType}
          onEnergyTypeChange={changeEnergyType}
          range={controlsRange}
          onApply={changeRange}
          serverError={first.error}
          fromId={fromId}
        />
        <Stack
          spacing={2}
          aria-busy={
            firstPage === undefined && first.error === undefined && opening.error === undefined
          }
        >
          {/* A refetch that failed keeps the rows on screen, so the error shows above them. */}
          {firstPage !== undefined && first.isError ? (
            <QueryError
              error={first.error}
              onRetry={() => {
                void first.refetch()
              }}
            />
          ) : null}
          {below}
        </Stack>
        {range !== undefined && firstPage !== undefined && dialog === 'add' ? (
          <AddReadingDialog
            id={objectId}
            energyType={energyType}
            defaultDate={range.to}
            defaultResolution={inView ?? seenResolution ?? 60}
            onClose={closeDialog}
            onAdded={(outcome: Exclude<ManualReadingOutcome, 'unchanged'>, startUtc) => {
              const time = formatVilniusSampleTime(startUtc, language)
              const text = t(
                outcome === 'added' ? 'readings.notice.added' : 'readings.notice.replaced',
                { time },
              )
              announce(
                vilniusRangeContains(range, startUtc)
                  ? text
                  : `${text} ${t('readings.notice.outsideRange')}`,
              )
              closeDialog()
            }}
          />
        ) : null}
        {range !== undefined && firstPage !== undefined && dialog === 'deleteRange' ? (
          <DeleteReadingRangeDialog
            id={objectId}
            energyType={energyType}
            range={range}
            total={firstPage.totalReadings}
            onClose={closeDialog}
            onDeleted={(deleted) => {
              announce(t('readings.notice.rangeDeleted', { count: deleted }))
              closeDialog()
              setHeadingFocus((count) => count + 1)
            }}
          />
        ) : null}
      </>
    )
  }

  return (
    <Stack component="section" spacing={2} aria-labelledby={headingId}>
      {heading}
      {/* Sticky: after a write far down a long list the notice stays in view, with the region. */}
      <StatusNotice key={notice?.id ?? 0} text={notice?.text} sticky />
      {body}
    </Stack>
  )
}

export default ReadingsRegion
