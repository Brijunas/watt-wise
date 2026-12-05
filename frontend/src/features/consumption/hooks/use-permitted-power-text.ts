import { useTranslation } from 'react-i18next'
import formatPermittedPower from '../utils/format-permitted-power'

// The text of an object's permitted power ("Permitted power: 7.5 kW" or "... Not set") in the
// current language.
const usePermittedPowerText = () => {
  const { t, i18n } = useTranslation('consumption')
  return (kw: number | null): string =>
    t('permittedPower.line', {
      value:
        kw === null
          ? t('permittedPower.notSet')
          : t('permittedPower.value', { value: formatPermittedPower(kw, i18n.resolvedLanguage) }),
    })
}

export default usePermittedPowerText
