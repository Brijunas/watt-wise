import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useImportConsumptionReadingsMutation } from '@wattwise/api-client'
import type {
  ConflictPolicy,
  ImportReadingsResponse,
  PermittedPowerChangeResponse,
} from '@wattwise/api-client'
import { useMounted } from '@wattwise/ui'
import { paths } from '@/config/routes'
import parseEsoFileInWorker from '../parser/parse-eso-file-in-worker'
import type {
  EsoAnswers,
  EsoErrorGroup,
  EsoImportPayload,
  EsoQuestion,
  EsoSummary,
} from '../parser/types'
import buildImportBody from '../utils/build-import-body'
import { fromImportState } from '../utils/from-import-state'
import hasRemovedData from '../utils/has-removed-data'
import { toImportedState } from '../utils/read-imported-state'

export const redirectDelayMs = 1500

interface ParsedFile {
  payload: EsoImportPayload
  summary: EsoSummary
}

/** Why the flow stopped: the file is wrong (a new file is needed) or a step failed (try again). */
export type ImportFailure =
  { kind: 'parser'; errors: EsoErrorGroup[] } | { kind: 'retry'; error: unknown; retry: () => void }

export type ImportPhase =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'duplicate'; questions: EsoQuestion[] }
  | { kind: 'removal'; summary: EsoSummary }
  | { kind: 'conflict'; result: ImportReadingsResponse }
  | {
      kind: 'success'
      written: number
      /** Nothing was written because the stored readings that differ were kept. */
      keptStored: boolean
      powerChange: PermittedPowerChangeResponse | null
    }
  | { kind: 'error'; failure: ImportFailure }

export interface ImportFlow {
  phase: ImportPhase
  /** The step (1 to 4) the flow is at or stopped at; 0 before a file. */
  step: number
  /** What the parser found, once the file is read. */
  summary: EsoSummary | null
  /** The permitted power change the dry run reported; after the commit, the one it saved. */
  powerChange: PermittedPowerChangeResponse | null
  /** The last drop held more or fewer than one file. */
  dropRejected: boolean
  selectFile: (file: File) => void
  dropFiles: (files: readonly File[]) => void
  answerDuplicate: (answer: NonNullable<EsoAnswers['duplicateSlots']>) => void
  continueRemoval: () => void
  answerConflict: (policy: ConflictPolicy) => void
  retry: () => void
  reset: () => void
  cancel: () => void
}

