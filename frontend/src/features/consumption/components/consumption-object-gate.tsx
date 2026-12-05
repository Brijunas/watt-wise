import Stack from '@mui/material/Stack'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConsumptionObjectResponse } from '@wattwise/api-client'
import { PageLoading } from '@wattwise/ui'
import useConsumptionObject from '../api/use-consumption-object'
import ConsumptionObjectNotFound from './consumption-object-not-found'
import PageHeading from './page-heading'
import QueryError from './query-error'

export interface ConsumptionObjectGateProps {
  id: string | undefined
  /** The page for the loaded object. */
  children: (object: ConsumptionObjectResponse) => ReactNode
}

// The states every object page shares: loading, a failed load with its retry, an object that
// doesn't exist, and then the page itself.
const ConsumptionObjectGate = ({ id, children }: ConsumptionObjectGateProps) => {
  const { t } = useTranslation('consumption')
  const { status, object, error, refetch } = useConsumptionObject(id)
  const reload = () => {
    void refetch()
  }

  if (object !== undefined) {
    return children(object)
  }
  switch (status) {
    case 'error':
      return (
        <Stack spacing={2}>
          <PageHeading>{t('title')}</PageHeading>
          <QueryError error={error} onRetry={reload} />
        </Stack>
      )
    case 'loading':
      return <PageLoading />
    default:
      return <ConsumptionObjectNotFound />
  }
}

export default ConsumptionObjectGate
