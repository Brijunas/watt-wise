import type { PermittedPowerChangeResponse } from '@wattwise/api-client'
import readCreatedState from './read-created-state'
import { readFromImportState } from './from-import-state'
import readImportedState, {
  readImportedKeptStored,
  readImportedPowerChange,
} from './read-imported-state'

export interface ObjectPageState {
  /** The page was opened by the create dialog. */
  created: boolean
  /** The page was opened by leaving the import screen without a commit. */
  fromImport: boolean
  /** The readings an import just wrote. */
  imported: number | undefined
  importedPowerChange: PermittedPowerChangeResponse | undefined
  importedKeptStored: boolean
}

// Everything the object's page reads from the router state it was opened with, in one read, so
// the state is cleared from the history entry once.
const readObjectPageState = (state: unknown): ObjectPageState => ({
  created: readCreatedState(state),
  fromImport: readFromImportState(state),
  imported: readImportedState(state),
  importedPowerChange: readImportedPowerChange(state),
  importedKeptStored: readImportedKeptStored(state),
})

export default readObjectPageState
