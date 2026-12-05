import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import type { ConsumptionObjectResponse, PermittedPowerChangeResponse } from '@wattwise/api-client'
import { paths } from '@/config/routes'
import usePermittedPowerText from '../hooks/use-permitted-power-text'
import ConsumptionObjectFormDialog from './consumption-object-form-dialog'
import DeleteConsumptionObjectDialog from './delete-consumption-object-dialog'
import ImportedNotice from './imported-notice'
import PageHeading from './page-heading'

export interface ConsumptionObjectDetailsProps {
  object: ConsumptionObjectResponse
  /** The page was opened by the create dialog: the heading takes the focus. */
  focusHeading: boolean
  /** The readings an import just saved, for its notice. */
  imported: number | undefined
  /** The permitted power that import changed. */
  importedPowerChange: PermittedPowerChangeResponse | undefined
  /** That import wrote nothing because it kept the differing stored readings. */
  importedKeptStored: boolean
}

type Dialogs = 'edit' | 'delete' | null

// One object's page: its permitted power, the Import link (the page's one primary button), Edit
// and Delete in dialogs, and the readings region (the readings list arrives with S7.8).
const ConsumptionObjectDetails = ({
  object,
  focusHeading,
  imported,
  importedPowerChange,
  importedKeptStored,
}: ConsumptionObjectDetailsProps) => {
  const { t } = useTranslation('consumption')
  const navigate = useNavigate()
  const readingsHeadingId = useId()
  const powerText = usePermittedPowerText()
  const [dialog, setDialog] = useState<Dialogs>(null)

  const closeDialog = () => {
    setDialog(null)
  }

  return (
    <Stack spacing={3}>
      <PageHeading focusOnMount={focusHeading || imported !== undefined}>{object.name}</PageHeading>
      <ImportedNotice
        count={imported}
        powerChange={importedPowerChange}
        keptStored={importedKeptStored}
      />
      <Card>
        <CardContent>
          <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
            <Typography>{powerText(object.permittedPowerKw)}</Typography>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              <Button component={Link} to={paths.consumptionImport(object.id)} variant="contained">
                {t('object.import')}
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setDialog('edit')
                }}
              >
                {t('object.edit')}
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setDialog('delete')
                }}
              >
                {t('object.delete')}
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
      <Stack component="section" spacing={1} aria-labelledby={readingsHeadingId}>
        <Typography component="h2" variant="h2" id={readingsHeadingId}>
          {t('object.readings')}
        </Typography>
        <Typography color="text.secondary">{t('object.readingsPlaceholder')}</Typography>
      </Stack>
      {dialog === 'edit' ? (
        <ConsumptionObjectFormDialog object={object} onClose={closeDialog} onSaved={closeDialog} />
      ) : null}
      {dialog === 'delete' ? (
        <DeleteConsumptionObjectDialog
          object={object}
          onClose={closeDialog}
          onDeleted={() => {
            void navigate(paths.consumption, { state: { deleted: object.name } })
          }}
        />
      ) : null}
    </Stack>
  )
}

export default ConsumptionObjectDetails
