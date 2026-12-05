import type { EsoSummary } from '../parser/types'

// Whether the file held data the import leaves out: columns outside the allow-list or reactive
// (Q+, Q-) rows. The file name is always left out, so it never shows the notice alone.
const hasRemovedData = (removed: EsoSummary['removed']): boolean =>
  removed.columns.length > 0 || removed.reactiveRows['Q+'] > 0 || removed.reactiveRows['Q-'] > 0

export default hasRemovedData
