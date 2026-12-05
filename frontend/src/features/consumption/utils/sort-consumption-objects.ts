import type { ConsumptionObjectResponse } from '@wattwise/api-client'

// The list in the order of the language's collator, numbers by value ("Meter 2" before "Meter 10").
// The sort is stable, so names the collator treats as equal keep the API's creation order.
const sortConsumptionObjects = (
  objects: readonly ConsumptionObjectResponse[],
  language: string | undefined,
): ConsumptionObjectResponse[] => {
  const collator = new Intl.Collator(language, { numeric: true })
  return [...objects].sort((a, b) => collator.compare(a.name, b.name))
}

export default sortConsumptionObjects
