import type { EsoErrorGroup, EsoErrorKind, EsoRowRef } from './types.ts'

const MAX_LINES = 5

/** Errors counted by kind, in the order their kind first appeared. */
export type ErrorTally = Map<EsoErrorKind, { count: number; lines: number[]; rows: EsoRowRef[] }>

export const addError = (tally: ErrorTally, kind: EsoErrorKind, line: number, row?: EsoRowRef) => {
  const entry = tally.get(kind) ?? { count: 0, lines: [], rows: [] }
  entry.count += 1
  if (entry.lines.length < MAX_LINES) entry.lines.push(line)
  if (row !== undefined && entry.rows.length < MAX_LINES) entry.rows.push(row)
  tally.set(kind, entry)
}

export const toErrorGroups = (tally: ErrorTally): EsoErrorGroup[] =>
  [...tally].map(([kind, { count, lines, rows }]) => {
    const group: EsoErrorGroup = { kind, count, lines }
    if (rows.length > 0) group.rows = rows
    return group
  })
