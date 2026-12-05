import Button from '@mui/material/Button'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useErrorText } from '@wattwise/ui'
import type { ImportFailure } from '../hooks/use-import-flow'
import { fromImportState } from '../utils/from-import-state'
import ImportErrorGroup from './import-error-group'

export interface ImportErrorProps {
  failure: ImportFailure
  /** The object's page, where Cancel goes. */
  cancelPath: string
  /** After a parser failure: back to the start with a new file. */
  onNewFile: () => void
  /** After a worker or API failure: run the failed step again. */
  onRetry: () => void
}

const exportKinds = new Set(['dailyExport', 'monthlyExport'])

// Why the import stopped, below the circle. The heading takes the focus, so a screen reader reads
// the reason. A wrong file offers "New file"; a failed step offers "Try again"; Cancel leaves.
const ImportError = ({ failure, cancelPath, onNewFile, onRetry }: ImportErrorProps) => {
  const { t } = useTranslation('consumption')
  const errorText = useErrorText()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [])
  const parserFailure = failure.kind === 'parser'
  return (
    <Paper elevation={0} sx={{ p: 2, bgcolor: 'surface2', width: '100%' }}>
      <Stack spacing={2}>
        <Typography ref={headingRef} variant="h2" component="h2" tabIndex={-1}>
          {parserFailure ? t('import.error.fileTitle') : t('import.error.failedTitle')}
        </Typography>
        {failure.kind === 'parser' ? (
          <>
            <Stack component="ul" spacing={1.5} sx={{ m: 0, pl: 3 }}>
              {failure.errors.map((group) => (
                <ImportErrorGroup key={group.kind} group={group} />
              ))}
            </Stack>
            {failure.errors.some((group) => exportKinds.has(group.kind)) ? (
              <Typography>{t('import.error.exportHint')}</Typography>
            ) : null}
          </>
        ) : (
          <Typography>{errorText(failure.error)}</Typography>
        )}
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Button variant="contained" onClick={parserFailure ? onNewFile : onRetry}>
            {parserFailure ? t('import.error.newFile') : t('import.error.retry')}
          </Button>
          <Button component={Link} to={cancelPath} state={fromImportState} variant="outlined">
            {t('import.error.cancel')}
          </Button>
        </Stack>
      </Stack>
    </Paper>
  )
}

export default ImportError
