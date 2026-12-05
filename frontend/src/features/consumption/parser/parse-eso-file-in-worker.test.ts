// @vitest-environment node
import { createGate } from '@wattwise/core/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import parseEsoFileInWorker from './parse-eso-file-in-worker.ts'
import type { EsoParseResult } from './types.ts'

class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage: ((event: { data: EsoParseResult }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  onmessageerror: (() => void) | null = null
  posted: { message: unknown; transfer: unknown } | null = null
  terminated = 0

  url: URL
  options: unknown

  constructor(url: URL, options: unknown) {
    this.url = url
    this.options = options
    FakeWorker.instances.push(this)
  }

  postMessage(message: unknown, transfer: unknown) {
    this.posted = { message, transfer }
  }

  terminate() {
    this.terminated += 1
  }
}

const failedResult: EsoParseResult = {
  status: 'failed',
  errors: [{ kind: 'empty', count: 1, lines: [] }],
}

const started = async () => {
  await vi.waitFor(() => {
    expect(FakeWorker.instances).toHaveLength(1)
  })
  const [worker] = FakeWorker.instances
  if (worker === undefined) throw new Error('no worker')
  return worker
}

const file = (...bytes: number[]) => new File([new Uint8Array(bytes)], 'export.csv')

beforeEach(() => {
  FakeWorker.instances = []
  vi.stubGlobal('Worker', FakeWorker)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('parseEsoFileInWorker', () => {
  it('starts a module worker on the parser worker file', async () => {
    const promise = parseEsoFileInWorker(file(1))
    const worker = await started()
    worker.onmessage?.({ data: failedResult })
    await promise
    expect(worker.options).toEqual({ type: 'module' })
    expect(worker.url.pathname.endsWith('/parser/eso-parser.worker.ts')).toBe(true)
  })

  it('posts the file bytes and the answers, and transfers the buffer', async () => {
    const promise = parseEsoFileInWorker(file(1, 2, 3), { duplicateSlots: 'earlier' })
    const worker = await started()
    worker.onmessage?.({ data: failedResult })
    await promise
    const message = worker.posted?.message as { bytes: Uint8Array; answers: unknown }
    expect({
      bytes: Array.from(message.bytes),
      answers: message.answers,
      transferIsItsBuffer: (worker.posted?.transfer as ArrayBuffer[])[0] === message.bytes.buffer,
      transferLength: (worker.posted?.transfer as ArrayBuffer[]).length,
    }).toEqual({
      bytes: [1, 2, 3],
      answers: { duplicateSlots: 'earlier' },
      transferIsItsBuffer: true,
      transferLength: 1,
    })
  })

  it('posts no answers when none are given', async () => {
    const promise = parseEsoFileInWorker(file(1))
    const worker = await started()
    worker.onmessage?.({ data: failedResult })
    await promise
    expect((worker.posted?.message as { answers: unknown }).answers).toBeUndefined()
  })

  it('resolves with the worker answer and ends the worker', async () => {
    const promise = parseEsoFileInWorker(file(1))
    const worker = await started()
    worker.onmessage?.({ data: failedResult })
    await expect(promise).resolves.toEqual(failedResult)
    expect(worker.terminated).toBe(1)
  })

  it('rejects with the error message when the worker fails, and ends the worker', async () => {
    const promise = parseEsoFileInWorker(file(1))
    const worker = await started()
    worker.onerror?.({ message: 'worker crashed' })
    await expect(promise).rejects.toThrow('worker crashed')
    expect(worker.terminated).toBe(1)
  })

  it('rejects when the answer cannot be read, and ends the worker', async () => {
    const promise = parseEsoFileInWorker(file(1))
    const worker = await started()
    worker.onmessageerror?.()
    await expect(promise).rejects.toThrow('The parser answer could not be read.')
    expect(worker.terminated).toBe(1)
  })

  it('starts no worker before the file has been read', async () => {
    const gate = createGate()
    const slow = {
      arrayBuffer: async () => {
        await gate.wait
        return new Uint8Array([7]).buffer
      },
    } as File
    const promise = parseEsoFileInWorker(slow)
    await Promise.resolve()
    expect(FakeWorker.instances).toHaveLength(0)
    gate.open()
    const worker = await started()
    worker.onmessage?.({ data: failedResult })
    await promise
    expect(Array.from((worker.posted?.message as { bytes: Uint8Array }).bytes)).toEqual([7])
  })

  it('rejects and starts no worker when the file cannot be read', async () => {
    const unreadable = {
      arrayBuffer: () => Promise.reject(new Error('read failed')),
    } as File
    await expect(parseEsoFileInWorker(unreadable)).rejects.toThrow('read failed')
    expect(FakeWorker.instances).toHaveLength(0)
  })
})
