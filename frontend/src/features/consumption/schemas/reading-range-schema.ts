import { z } from 'zod'
import { encodeValidationMessage } from '@wattwise/core'
import {
  addMonthsMs,
  dayToUtcMs,
  maxYear,
  minYear,
  nextIsoDay,
  parseIsoDay,
} from '../utils/iso-day'
import type { IsoDay } from '../utils/iso-day'

/** The longest range the API takes: the day after `to` is at most this many months after `from`. */
const maxMonths = 37

// A real day in the years the API accepts, or `undefined`.
const acceptedDay = (text: string): IsoDay | undefined => {
  const day = parseIsoDay(text)
  return day === undefined || day.year < minYear || day.year > maxYear ? undefined : day
}

// A native date field gives `YYYY-MM-DD` or an empty text.
const dayText = z.string().superRefine((text, ctx) => {
  if (text === '') {
    ctx.addIssue({ code: 'custom', message: encodeValidationMessage('required') })
  } else if (acceptedDay(text) === undefined) {
    ctx.addIssue({ code: 'custom', message: encodeValidationMessage('invalid') })
  }
})

// The API's rules for a range, so a bad one never leaves the form: both days valid, `from` not after
// `to`, and the day after `to` at most 37 months after `from`.
export const readingRangeSchema = z
  .object({ from: dayText, to: dayText })
  .superRefine((range, ctx) => {
    const from = acceptedDay(range.from)
    const to = acceptedDay(range.to)
    // Order and span are only judged between two valid days; an invalid end has its own message.
    if (from === undefined || to === undefined) {
      return
    }
    const fromMs = dayToUtcMs(from)
    if (dayToUtcMs(to) < fromMs) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: encodeValidationMessage('rangeOrder'),
      })
      return
    }
    const after = parseIsoDay(nextIsoDay(to))
    if (after !== undefined && dayToUtcMs(after) > addMonthsMs(from, maxMonths)) {
      ctx.addIssue({
        code: 'custom',
        path: ['to'],
        message: encodeValidationMessage('rangeTooLong'),
      })
    }
  })

export interface ReadingRange {
  from: string
  to: string
}

export type ReadingRangeInput = z.input<typeof readingRangeSchema>
export type ReadingRangeValues = z.output<typeof readingRangeSchema>
