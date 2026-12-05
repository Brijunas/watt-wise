/** The router state of every way back from the import screen to the object's page without a commit. */
export const fromImportState = { fromImport: true }

// Whether the page was opened by leaving the import screen (Cancel, Escape): its heading then takes
// the focus, as after any route change.
export const readFromImportState = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && 'fromImport' in state && state.fromImport === true
