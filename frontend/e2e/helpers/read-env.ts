/** A setting of the run (`op run` supplies them); a missing one fails with its name. */
const readEnv = (name: string): string => {
  const value = process.env[name]
  if (value === undefined || value === '') {
    throw new Error(`${name} is not set. Run the suite with \`mise run e2e\`.`)
  }
  return value
}

export default readEnv
