import Card from '@mui/material/Card'
import CardActionArea from '@mui/material/CardActionArea'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import { Link } from 'react-router'
import type { ConsumptionObjectResponse } from '@wattwise/api-client'
import { paths } from '@/config/routes'
import usePermittedPowerText from '../hooks/use-permitted-power-text'

export interface ConsumptionObjectCardProps {
  object: ConsumptionObjectResponse
}

// One object in the list: a card that links to the object's page.
const ConsumptionObjectCard = ({ object }: ConsumptionObjectCardProps) => {
  const powerText = usePermittedPowerText()
  return (
    <Card component="li">
      <CardActionArea component={Link} to={paths.consumptionObject(object.id)}>
        <CardContent>
          <Typography component="h2" variant="h3">
            {object.name}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {powerText(object.permittedPowerKw)}
          </Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  )
}

export default ConsumptionObjectCard
