import { useTranslation } from 'react-i18next'
import type { PermittedPowerChangeResponse } from '@wattwise/api-client'
import usePowerChangeText from '../hooks/use-power-change-text'
import StatusNotice from './status-notice'

export interface ImportedNoticeProps {
  /** The number of readings the import just saved. */
  count: number | undefined
  /** The permitted power the import changed. */
  powerChange: PermittedPowerChangeResponse | undefined
  /** Nothing was written because the differing stored readings were kept. */
  keptStored: boolean
}

// The notice after an import, on the object's page. An import that wrote nothing says everything
// was already stored, or that the differing stored readings were kept, and adds the permitted
// power change when there was one.
const ImportedNotice = ({ count, powerChange, keptStored }: ImportedNoticeProps) => {
  const { t } = useTranslation('consumption')
  const powerChangeText = usePowerChangeText(true)
  let text: string | undefined
  if (count === 0) {
    text = keptStored ? t('importedKept') : t('importedNone')
    if (powerChange !== undefined) {
      text = `${text} ${powerChangeText(powerChange)}`
    }
  } else if (count !== undefined) {
    text = t('imported', { count })
  }
  return <StatusNotice text={text} />
}

export default ImportedNotice
