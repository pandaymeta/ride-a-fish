// Buyback restores the full last size; the coin price is half, rounded up.
export function revivalCost(lastSize: number): number {
  if (!Number.isFinite(lastSize) || lastSize < 1) return 1
  return Math.max(1, Math.ceil(lastSize / 2))
}
