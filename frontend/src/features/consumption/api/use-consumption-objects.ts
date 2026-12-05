import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useListConsumptionObjectsQuery } from '@wattwise/api-client'
import sortConsumptionObjects from '../utils/sort-consumption-objects'

// The account's objects in the current language's collator order. Memoised on the data and the
// language, so the array is stable between renders and a language switch re-sorts it.
const useConsumptionObjects = () => {
  const { i18n } = useTranslation()
  const { data, error, isError, refetch } = useListConsumptionObjectsQuery()
  const language = i18n.resolvedLanguage
  const objects = useMemo(
    () => (data === undefined ? undefined : sortConsumptionObjects(data, language)),
    [data, language],
  )
  return { objects, error, isError, refetch }
}

export default useConsumptionObjects
