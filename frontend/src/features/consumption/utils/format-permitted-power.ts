// The number of a permitted power in the language's format, with up to three decimals; the unit is
// the caller's text. A form field takes it without grouping, so the text parses back as typed.
const formatPermittedPower = (kw: number, language: string | undefined, useGrouping = true) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 3, useGrouping }).format(kw)

export default formatPermittedPower
