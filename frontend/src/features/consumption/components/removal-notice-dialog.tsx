import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { EsoSummary } from '../parser/types'
import ImportDialog from './import-dialog'
import ImportFixes from './import-fixes'

export interface RemovalNoticeDialogProps {
  summary: EsoSummary
  circleRef: RefObject<HTMLElement | null>
  onContinue: () => void
  onCancel: () => void
}

// What the import leaves out of the file (columns outside the allow-list, reactive rows, the file
// name) and the fixes made. It is a notice, not a choice: Continue or Cancel.
const RemovalNoticeDialog = ({
  summary,
  circleRef,
  onContinue,
  onCancel,
}: RemovalNoticeDialogProps) => {
  const { t } = useTranslation('consumption')
  const { removed } = summary
  return (
    <ImportDialog
      title={t('import.removal.title')}
      confirmLabel={t('import.removal.continue')}
      cancelLabel={t('import.removal.cancel')}
      circleRef={circleRef}
      onConfirm={onContinue}
      onCancel={onCancel}
    >
      <Stack spacing={2}>
        <Typography>{t('import.removal.intro')}</Typography>
        <Stack component="ul" spacing={1} sx={{ m: 0, pl: 3 }}>
          {removed.columns.length > 0 ? (
            <li>{t('import.removal.columns', { columns: removed.columns.join(', ') })}</li>
          ) : null}
          {removed.reactiveRows['Q+'] > 0 || removed.reactiveRows['Q-'] > 0 ? (
            <li>
              {t('import.removal.reactive', {
                plus: removed.reactiveRows['Q+'],
                minus: removed.reactiveRows['Q-'],
              })}
            </li>
          ) : null}
          <li>{t('import.removal.fileName')}</li>
        </Stack>
        <ImportFixes fixes={summary.fixes} />
      </Stack>
    </ImportDialog>
  )
}

export default RemovalNoticeDialog
