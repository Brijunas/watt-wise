import Alert from '@mui/material/Alert'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

export interface DeletedNoticeProps {
  /** The name of the object just deleted. */
  name: string | undefined
}

// The notice after a delete. The live region is on the page empty and its text is added after
// mount, because some screen readers don't announce a region that arrives with its content. The
// Alert has no live role of its own, so only the polite region announces.
const DeletedNotice = ({ name }: DeletedNoticeProps) => {
  const { t } = useTranslation('consumption')
  const [shownName, setShownName] = useState<string | undefined>(undefined)
  useEffect(() => {
    // A timer, so the empty region has been painted and read before its text arrives.
    const timer = setTimeout(() => {
      setShownName(name)
    }, 0)
    return () => {
      clearTimeout(timer)
    }
  }, [name])
  return (
    <div role="status">
      {shownName === undefined ? null : (
        <Alert severity="success" role="none" sx={{ mt: 2 }}>
          {t('deleted', { name: shownName })}
        </Alert>
      )}
    </div>
  )
}

export default DeletedNotice
