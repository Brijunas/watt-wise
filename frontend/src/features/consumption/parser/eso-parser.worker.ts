import handleParseRequest from './handle-parse-request.ts'
import type { EsoWorkerRequest } from './types.ts'

self.onmessage = (event: MessageEvent<EsoWorkerRequest>) => {
  handleParseRequest((result) => {
    self.postMessage(result)
  }, event)
}
