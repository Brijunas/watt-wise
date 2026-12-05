import type { EsoAnswers, EsoParseResult, EsoWorkerRequest } from './types.ts'

/**
 * Parses an ESO file in a Web Worker, so a large file doesn't freeze the page. The worker is
 * created per call and ended after its answer. Rejects when the file can't be read or the worker
 * fails; the parser itself reports problems in the file as a `failed` result.
 */
const parseEsoFileInWorker = async (file: File, answers?: EsoAnswers): Promise<EsoParseResult> => {
  const buffer = await file.arrayBuffer()
  const worker = new Worker(new URL('./eso-parser.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<EsoParseResult>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<EsoParseResult>) => {
        resolve(event.data)
      }
      worker.onerror = (event) => {
        reject(new Error(event.message))
      }
      worker.onmessageerror = () => {
        reject(new Error('The parser answer could not be read.'))
      }
      const request: EsoWorkerRequest = { bytes: new Uint8Array(buffer), answers }
      worker.postMessage(request, [buffer])
    })
  } finally {
    worker.terminate()
  }
}

export default parseEsoFileInWorker
