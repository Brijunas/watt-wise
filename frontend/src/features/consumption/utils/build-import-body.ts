import type { ConflictPolicy, ImportReadingsRequest } from '@wattwise/api-client'
import type { EsoImportPayload } from '../parser/types'

// The import request: exactly the schema's four fields, built from the parser's payload. Nothing
// else from the parse result (the summary, the file name) is ever put in the body.
const buildImportBody = (
  payload: EsoImportPayload,
  conflictPolicy: ConflictPolicy,
  dryRun: boolean,
): ImportReadingsRequest => ({
  series: payload.series,
  permittedPowerKw: payload.permittedPowerKw,
  conflictPolicy,
  dryRun,
})

export default buildImportBody
