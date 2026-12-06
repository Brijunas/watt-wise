import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { EnergyType } from '@wattwise/api-client'

export interface ReadingsEmptyProps {
  /** `none`: the energy type has no readings at all; `range`: none in the shown range. */
  kind: 'none' | 'range'
  energyType: EnergyType
  /** The next step, such as the Add reading button. */
  children?: ReactNode
}

// The empty state: it says what is missing and offers the next step.
const ReadingsEmpty = ({ kind, energyType, children }: ReadingsEmptyProps) => {
  const { t } = useTranslation('consumption')
  return (
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
      <Typography>
        {kind === 'none'
          ? t('readings.empty.none', { type: energyType })
          : t('readings.empty.range')}
      </Typography>
      {children}
    </Stack>
  )
}

export default ReadingsEmpty
