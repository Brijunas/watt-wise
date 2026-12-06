export type Resolution = 15 | 60

/**
 * The resolution most readings have, or `undefined` for none. On a tie the hourly one wins, the
 * resolution of the ESO export most accounts have.
 */
const predominantResolution = (
  readings: readonly { resolutionMinutes: number }[],
): Resolution | undefined => {
  let quarters = 0
  let hours = 0
  for (const reading of readings) {
    if (reading.resolutionMinutes === 15) {
      quarters += 1
    } else if (reading.resolutionMinutes === 60) {
      hours += 1
    }
  }
  if (quarters === 0 && hours === 0) {
    return undefined
  }
  return quarters > hours ? 15 : 60
}

export default predominantResolution