// The import's state machine: read the file in the worker (step 1), ask about duplicate slots,
// check it and tell what is left out (step 2), a dry run against the stored readings (step 3), a
// conflict question when stored readings differ, then the commit (step 4) and the redirect. Every
// step belongs to a run; an answer that arrives after the screen is gone, or after the run was
// replaced, changes nothing. A file is taken only while the flow is idle.
const useImportFlow = (objectId: string): ImportFlow => {
  const navigate = useNavigate()
  const mountedRef = useMounted()
  const [importReadings] = useImportConsumptionReadingsMutation()
  const [phase, setPhase] = useState<ImportPhase>({ kind: 'idle' })
  const [step, setStep] = useState(0)
  const [summary, setSummary] = useState<EsoSummary | null>(null)
  const [powerChange, setPowerChange] = useState<PermittedPowerChangeResponse | null>(null)
  const [dropRejected, setDropRejected] = useState(false)
  // The phase as the handlers see it right now: a render's closure can be a drop behind.
  const phaseRef = useRef<ImportPhase>(phase)
  const runRef = useRef(0)
  const fileRef = useRef<File | null>(null)
  const parsedRef = useRef<ParsedFile | null>(null)
  // The dry run's answer, which the commit's result is read against.
  const dryRunRef = useRef<ImportReadingsResponse | null>(null)

  const moveTo = (next: ImportPhase) => {
    phaseRef.current = next
    setPhase(next)
  }

  const goToObject = useCallback(() => {
    void navigate(paths.consumptionObject(objectId), { state: fromImportState })
  }, [navigate, objectId])

  const fail = (failure: ImportFailure) => {
    moveTo({ kind: 'error', failure })
  }

  // Starts a run and returns whether an answer for it is still wanted.
  const begin = () => {
    runRef.current += 1
    const run = runRef.current
    return () => mountedRef.current && runRef.current === run
  }

  const commit = async (parsed: ParsedFile, policy: ConflictPolicy) => {
    const current = begin()
    setStep(4)
    moveTo({ kind: 'running' })
    const result = await importReadings({
      id: objectId,
      importReadingsRequest: buildImportBody(parsed.payload, policy, false),
    })
    if (!current()) {
      return
    }
    if ('error' in result) {
      fail({
        kind: 'retry',
        error: result.error,
        retry: () => void commit(parsed, policy),
      })
      return
    }
    const dryRun = dryRunRef.current
    const written = result.data.writtenReadings
    moveTo({
      kind: 'success',
      written,
      // Nothing written while the file's readings differed from the stored ones: they were kept.
      keptStored: written === 0 && (dryRun?.differingReadings ?? 0) > 0,
      powerChange: result.data.permittedPowerChange,
    })
  }

  const compare = async (parsed: ParsedFile) => {
    const current = begin()
    setStep(3)
    moveTo({ kind: 'running' })
    const result = await importReadings({
      id: objectId,
      importReadingsRequest: buildImportBody(parsed.payload, 'overwrite', true),
    })
    if (!current()) {
      return
    }
    if ('error' in result) {
      fail({ kind: 'retry', error: result.error, retry: () => void compare(parsed) })
      return
    }
    dryRunRef.current = result.data
    setPowerChange(result.data.permittedPowerChange)
    if (result.data.differingReadings > 0) {
      moveTo({ kind: 'conflict', result: result.data })
      return
    }
    await commit(parsed, 'overwrite')
  }

  const check = (parsed: ParsedFile) => {
    parsedRef.current = parsed
    setSummary(parsed.summary)
    setStep(2)
    if (hasRemovedData(parsed.summary.removed)) {
      moveTo({ kind: 'removal', summary: parsed.summary })
      return
    }
    void compare(parsed)
  }

  const parse = async (file: File, answers?: EsoAnswers) => {
    const current = begin()
    setStep(1)
    moveTo({ kind: 'running' })
    let result
    try {
      result = await parseEsoFileInWorker(file, answers)
    } catch (error) {
      if (current()) {
        fail({ kind: 'retry', error, retry: () => void parse(file, answers) })
      }
      return
    }
    if (!current()) {
      return
    }
    switch (result.status) {
      case 'failed':
        fail({ kind: 'parser', errors: result.errors })
        break
      case 'questions':
        moveTo({ kind: 'duplicate', questions: result.questions })
        break
      case 'parsed':
        check({ payload: result.payload, summary: result.summary })
        break
    }
  }

  const selectFile = (file: File) => {
    if (phaseRef.current.kind !== 'idle') {
      return
    }
    fileRef.current = file
    parsedRef.current = null
    setDropRejected(false)
    setSummary(null)
    setPowerChange(null)
    void parse(file)
  }

  const dropFiles = (files: readonly File[]) => {
    if (phaseRef.current.kind !== 'idle') {
      return
    }
    const [file] = files
    if (files.length !== 1 || file === undefined) {
      setDropRejected(true)
      return
    }
    selectFile(file)
  }

  const answerDuplicate = (answer: NonNullable<EsoAnswers['duplicateSlots']>) => {
    // Only the duplicate question's own phase answers: a second click before it closes does nothing.
    if (phaseRef.current.kind === 'duplicate' && fileRef.current !== null) {
      void parse(fileRef.current, { duplicateSlots: answer })
    }
  }

  const continueRemoval = () => {
    if (phaseRef.current.kind === 'removal' && parsedRef.current !== null) {
      void compare(parsedRef.current)
    }
  }

  const answerConflict = (policy: ConflictPolicy) => {
    // A second click before the dialog closes must never commit twice.
    if (phaseRef.current.kind === 'conflict' && parsedRef.current !== null) {
      void commit(parsedRef.current, policy)
    }
  }

  const reset = () => {
    // "New file" is offered only in the error panel.
    if (phaseRef.current.kind !== 'error') {
      return
    }
    runRef.current += 1
    fileRef.current = null
    parsedRef.current = null
    dryRunRef.current = null
    moveTo({ kind: 'idle' })
    setStep(0)
    setSummary(null)
    setPowerChange(null)
    setDropRejected(false)
  }

  const retry = () => {
    // The rerun leaves the error phase at once, so a second click does nothing.
    const current = phaseRef.current
    if (current.kind === 'error' && current.failure.kind === 'retry') {
      current.failure.retry()
    }
  }

  const success = phase.kind === 'success' ? phase : null
  useEffect(() => {
    if (success === null) {
      return undefined
    }
    const timer = setTimeout(() => {
      void navigate(paths.consumptionObject(objectId), {
        state: toImportedState(success.written, success.powerChange, success.keptStored),
      })
    }, redirectDelayMs)
    return () => {
      clearTimeout(timer)
    }
  }, [success, navigate, objectId])

  return {
    phase,
    step,
    summary,
    // After the commit only what was saved counts: the commit's answer, not the dry run's.
    powerChange: phase.kind === 'success' ? phase.powerChange : powerChange,
    dropRejected,
    selectFile,
    dropFiles,
    answerDuplicate,
    continueRemoval,
    answerConflict,
    retry,
    reset,
    cancel: goToObject,
  }
}

export default useImportFlow
