import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { paths } from '@/config/routes'
import PageHeading from './page-heading'

// An id that is no object of this account (never existed, deleted, or another account's). The
// heading takes the focus: the user arrived here, or the dialog they used closed.
const ConsumptionObjectNotFound = () => {
  const { t } = useTranslation('consumption')
  return (
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
      <PageHeading focusOnMount>{t('notFound.title')}</PageHeading>
      <Typography>{t('notFound.message')}</Typography>
      <Button component={Link} to={paths.consumption} variant="contained">
        {t('notFound.back')}
      </Button>
    </Stack>
  )
}

export default ConsumptionObjectNotFound
