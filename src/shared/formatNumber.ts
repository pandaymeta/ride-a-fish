const COIN_UNITS = [
  [1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']
] as const

// Only the small HUD counter uses suffixes. Never show a player as having
// reached a purchase threshold before they have earned the full amount.
export function formatHudCoins(value: number): string {
  if (!Number.isFinite(value) || value < 100_000) return formatGameNumber(value)
  for (const [unit, suffix] of COIN_UNITS) {
    if (value >= unit) return Math.floor(value / (unit / 100)) / 100 + suffix
  }
  return formatGameNumber(value)
}

// Keep the same thousands separator on every client, independent of locale.
export function formatGameNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  let digits = String(Math.floor(value))
  if (value < 1000) return digits
  if (value >= 1e21) {
    const [mantissa, exponent] = digits.split('e+')
    digits = mantissa.replace('.', '').padEnd(Number(exponent) + 1, '0')
  }
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}
