const UNITS = ['', 'K', 'M', 'B', 'T', 'Qd', 'Qn'] as const
const SCALES = [1, 1e3, 1e6, 1e9, 1e12, 1e15, 1e18] as const

// Presentation only: arithmetic, saves and prices keep their original values.
export function formatGameNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value < 1000) return String(Math.floor(value))
  let unit = 1
  while (unit < SCALES.length - 1 && value >= SCALES[unit + 1]) unit++
  let rounded = Math.round(value / SCALES[unit] * 100) / 100
  // A rounded 999.995 K becomes 1.00 M, never a four-digit 1000.00 K.
  if (rounded >= 1000 && unit < SCALES.length - 1) {
    unit++
    rounded = Math.round(value / SCALES[unit] * 100) / 100
  }
  // Beyond the requested units, keep a short truthful value rather than clipping it.
  if (rounded >= 1000) return value.toExponential(2)
  return rounded.toFixed(2) + ' ' + UNITS[unit]
}
