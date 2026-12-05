import { useParams } from 'react-router'
import ConsumptionObjectDetails from '@/features/consumption/components/consumption-object-details'
import ConsumptionObjectGate from '@/features/consumption/components/consumption-object-gate'
import useRouterStateOnce from '@/features/consumption/hooks/use-router-state-once'
import readCreatedState from '@/features/consumption/utils/read-created-state'

const ConsumptionObject = () => {
  const { id } = useParams()
  const created = useRouterStateOnce(readCreatedState)
  return (
    <ConsumptionObjectGate id={id}>
      {(object) => <ConsumptionObjectDetails object={object} focusHeading={created} />}
    </ConsumptionObjectGate>
  )
}

export default ConsumptionObject
