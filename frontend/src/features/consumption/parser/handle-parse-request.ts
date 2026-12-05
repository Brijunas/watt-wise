import parseEsoFile from './parse-eso-file.ts'
import type { EsoParseResult, EsoWorkerRequest } from './types.ts'

/** The worker's message handler: parses the request and posts the result through `post`. */
const handleParseRequest = (
  post: (result: EsoParseResult) => void,
  { data }: { data: EsoWorkerRequest },
) => {
  post(parseEsoFile(data.bytes, data.answers))
}

export default handleParseRequest
