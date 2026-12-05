import Box from '@mui/material/Box'
import { keyframes, styled } from '@mui/material/styles'
import type { DragEvent, ReactNode, Ref } from 'react'
import { importSteps } from '../utils/import-steps'

const stroke = 12

export interface ImportProgressCircleProps {
  /** Steps completed, 0 to 4: the arc's fill and the progressbar's value. */
  completed: number
  /** The text form of the value ("Step 2 of 4: Checking the data"). */
  valueText: string
  name: string
  /** The check mark of a finished import, drawn inside the circle. */
  done: boolean
  /** Reduced motion: a static check and an instant arc. */
  reducedMotion: boolean
  /** The centre: the step, the idle prompt or the error mark. */
  children?: ReactNode
  circleRef: Ref<HTMLDivElement>
  onDropFiles: (files: File[]) => void
}

const Track = styled('circle')(({ theme }) => ({
  fill: 'none',
  stroke: theme.vars.palette.surface2,
  strokeWidth: stroke,
}))

const Arc = styled('circle')(({ theme }) => ({
  fill: 'none',
  stroke: theme.vars.palette.primary.main,
  strokeWidth: stroke,
  transition: theme.transitions.create('stroke-dashoffset', { duration: 250 }),
  '@media (forced-colors: active)': { stroke: 'Highlight' },
}))

const draw = keyframes({ from: { strokeDashoffset: 1 }, to: { strokeDashoffset: 0 } })

const Check = styled('path')(({ theme }) => ({
  fill: 'none',
  stroke: theme.vars.palette.primary.main,
  strokeWidth: stroke,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  '@media (forced-colors: active)': { stroke: 'Highlight' },
}))

// The import's progress: a ring filling clockwise from 12 o'clock in four equal steps, 200px under
// 600px and 240px from 600px. A custom SVG, because MUI's CircularProgress is unthemed here. It is
// also the drop target, and the focus returns to it after each dialog.
const ImportProgressCircle = ({
  completed,
  valueText,
  name,
  done,
  reducedMotion,
  children,
  circleRef,
  onDropFiles,
}: ImportProgressCircleProps) => {
  // The geometry is in a 240 unit box that scales to the element's size.
  const size = 240
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - completed / importSteps)
  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    onDropFiles(Array.from(event.dataTransfer.files))
  }
  return (
    <Box
      ref={circleRef}
      role="progressbar"
      aria-label={name}
      aria-valuemin={0}
      aria-valuemax={importSteps}
      aria-valuenow={completed}
      aria-valuetext={valueText}
      tabIndex={-1}
      onDragOver={(event) => {
        event.preventDefault()
      }}
      onDrop={handleDrop}
      sx={{
        position: 'relative',
        // 200px and 240px at the default text size; in rem so the ring grows with the text.
        width: { xs: '12.5rem', sm: '15rem' },
        maxWidth: '100%',
        aspectRatio: '1',
        flexShrink: 0,
        '&:focus-visible': {
          outline: (theme) => `2px solid ${theme.vars.palette.primary.main}`,
          outlineOffset: 3,
        },
      }}
    >
      <svg viewBox={`0 0 ${String(size)} ${String(size)}`} width="100%" height="100%" aria-hidden>
        <Track cx={size / 2} cy={size / 2} r={radius} />
        <Arc
          cx={size / 2}
          cy={size / 2}
          r={radius}
          transform={`rotate(-90 ${String(size / 2)} ${String(size / 2)})`}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
        {done ? (
          <Check
            d="M82 126 L108 152 L160 92"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={0}
            sx={reducedMotion ? undefined : { animation: `${draw} 400ms ease-out both` }}
          />
        ) : null}
      </svg>
      <Box
        sx={{
          position: 'absolute',
          inset: stroke * 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: 0.5,
        }}
      >
        {children}
      </Box>
    </Box>
  )
}

export default ImportProgressCircle
