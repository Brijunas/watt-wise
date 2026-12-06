import IconButton from '@mui/material/IconButton'
import MoreVertRounded from '@mui/icons-material/MoreVertRounded'
import { useTranslation } from 'react-i18next'
import type { ReadingResponse } from '@wattwise/api-client'
import { formatVilniusSampleTime } from '../utils/format-vilnius-time'

export interface ReadingRowActionsProps {
  reading: ReadingResponse
  /** Opens the page's one row menu on this reading, anchored on the button. */
  onOpen: (reading: ReadingResponse, anchor: HTMLElement) => void
}

// The button at the end of a row. Its name holds the reading's time, so a screen reader user can
// tell the rows' buttons apart.
const ReadingRowActions = ({ reading, onOpen }: ReadingRowActionsProps) => {
  const { t, i18n } = useTranslation('consumption')
  return (
    <IconButton
      aria-haspopup="menu"
      aria-label={t('readings.rowActions', {
        time: formatVilniusSampleTime(reading.startUtc, i18n.resolvedLanguage),
      })}
      onClick={(event) => {
        onOpen(reading, event.currentTarget)
      }}
    >
      <MoreVertRounded />
    </IconButton>
  )
}

export default ReadingRowActions
