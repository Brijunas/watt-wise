import { z } from 'zod'
import { encodeValidationMessage, requiredText } from '@wattwise/core'

/** The most characters a name may have, counted like the server does (UTF-16 code units). */
export const nameMaxLength = 60

// The decimal digits a permitted power may have, and its whole digits: a sanity bound stricter
// than the server's unbounded number, so the value stays exact as a JavaScript number.
const maxDecimals = 3
const maxWholeDigits = 9

// Digits with an optional decimal part; either `.` or `,` separates it (Lithuanian users type
// commas).
const numberPattern = /^(\d+)(?:[.,](\d+))?$/

export type PowerParse = { value: number | null } | { message: string }

export const parsePermittedPower = (text: string): PowerParse => {
  if (text === '') {
    return { value: null }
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
  const value = Number(`${whole}.${decimals}`)
  return value > 0 ? { value } : { message: encodeValidationMessage('positive') }
}

/** The number to send for a power text the schema accepted; anything else is no power. */
export const toPermittedPowerKw = (text: string): number | null => {
  const parsed = parsePermittedPower(text)
  return 'value' in parsed ? parsed.value : null
}

// The form holds both fields as text, and so does the parsed result; a valid power text becomes the
// number to send with `parsePermittedPower`. The power is optional: empty is `null`, which clears
// it on the server.
export const consumptionObjectSchema = z.object({
  // zod's `max` counts code points; the server counts UTF-16 units, which is `length`.
  name: requiredText().refine((text) => text.length <= nameMaxLength, {
    error: encodeValidationMessage('tooLong', { count: nameMaxLength }),
  }),
  permittedPowerKw: z
    .string()
    .trim()
    .superRefine((text, ctx) => {
      const parsed = parsePermittedPower(text)
      if ('message' in parsed) {
        ctx.addIssue({ code: 'custom', message: parsed.message })
      }
    }),
})

export type ConsumptionObjectInput = z.input<typeof consumptionObjectSchema>
export type ConsumptionObjectValues = z.output<typeof consumptionObjectSchema>
