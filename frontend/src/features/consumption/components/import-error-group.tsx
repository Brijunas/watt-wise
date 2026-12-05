import Typography from '@mui/material/Typography'
import { useTranslation } from 'react-i18next'
import type { EsoErrorGroup, EsoErrorKind } from '../parser/types'

export interface ImportErrorGroupProps {
  group: EsoErrorGroup
}

// Errors about the file as a whole or its header line: their text says it all, so no count or lines.
const wholeFileKinds = new Set<EsoErrorKind>([
  'empty',
  'tooLarge',
  'badZip',
  'zipNotOneCsv',
  'unreadableText',
  'dailyExport',
  'monthlyExport',
  'notEsoFile',
  'missingColumns',
  'duplicateColumns',
  'noReadings',
])

// One kind of parser error: its text, how often and on which lines it was found, the column names
// for missing or duplicate columns, and the rows (energy type and time as written) for bad kWh.
// A whole-file kind shows its text alone.
const ImportErrorGroup = ({ group }: ImportErrorGroupProps) => {
  const { t, i18n } = useTranslation('consumption')
  const numbers = new Intl.NumberFormat(i18n.resolvedLanguage)
  const wholeFile = wholeFileKinds.has(group.kind)
  const lines = group.lines.map((line) => numbers.format(line)).join(', ')
  return (
    <li>
      <Typography component="span" sx={{ fontWeight: 'fontWeightBold' }}>
        {t(`import.error.kind.${group.kind}`)}
      </Typography>{' '}
      <Typography component="span" color="text.secondary">
        {wholeFile ? '' : t('import.error.found', { count: group.count })}
        {!wholeFile && group.lines.length > 0 ? ` ${t('import.error.lines', { lines })}` : ''}
        {group.columns !== undefined && group.columns.length > 0
          ? ` ${t('import.error.columns', { columns: group.columns.join(', ') })}`
          : ''}
      </Typography>
      {group.rows !== undefined && group.rows.length > 0 ? (
        <>
          <Typography component="p" color="text.secondary" sx={{ m: 0 }}>
            {t('import.error.rows')}
          </Typography>
          <ul>
            {group.rows.map((row) => (
              <li key={`${row.energyType}${row.localTime}`}>
                {t('import.error.row', { type: row.energyType, time: row.localTime })}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </li>
  )
}

export default ImportErrorGroup
