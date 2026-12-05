import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

// The router state a page was opened with, read once and then cleared from the history entry, so a
// reload or a step back shows no notice and moves no focus again. The value stays for the life of
// the page.
const useRouterStateOnce = <Value>(read: (state: unknown) => Value): Value => {
  const location = useLocation()
  const navigate = useNavigate()
  const [value] = useState(() => read(location.state as unknown))
  const hasState = location.state !== null
  const { pathname, search, hash } = location
  useEffect(() => {
    if (hasState) {
      void navigate({ pathname, search, hash }, { replace: true, state: null })
    }
  }, [hasState, navigate, pathname, search, hash])
  return value
}

export default useRouterStateOnce
