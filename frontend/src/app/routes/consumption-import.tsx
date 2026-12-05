import { useParams } from 'react-router'
import ConsumptionImportStub from '@/features/consumption/components/consumption-import-stub'
import ConsumptionObjectGate from '@/features/consumption/components/consumption-object-gate'

const ConsumptionImport = () => {
  const { id } = useParams()
  return (
    <ConsumptionObjectGate id={id}>
      {(object) => <ConsumptionImportStub object={object} />}
    </ConsumptionObjectGate>
  )
}

export default ConsumptionImport
