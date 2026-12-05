// True when the router state says the page was opened by the create dialog, which closed with its
// trigger: the page's heading then takes the focus.
const readCreatedState = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && 'created' in state && state.created === true

export default readCreatedState
