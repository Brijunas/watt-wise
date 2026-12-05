import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded'
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import useMediaQuery from '@mui/material/useMediaQuery'
import Typography from '@mui/material/Typography'
import { useEffect, useRef } from 'react'
import type { ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ConsumptionObjectResponse } from '@wattwise/api-client'
import { paths } from '@/config/routes'
import useImportFlow from '../hooks/use-import-flow'
import { importSteps } from '../utils/import-steps'
import ConflictDialog from './conflict-dialog'
import DuplicateSlotsDialog from './duplicate-slots-dialog'
import ImportError from './import-error'
import ImportProgressCircle from './import-progress-circle'
import ImportSummary from './import-summary'
import PageHeading from './page-heading'
import RemovalNoticeDialog from './removal-notice-dialog'

const stepKeys = ['read', 'check', 'compare', 'save'] as const

// Visually hidden, still read by screen readers: the status region.
const visuallyHiddenSx = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
  p: 0,
  m: '-1px',
} as const

// Out of the accessibility tree: the Choose file button is its keyboard and screen reader way in,
// and `click()` and Playwright's `setInputFiles` still reach it.
const hiddenFileInput = { display: 'none' } as const

export interface ConsumptionImportProps {
  object: ConsumptionObjectResponse
}

// The import screen: pick or drop an ESO file, then the circle fills in four steps while the
// questions come as dialogs, and a success redirects to the object's page.
const ConsumptionImport = ({ object }: ConsumptionImportProps) => {
  const { t } = useTranslation('consumption')
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const flow = useImportFlow(object.id)
  const circleRef = useRef<HTMLDivElement>(null)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const focusChooseRef = useRef(false)
  const { phase, step } = flow
  const kind = phase.kind

  // Each dialog opens without a trigger, so the circle takes the focus when one closes. It also
  // takes it when a run starts from the Choose file or Try again button, which leave the page at
  // that moment; the Choose button takes it after "New file".
  const previousKindRef = useRef(kind)
  useEffect(() => {
    if (kind === 'running' && previousKindRef.current !== 'running') {
      circleRef.current?.focus()
    }
    if (kind === 'idle' && focusChooseRef.current) {
      focusChooseRef.current = false
      chooseRef.current?.focus()
    }
    previousKindRef.current = kind
  }, [kind])

  const stepText = (current: number) =>
    t('import.announce.step', {
      step: current,
      total: importSteps,
      label: t(`import.steps.${stepKeys[current - 1] ?? 'read'}`),
    })
  const success = phase.kind === 'success'
  const idle = kind === 'idle'
  const completed = success ? importSteps : Math.max(step - 1, 0)
  const valueText = idle
    ? t('import.progress.idle')
    : success
      ? t('import.progress.done')
      : kind === 'error'
        ? t('import.progress.stopped')
        : stepText(step)
  const announcement = success
    ? phase.written === 0
      ? t(phase.keptStored ? 'import.announce.doneKept' : 'import.announce.doneNone')
      : t('import.announce.done', { count: phase.written })
    : idle || kind === 'error'
      ? ''
      : stepText(step)

  const onFileChosen = (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (file !== undefined) {
      flow.selectFile(file)
    }
  }

  const [question] = phase.kind === 'duplicate' ? phase.questions : []

  // A file dropped beside the circle would open in the tab and lose the session in memory.
  useEffect(() => {
    const prevent = (event: Event) => {
      event.preventDefault()
    }
    window.addEventListener('dragover', prevent)
    window.addEventListener('drop', prevent)
    return () => {
      window.removeEventListener('dragover', prevent)
      window.removeEventListener('drop', prevent)
    }
  }, [])

  return (
    <Stack spacing={3}>
      <div>
        <PageHeading focusOnMount>{t('import.title')}</PageHeading>
        <Typography variant="h2" component="p">
          {object.name}
        </Typography>
      </div>
      <Stack spacing={2} sx={{ alignItems: 'center' }}>
        <ImportProgressCircle
          circleRef={circleRef}
          completed={completed}
          valueText={valueText}
          name={t('import.progress.name')}
          done={success}
          reducedMotion={reducedMotion}
          onDropFiles={flow.dropFiles}
        >
          {idle ? (
            <>
              <UploadFileRoundedIcon color="primary" fontSize="large" aria-hidden />
              <Typography variant="h3" component="p">
                {t('import.dropHere')}
              </Typography>
            </>
          ) : kind === 'error' ? (
            <>
              <ErrorRoundedIcon color="error" fontSize="large" aria-hidden />
              <Typography variant="h3" component="p">
                {t('import.progress.stopped')}
              </Typography>
            </>
          ) : success ? null : (
            <>
              <Typography variant="h3" component="p">
                {t(`import.steps.${stepKeys[step - 1] ?? 'read'}`)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t('import.progress.stepOf', { step, total: importSteps })}
              </Typography>
            </>
          )}
        </ImportProgressCircle>
        {idle ? (
          <>
            <Button
              ref={chooseRef}
              variant="contained"
              onClick={() => {
                inputRef.current?.click()
              }}
            >
              {t('import.choose')}
            </Button>
            <Typography color="text.secondary" sx={{ textAlign: 'center' }}>
              {t('import.dropHint')}
            </Typography>
            {flow.dropRejected ? (
              <Typography role="alert" color="error">
                {t('import.dropOne')}
              </Typography>
            ) : null}
          </>
        ) : null}
        <Box
          component="input"
          ref={inputRef}
          type="file"
          accept=".csv,.zip"
          aria-label={t('import.fileInput')}
          tabIndex={-1}
          onChange={onFileChosen}
          sx={hiddenFileInput}
        />
        <Box role="status" sx={visuallyHiddenSx}>
          {announcement}
        </Box>
      </Stack>
      {flow.summary !== null && kind !== 'error' ? (
        <ImportSummary summary={flow.summary} powerChange={flow.powerChange} done={success} />
      ) : null}
      {phase.kind === 'error' ? (
        <ImportError
          failure={phase.failure}
          cancelPath={paths.consumptionObject(object.id)}
          onNewFile={() => {
            focusChooseRef.current = true
            flow.reset()
          }}
          onRetry={flow.retry}
        />
      ) : null}
      {question !== undefined ? (
        <DuplicateSlotsDialog
          question={question}
          circleRef={circleRef}
          onContinue={flow.answerDuplicate}
          onCancel={flow.cancel}
        />
      ) : null}
      {phase.kind === 'removal' ? (
        <RemovalNoticeDialog
          summary={phase.summary}
          circleRef={circleRef}
          onContinue={flow.continueRemoval}
          onCancel={flow.cancel}
        />
      ) : null}
      {phase.kind === 'conflict' && flow.summary !== null ? (
        <ConflictDialog
          summary={flow.summary}
          result={phase.result}
          circleRef={circleRef}
          onImport={flow.answerConflict}
          onCancel={flow.cancel}
        />
      ) : null}
    </Stack>
  )
}

export default ConsumptionImport
