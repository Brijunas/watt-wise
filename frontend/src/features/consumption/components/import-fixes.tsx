import Typography from '@mui/material/Typography'
import { useTranslation } from 'react-i18next'
import type { EsoFix } from '../parser/types'

export interface ImportFixesProps {
  fixes: EsoFix[]
}

// The lossless fixes the parser made, as a list under a small heading. Nothing when there are none.
const ImportFixes = ({ fixes }: ImportFixesProps) => {
  const { t } = useTranslation('consumption')
  if (fixes.length === 0) {
    return null
  }
  return (
    <div>
      <Typography variant="h3" component="h3">
        {t('import.summary.fixes')}
      </Typography>
      <ul>
        {fixes.map((fix) => {
          switch (fix.kind) {
            case 'encoding':
              return <li key={fix.kind}>{t('import.fixes.encoding', { from: fix.from })}</li>
            case 'byteOrderMark':
              return <li key={fix.kind}>{t('import.fixes.byteOrderMark')}</li>
            case 'lineEndings':
              return <li key={fix.kind}>{t('import.fixes.lineEndings')}</li>
            case 'blankLines':
              return <li key={fix.kind}>{t('import.fixes.blankLines', { count: fix.count })}</li>
            case 'duplicateRows':
              return <li key={fix.kind}>{t('import.fixes.duplicateRows', { count: fix.count })}</li>
          }
        })}
      </ul>
    </div>
  )
}

export default ImportFixes
