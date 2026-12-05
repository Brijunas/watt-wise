import Stack from '@mui/material/Stack'
import { useTranslation } from 'react-i18next'
import ConsumptionObjectList from '@/features/consumption/components/consumption-object-list'
import DeletedNotice from '@/features/consumption/components/deleted-notice'
import PageHeading from '@/features/consumption/components/page-heading'
import useRouterStateOnce from '@/features/consumption/hooks/use-router-state-once'
import readDeletedState from '@/features/consumption/utils/read-deleted-state'

const Consumption = () => {
  const { t } = useTranslation('consumption')
  const deletedName = useRouterStateOnce(readDeletedState)
  return (
    <Stack spacing={2}>
      {/* The notice's region stays mounted and empty, so it adds no gap of its own. */}
      <div>
        <PageHeading focusOnMount={deletedName !== undefined}>{t('title')}</PageHeading>
        <DeletedNotice name={deletedName} />
      </div>
      <ConsumptionObjectList />
    </Stack>
  )
}

export default Consumption
