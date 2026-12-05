import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const fixtureFolder = fileURLToPath(new URL('../../fixtures/eso/', import.meta.url))

/** The bytes of a fixture; `file` is relative to `fixtures/eso/`. */
const readEsoFixture = (file: string): Uint8Array =>
  new Uint8Array(readFileSync(path.join(fixtureFolder, file)))

export default readEsoFixture
