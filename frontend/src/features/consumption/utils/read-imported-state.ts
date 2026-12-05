import type { PermittedPowerChangeResponse } from '@wattwise/api-client'

/**
 * The router state the import screen leaves after a commit: the readings written, the permitted
 * power it changed, and whether nothing was written because differing stored readings were kept.
 */
export const toImportedState = (
  written: number,
  powerChange: PermittedPowerChangeResponse | null,
  keptStored: boolean,
) => ({ imported: written, importedPowerChange: powerChange, importedKeptStored: keptStored })

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Whether the import wrote nothing because it kept the stored readings that differ. */
export const readImportedKeptStored = (state: unknown): boolean =>
  isRecord(state) && state.importedKeptStored === true

/** The permitted power change an import made, from the router state, for the object page's notice. */
export const readImportedPowerChange = (
  state: unknown,
): PermittedPowerChangeResponse | undefined => {
  if (!isRecord(state) || !isRecord(state.importedPowerChange)) {
    return undefined
  }
  const { fromKw, toKw } = state.importedPowerChange
  return typeof toKw === 'number' && (fromKw === null || typeof fromKw === 'number')
    ? { fromKw, toKw }
    : undefined
}

// The number of readings an import wrote, from the router state the import screen leaves after a
// commit, for the object page's notice. Anything else is no notice.
const readImportedState = (state: unknown): number | undefined => {
  if (!isRecord(state)) {
    return undefined
  }
  const { imported } = state
  return typeof imported === 'number' && Number.isInteger(imported) && imported >= 0
    ? imported
    : undefined
}

export default readImportedState
