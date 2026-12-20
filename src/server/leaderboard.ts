import { GLOBAL_SIZE_LIMIT, isSizeScore, rankSizeScores, SizeScore } from '../shared/leaderboard'

const STORAGE_PREFIX = 'ride-a-fish-leaderboard-v1-'
const PAGE_SIZE = 100
const CHECKPOINT_MS = 12_000

interface ScoreStorage {
  getValues(options: { prefix: string; limit: number; offset: number }): Promise<{
    data: { value: unknown }[]; pagination: { total: number }
  }>
  set(key: string, value: SizeScore[]): Promise<boolean>
}

function combine(...groups: SizeScore[][]): SizeScore[] {
  return rankSizeScores(groups.flat(), GLOBAL_SIZE_LIMIT)
}

// Each server instance writes only its own top 20. A lower score or another
// server's concurrent save cannot overwrite a different instance's bests.
export class GlobalSizeBoard {
  private local: SizeScore[] = []
  private stored: SizeScore[] = []
  private written: SizeScore[] = []
  private reading?: Promise<void>
  private writing = false
  private hasRead = false
  private nextWrite = 0
  private readonly key: string

  constructor(runId: string, private readonly storage?: ScoreStorage) { this.key = STORAGE_PREFIX + runId }

  observe(scores: SizeScore[]): void { this.local = combine(this.local, scores) }

  async read(): Promise<SizeScore[]> {
    if (this.storage) await this.readStored(this.storage)
    return combine(this.stored, this.local)
  }

  async checkpoint(now = Date.now()): Promise<void> {
    const storage = this.storage
    if (!storage || this.writing || !this.local.length || now < this.nextWrite) return
    this.writing = true
    this.nextWrite = now + CHECKPOINT_MS
    try {
      if (!this.hasRead) await this.readStored(storage)
      const qualifies = this.local.filter(row => {
        if (this.stored.some(previous => previous.address === row.address && previous.size >= row.size)) return false
        return combine(this.stored, [row]).some(entry => entry.address === row.address && entry.size === row.size)
      })
      if (!qualifies.length) return
      const rows = combine(this.written, qualifies)
      if (!await storage.set(this.key, rows)) throw new Error('Storage did not confirm the scores')
      this.written = rows
      this.stored = combine(this.stored, rows)
    } catch (error) {
      console.error('[SERVER] Leaderboard checkpoint will retry.', String(error))
    } finally { this.writing = false }
  }

  private readStored(storage: ScoreStorage): Promise<void> {
    if (!this.reading) {
      this.reading = this.loadPages(storage).finally(() => { this.reading = undefined })
    }
    return this.reading
  }

  private async loadPages(storage: ScoreStorage): Promise<void> {
    let rows: SizeScore[] = [], offset = 0
    while (true) {
      const page = await storage.getValues({ prefix: STORAGE_PREFIX, limit: PAGE_SIZE, offset })
      for (const entry of page.data) {
        if (Array.isArray(entry.value)) rows = combine(rows, entry.value.filter(isSizeScore))
      }
      offset += page.data.length
      if (offset >= page.pagination.total) break
      if (!page.data.length) throw new Error('Incomplete leaderboard page')
    }
    // Cross-instance reads are eventually consistent. Keep confirmed scores
    // already seen by this server if a later listing comes back behind.
    this.stored = combine(this.stored, rows)
    this.hasRead = true
  }
}
