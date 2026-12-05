import { useParams } from 'react-router'
import ConsumptionImport from '@/features/consumption/components/consumption-import'
import ConsumptionObjectGate from '@/features/consumption/components/consumption-object-gate'

const ConsumptionImportRoute = () => {
  const { id } = useParams()
  return (
    <ConsumptionObjectGate id={id}>
      {(object) => <ConsumptionImport object={object} />}
    </ConsumptionObjectGate>
  )
}

export default ConsumptionImportRoute
