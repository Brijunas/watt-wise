import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { ConsumptionObjectResponse } from '@wattwise/api-client'
import { paths } from '@/config/routes'
import PageHeading from './page-heading'

// The page behind the object's Import button until S7.7 builds the import: it fixes the route and
// says the import is coming.
const ConsumptionImportStub = ({ object }: { object: ConsumptionObjectResponse }) => {
  const { t } = useTranslation('consumption')
  return (
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
      <PageHeading>{t('import.title')}</PageHeading>
      <Typography variant="h2" component="p">
        {object.name}
      </Typography>
      <Typography>{t('import.soon')}</Typography>
      <Button component={Link} to={paths.consumptionObject(object.id)} variant="outlined">
        {t('import.back', { name: object.name })}
      </Button>
    </Stack>
  )
}

export default ConsumptionImportStub
