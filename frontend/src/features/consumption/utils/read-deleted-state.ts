// The router state the object page leaves after a delete: the deleted object's name, for the
// list's notice. Anything else is no notice.
const readDeletedState = (state: unknown): string | undefined => {
  if (typeof state !== 'object' || state === null || !('deleted' in state)) {
    return undefined
  }
  return typeof state.deleted === 'string' ? state.deleted : undefined
}

export default readDeletedState
