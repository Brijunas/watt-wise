import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import { useTranslation } from 'react-i18next'
import { useErrorText } from '@wattwise/ui'

export interface QueryErrorProps {
  error: unknown
  onRetry: () => void
}

// A failed load: the error's text and the retry button.
const QueryError = ({ error, onRetry }: QueryErrorProps) => {
  const { t } = useTranslation('consumption')
  const errorText = useErrorText()
  return (
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
      <Alert severity="error">{errorText(error)}</Alert>
      <Button variant="outlined" onClick={onRetry}>
        {t('retry')}
      </Button>
    </Stack>
  )
}

export default QueryError
