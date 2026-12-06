import { z } from 'zod'
import { encodeValidationMessage } from '@wattwise/core'

const maxDecimals = 3
// The server's bound is 999999999.999: nine whole digits.
const maxWholeDigits = 9

// Digits with an optional decimal part; either `.` or `,` separates it.
const numberPattern = /^(\d+)(?:[.,](\d+))?$/

export type KwhParse = { value: number } | { message: string }

/** A kWh text as typed: zero or more, at most three decimals and nine whole digits. */
export const parseKwh = (text: string): KwhParse => {
  if (text === '') {
    return { message: encodeValidationMessage('required') }
  }
  const match = numberPattern.exec(text)
  const whole = match?.[1]
  if (whole === undefined || whole.length > maxWholeDigits) {
    return { message: encodeValidationMessage('number') }
  }
  // The decimals count by value, like the server's: "1.5000" has one.
  const decimals = (match?.[2] ?? '').replace(/0+$/, '')
  if (decimals.length > maxDecimals) {
    return { message: encodeValidationMessage('maxDecimals', { count: maxDecimals }) }
  }
  return { value: Number(`${whole}.${decimals}`) }
}

/** The number to send for a kWh text the schema accepted. */
export const toKwh = (text: string): number => {
  const parsed = parseKwh(text)
  return 'value' in parsed ? parsed.value : 0
}

const kwhText = z
  .string()
  .trim()
  .superRefine((text, ctx) => {
    const parsed = parseKwh(text)
    if ('message' in parsed) {
      ctx.addIssue({ code: 'custom', message: parsed.message })
    }
  })

/** The edit form: the kWh alone. */
export const editReadingSchema = z.object({ kwh: kwhText })

/** The add form. The fields are text, as the inputs hold them; the page converts what it sends. */
export const addReadingSchema = z.object({
  date: z.string().min(1, { error: encodeValidationMessage('required') }),
  resolutionMinutes: z.enum(['15', '60']),
  // The UTC start of the chosen slot; empty when the day has no slots (a cleared date).
  startUtc: z.string().min(1, { error: encodeValidationMessage('required') }),
  kwh: kwhText,
  conflictPolicy: z.enum(['overwrite', 'fillMissing']),
})

export type EditReadingInput = z.input<typeof editReadingSchema>
export type EditReadingValues = z.output<typeof editReadingSchema>
export type AddReadingInput = z.input<typeof addReadingSchema>
export type AddReadingValues = z.output<typeof addReadingSchema>
