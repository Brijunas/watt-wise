import { useListConsumptionObjectsQuery } from '@wattwise/api-client'

// One object by id, read from the list (the API has no GET by id). `notFound` is only answered
// once the list is loaded and no refetch is running, so a just-created object, which the
// invalidated list is still fetching, shows the loader and not "not found". A failed load without
// the object is an `error`, which the page retries.
const useConsumptionObject = (id: string | undefined) => {
  const { object, loaded, isFetching, error, isError, refetch } = useListConsumptionObjectsQuery(
    undefined,
    {
      selectFromResult: ({ data, isFetching: fetching, error: failure, isError: failed }) => ({
        object: data?.find((item) => item.id === id),
        loaded: data !== undefined,
        isFetching: fetching,
        error: failure,
        isError: failed,
      }),
    },
  )
  // Read only while `object` is missing; with the object found the page shows it whatever the
  // list is doing.
  const status = isError
    ? ('error' as const)
    : !loaded || isFetching
      ? ('loading' as const)
      : ('notFound' as const)
  return { status, object, error, refetch }
}

export default useConsumptionObject
