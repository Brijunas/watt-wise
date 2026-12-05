import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { PageLoading } from '@wattwise/ui'
import { paths } from '@/config/routes'
import useConsumptionObjects from '../api/use-consumption-objects'
import ConsumptionObjectCard from './consumption-object-card'
import ConsumptionObjectFormDialog from './consumption-object-form-dialog'
import QueryError from './query-error'

// The list page body: the Add button and one card per object. Creating an object opens its page,
// where the next step (Import) is.
const ConsumptionObjectList = () => {
  const { t } = useTranslation('consumption')
  const navigate = useNavigate()
  const { objects, error, isError, refetch } = useConsumptionObjects()
  const [adding, setAdding] = useState(false)

  if (isError && objects === undefined) {
    return (
      <QueryError
        error={error}
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }
  if (objects === undefined) {
    return <PageLoading />
  }

  const addButton = (
    <Button
      variant="contained"
      sx={{ alignSelf: 'flex-start' }}
      onClick={() => {
        setAdding(true)
      }}
    >
      {t('add')}
    </Button>
  )

  return (
    <Stack spacing={2}>
      {objects.length === 0 ? (
        <Card>
          <CardContent>
            <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
              <Typography>{t('empty')}</Typography>
              {addButton}
            </Stack>
          </CardContent>
        </Card>
      ) : (
        <>
          {addButton}
          <Stack
            component="ul"
            aria-label={t('title')}
            spacing={2}
            sx={{ listStyle: 'none', m: 0, p: 0 }}
          >
            {objects.map((object) => (
              <ConsumptionObjectCard key={object.id} object={object} />
            ))}
          </Stack>
        </>
      )}
      {adding ? (
        <ConsumptionObjectFormDialog
          onClose={() => {
            setAdding(false)
          }}
          onSaved={(saved) => {
            void navigate(paths.consumptionObject(saved.id), { state: { created: true } })
          }}
        />
      ) : null}
    </Stack>
  )
}

export default ConsumptionObjectList
