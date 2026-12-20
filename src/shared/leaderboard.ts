import { cleanDisplayName } from './defeatDialogue'

export const LEADERBOARD_FRAME_NAME = 'Leaderboard Billboard'
export const GLOBAL_SIZE_LIMIT = 20
export const ONLINE_SIZE_LIMIT = 3

export interface SizeRow { name: string; size: number }
export interface SizeScore extends SizeRow { address: string }

export function leaderboardName(value: unknown): string {
  const name = cleanDisplayName(value).replace(/[\u0085\u2028-\u202e\u2066-\u2069\ud800-\udfff]/gu, '').trim()
  const characters = Array.from(name)
  return characters.length > 16 ? characters.slice(0, 15).join('') + '…' : name
}

export function isSizeScore(value: unknown): value is SizeScore {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<SizeScore>
  return typeof row.address === 'string' && /^0x[0-9a-f]{40}$/.test(row.address) &&
    typeof row.name === 'string' && !!leaderboardName(row.name) &&
    typeof row.size === 'number' && Number.isInteger(row.size) && row.size > 0 && row.size <= 0x7fffffff
}

export function rankSizeScores(scores: Iterable<SizeScore>, limit: number): SizeScore[] {
  const byPlayer = new Map<string, SizeScore>()
  for (const score of scores) {
    if (!isSizeScore(score)) continue
    if ((byPlayer.get(score.address)?.size ?? 0) < score.size) {
      byPlayer.set(score.address, { ...score, name: leaderboardName(score.name) })
    }
  }
  return [...byPlayer.values()].sort((a, b) => b.size - a.size ||
    (a.address < b.address ? -1 : a.address > b.address ? 1 : 0)).slice(0, limit)
}

export function publicSizeRows(scores: SizeScore[]): SizeRow[] {
  return scores.map(({ name, size }) => ({ name, size }))
}

export function sameSizeRows(a: SizeRow[], b: SizeRow[]): boolean {
  return a.length === b.length && a.every((row, i) => row.size === b[i].size && row.name === b[i].name)
}
