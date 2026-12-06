import { useState } from 'react'
import { useListConsumptionReadingsQuery } from '@wattwise/api-client'
import type { EnergyType } from '@wattwise/api-client'
import type { ReadingRange } from '../schemas/reading-range-schema'
import { vilniusDayOf, vilniusToday } from '../utils/format-vilnius-time'

interface Settled {
  energyType: EnergyType
  range: ReadingRange
}

// The range the readings region opens on. ESO data lags, so today is usually empty: the hook asks
// for today (in Vilnius), and the answer's `lastStartUtc` says where the data ends. The range is
// that last day, or today when the energy type has no readings. It is settled once per energy type
// and then stays, so a write that moves the last reading never moves the range under the user.
const useReadingsOpeningRange = (id: string, energyType: EnergyType, enabled: boolean) => {
  const [today] = useState(vilniusToday)
  const [settled, setSettled] = useState<Settled | null>(null)
  const isSettled = settled?.energyType === energyType
  const probe = useListConsumptionReadingsQuery(
    { id, energyType, from: today, to: today },
    { skip: !enabled || isSettled },
  )
  // `currentData` is the answer for these arguments only, never the previous energy type's.
  if (enabled && !isSettled && probe.currentData !== undefined) {
    const last = probe.currentData.lastStartUtc
    const day = last === null ? today : vilniusDayOf(last)
    setSettled({ energyType, range: { from: day, to: day } })
  }
  return {
    range: isSettled ? settled.range : undefined,
    error: enabled && !isSettled ? probe.error : undefined,
    refetch: probe.refetch,
  }
}

export default useReadingsOpeningRange
