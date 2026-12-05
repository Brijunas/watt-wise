import { useTranslation } from 'react-i18next'
import StatusNotice from './status-notice'

export interface DeletedNoticeProps {
  /** The name of the object just deleted. */
  name: string | undefined
}

// The notice after a delete.
const DeletedNotice = ({ name }: DeletedNoticeProps) => {
  const { t } = useTranslation('consumption')
  return <StatusNotice spaced text={name === undefined ? undefined : t('deleted', { name })} />
}

export default DeletedNotice
