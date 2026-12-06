import type { EsoSummary } from '../../src/features/consumption/parser/types.ts'

/**
 * Whether the import must show the removal notice: the file held a column outside the allow-list or
 * reactive (Q+, Q-) rows. This is a deliberate copy of the app's `has-removed-data.ts`, so the test
 * doesn't import the app's check. The reactive-row counts it reads are pinned by the manifest
 * (`reactiveRows`) in `expectParsed`. When the app's rule changes this copy must follow, or the test
 * fails on an unexpected or a missing dialog.
 */
const predictsRemovalDialog = (removed: EsoSummary['removed']): boolean =>
  removed.columns.length > 0 || removed.reactiveRows['Q+'] > 0 || removed.reactiveRows['Q-'] > 0

export default predictsRemovalDialog
