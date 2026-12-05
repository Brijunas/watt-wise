import { useParams } from 'react-router'
import ConsumptionObjectDetails from '@/features/consumption/components/consumption-object-details'
import ConsumptionObjectGate from '@/features/consumption/components/consumption-object-gate'
import useRouterStateOnce from '@/features/consumption/hooks/use-router-state-once'
import readObjectPageState from '@/features/consumption/utils/read-object-page-state'

const ConsumptionObject = () => {
  const { id } = useParams()
  const state = useRouterStateOnce(readObjectPageState)
  return (
    <ConsumptionObjectGate id={id}>
      {(object) => (
        <ConsumptionObjectDetails
          object={object}
          focusHeading={state.created || state.fromImport}
          imported={state.imported}
          importedPowerChange={state.importedPowerChange}
          importedKeptStored={state.importedKeptStored}
        />
      )}
    </ConsumptionObjectGate>
  )
}

export default ConsumptionObject
