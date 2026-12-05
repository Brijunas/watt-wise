import { useTranslation } from 'react-i18next'
import type { PermittedPowerChangeResponse } from '@wattwise/api-client'
import formatPermittedPower from '../utils/format-permitted-power'

// The sentence for the permitted power an import changes: "from 7.5 kW to 11 kW", or "set to 11 kW"
// when the object had none. Present tense before the import, past tense on the page after it.
const usePowerChangeText = (done = false) => {
  const { t, i18n } = useTranslation('consumption')
  const kw = (value: number) =>
    t('permittedPower.value', { value: formatPermittedPower(value, i18n.resolvedLanguage) })
  return (change: PermittedPowerChangeResponse): string => {
    if (change.fromKw === null) {
      return t(done ? 'import.summary.powerWasSet' : 'import.summary.powerSet', {
        to: kw(change.toKw),
      })
    }
    return t(done ? 'import.summary.powerChanged' : 'import.summary.powerChange', {
      from: kw(change.fromKw),
      to: kw(change.toKw),
    })
  }
}

export default usePowerChangeText
