import { readFileSync } from 'node:fs'

export type TranslatorVars = Record<string, string | number>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/**
 * A `t(key, vars)` over one English locale file, read at run time so the suite never repeats the
 * app's wording. A dotted key walks the nested objects; a `count` picks the `_one` or `_other` key;
 * `{{name}}` is filled from `vars`.
 */
const createTranslator = (file: URL) => {
  const catalog: unknown = JSON.parse(readFileSync(file, 'utf8'))

  const find = (key: string): string => {
    let node: unknown = catalog
    for (const part of key.split('.')) {
      node = isRecord(node) ? node[part] : undefined
    }
    if (typeof node !== 'string') {
      throw new Error(`No text for "${key}" in ${file.pathname}`)
    }
    return node
  }

  return (key: string, vars: TranslatorVars = {}): string => {
    const { count } = vars
    const full = typeof count === 'number' ? `${key}_${count === 1 ? 'one' : 'other'}` : key
    return find(full).replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
      const value = vars[name]
      if (value === undefined) {
        throw new Error(`"${key}" needs the variable "${name}"`)
      }
      return String(value)
    })
  }
}

export default createTranslator
