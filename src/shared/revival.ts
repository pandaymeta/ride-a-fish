// Revival restores the full last size and costs 30% of that size in coins, rounded up.
export function revivalCost(lastSize: number): number {
  if (!Number.isFinite(lastSize) || lastSize < 1) return 1
  return Math.max(1, Math.ceil(lastSize * 3 / 10))
}
