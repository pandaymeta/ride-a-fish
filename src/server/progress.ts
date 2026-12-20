import { cleanDisplayName } from '../shared/defeatDialogue'
import { revivalCost } from '../shared/revival'
import { completeTutorialLesson, FISH_INTRO_SEEN, readTutorial, TUTORIAL_FISH, tutorialDialogue } from '../shared/tutorial'
import { Storage } from '@dcl/sdk/server'
import { PlayerProfile, Progress, RevivalState } from '../shared/messages'
import { PLAYER_SKINS, SPECIES } from '../shared/config'

// Index zero is always the starter. Zero size means a shop mount is locked.
type MountProgress = Progress & { mountSizes: number[]; equippedMount: number; mountRevision: number }
interface RecordState {
  progress: MountProgress; guest: boolean; revision: number; savedRevision: number; saving: boolean; saveRequested: boolean
  peak: number; result: string; failures: number; retryAt: number
}
interface SaveJob { address: string; record: RecordState; promise: Promise<void>; resolve: () => void }
const KEY = 'ride-a-fish-progress-v3'
const PREVIOUS_KEY = 'ride-a-fish-progress-v2'
const LEGACY_KEY = 'ride-a-fish-progress-v1'
const MAX_CONCURRENT_SAVES = 2
// Entenium, the scene creator. A fresh local preview profile only, never a live save.
const PREVIEW_TESTER = '0xaef7cdf5c0ce911e3491213a71bfc96cb28d5148'

export class ProgressStore {
  readonly players = new Map<string, RecordState>()
  private loading = new Map<string, Promise<boolean>>()
  private pendingSaves = new Map<string, SaveJob>()
  private saveQueue: SaveJob[] = []
  private activeSaves = 0

  constructor(private readonly persistent = true) {}

  async load(address: string, guest: boolean): Promise<boolean> {
    if (this.players.has(address)) return true
    const pending = this.loading.get(address)
    if (pending) return pending
    const task = this.read(address, guest)
    this.loading.set(address, task)
    try { return await task } finally { this.loading.delete(address) }
  }

  private async read(address: string, guest: boolean): Promise<boolean> {
    try {
      // Preview keeps session progress in memory, without reading or replacing saved data.
      const canPersist = this.persistent && !guest
      const raw = canPersist ? await Storage.player.get<Progress>(address, KEY, { fresh: true }) : null
      const previous = canPersist && raw === null ? await Storage.player.get<Progress>(address, PREVIOUS_KEY, { fresh: true }) : null
      const source = raw ?? previous
      const legacy = canPersist && source === null ? await Storage.player.get<Progress>(address, LEGACY_KEY, { fresh: true }) : null
      // Preserve v2 collections; failed reads never become fresh saves.
      const previewCoins = !this.persistent && !guest && address.toLowerCase() === PREVIEW_TESTER ? 1_000_000_000 : 0
      const progress: Progress = source === null ? { version: 3, cash: previewCoins,
        counts: this.numbers([0, this.integer(legacy?.counts?.[1]), 0, 0]),
        largest: this.numbers([0, this.integer(legacy?.largest?.[1]), 0, 0]), best: this.integer(legacy?.best) }
        : { version: 3, cash: this.integer(source.cash ?? source.food), counts: this.numbers(source.counts),
          largest: this.numbers(source.largest), best: this.integer(source.best) }
      progress.tutorial = readTutorial(source?.tutorial)
      // Older saves have just parkedMass. Give that progress to the free Clownfish.
      const mountSizes = PLAYER_SKINS.map((_, i) => {
        const size = source?.mountSizes?.[i]
        return this.validFishMass(size) ? size : i === 0 ? this.fishMass(source?.parkedMass) : 0
      })
      const selected = source?.equippedMount ?? 0
      const equippedMount = Number.isInteger(selected) && mountSizes[selected] > 0 ? selected : 0
      const mounts = { mountSizes, equippedMount, mountRevision: this.integer(source?.mountRevision) }
      progress.parkedMass = mountSizes[equippedMount]
      progress.cashRevision = this.integer(source?.cashRevision)
      progress.revival = this.readRevival(source?.revival)
      this.players.set(address, { progress: { ...progress, ...mounts }, guest, revision: 0, savedRevision: 0, saving: false, saveRequested: false,
        peak: 0, failures: 0, retryAt: 0,
        result: 'Find your fish at the dock and press E to ride. Collect smaller fish and avoid larger predators.' })
      return true
    } catch (error) {
      console.error('[SERVER] Collection load failed; preserving existing storage.', String(error))
      return false
    }
  }

  lesson(address: string, bit: number): boolean {
    const p = this.players.get(address)
    if (!p || !completeTutorialLesson(p.progress.tutorial!, bit)) return false
    p.revision++
    return true
  }

  needsFirstCatch(address: string): boolean {
    const tutorial = this.players.get(address)?.progress.tutorial
    return !!tutorial && (tutorial.steps & TUTORIAL_FISH) === 0
  }

  dialogue(address: string): number | undefined {
    const p = this.players.get(address)
    return p ? tutorialDialogue(p.progress.tutorial!) : undefined
  }

  acknowledgeGuide(address: string, kind: number): boolean {
    const p = this.players.get(address)
    if (!p || this.dialogue(address) !== kind) return false
    p.progress.tutorial!.dialogues |= 1 << kind
    p.revision++
    return true
  }

  acknowledgeFishIntroduction(address: string): boolean {
    const p = this.players.get(address)
    if (!p || (p.progress.tutorial!.dialogues & FISH_INTRO_SEEN)) return false
    // A UI checkpoint only: never advances riding, rewards, or shared fish state.
    p.progress.tutorial!.dialogues |= FISH_INTRO_SEEN
    p.revision++
    return true
  }

  start(address: string, mass = 1): void {
    const p = this.players.get(address)
    if (p) {
      p.peak = mass; p.result = ''
      // Boarding must never consume the last successful save.
      this.park(address, mass)
    }
  }

  equippedMount(address: string): number {
    return this.players.get(address)?.progress.equippedMount ?? 0
  }

  parkedMass(address: string): number {
    const progress = this.players.get(address)?.progress
    return progress?.mountSizes[progress.equippedMount] ?? 1
  }

  bestSize(address: string): number {
    const p = this.players.get(address)?.progress
    if (!p) return 0
    // Legacy saves and other mounts can contain a size higher than the best field.
    return Math.max(...[p.best, ...p.mountSizes].filter(size => this.validFishMass(size)), 0)
  }

  park(address: string, mass: number, skin = this.equippedMount(address)): void {
    const p = this.players.get(address)
    if (!p || !this.validFishMass(mass) || !p.progress.mountSizes[skin] || p.progress.mountSizes[skin] === mass) return
    p.progress.mountSizes[skin] = mass
    if (skin === p.progress.equippedMount) p.progress.parkedMass = mass
    p.revision++
  }

  // The price, balance, size and unlock live in one checkpoint. Replayed requests
  // cannot spend twice, and buying never grants a catch or changes the current ride.
  mountAction(address: string, skin: number, buy: boolean, revision: number): string {
    const p = this.players.get(address)
    if (!p || this.hasPendingRevival(address)) return 'unavailable'
    if (!Number.isInteger(skin) || skin < 0 || skin >= PLAYER_SKINS.length) return 'invalid'
    const progress = p.progress
    if (revision !== progress.mountRevision) return 'stale'
    if (buy) {
      if (progress.mountSizes[skin]) return 'owned'
      const price = PLAYER_SKINS[skin].price, coins = this.integer(progress.cash)
      if (coins < price) return 'insufficient'
      progress.cash = coins - price
      progress.cashRevision = this.cashRevision(address) + 1
      progress.mountSizes[skin] = 1
    } else {
      if (!progress.mountSizes[skin]) return 'locked'
      if (progress.equippedMount === skin) return 'current'
      progress.equippedMount = skin
      progress.parkedMass = progress.mountSizes[skin]
    }
    progress.mountRevision++
    p.revision++
    return buy ? 'purchased' : 'equipped'
  }

  grow(address: string, mass: number): void {
    const p = this.players.get(address)
    if (!p || !this.validFishMass(mass)) return
    // Food stays in memory; catches, docking, and departure checkpoint the latest size.
    this.park(address, mass)
    p.peak = Math.max(p.peak, mass)
    if (mass > p.progress.best) { p.progress.best = mass; p.revision++ }
  }

  collectCash(address: string, amount: number): number {
    const p = this.players.get(address)
    if (!p || !Number.isInteger(amount) || amount <= 0) return p?.progress.cash ?? 0
    p.progress.cash = Math.min(0x7fffffff, this.integer(p.progress.cash) + amount)
    p.progress.cashRevision = this.integer(p.progress.cashRevision) + 1
    p.revision++
    return p.progress.cash
  }

  catch(address: string, species: number, mass: number): boolean {
    const p = this.players.get(address)
    if (!p || species < 0 || species >= SPECIES.length) return false
    const fresh = p.progress.counts[species] === 0
    p.progress.counts[species]++
    p.progress.largest[species] = Math.max(p.progress.largest[species], mass)
    p.revision++
    return fresh
  }

  end(address: string, reason: string): void {
    const p = this.players.get(address)
    if (p) p.result = reason
  }

  cashRevision(address: string): number { return this.integer(this.players.get(address)?.progress.cashRevision) }

  hasPendingRevival(address: string): boolean { return this.players.get(address)?.progress.revival?.pending === true }

  lose(address: string, eventId: string, mass: number, byShark: boolean, eaterName = '', byMythic = false): void {
    const p = this.players.get(address)
    if (!p || !eventId || eventId.length > 128 || !this.validFishMass(mass) || p.progress.revival?.id === eventId) return
    // Keep the offer after departure; a repeated defeat notification cannot recreate a resolved offer.
    p.progress.revival = { id: eventId, mass, byShark, byMythic, pending: true,
      eaterName: byShark || byMythic ? '' : cleanDisplayName(eaterName) }
    this.park(address, 1)
    p.revision++
  }

  resolveRevival(address: string, eventId: string, choice: number): { status: string; changed: boolean } {
    const p = this.players.get(address), offer = p?.progress.revival
    if (choice !== 0 && choice !== 1) return { status: 'invalid_choice', changed: false }
    if (!p || !offer || offer.id !== eventId) return { status: 'offer_changed', changed: false }
    if (!offer.pending) return { status: 'already_resolved', changed: false }
    const cash = this.integer(p.progress.cash), cost = revivalCost(offer.mass)
    if (choice === 1 && cash < cost) return { status: 'insufficient_coins', changed: false }
    if (choice === 1) {
      p.progress.cash = cash - cost
      p.progress.cashRevision = this.integer(p.progress.cashRevision) + 1
    }
    this.park(address, choice === 1 ? offer.mass : 1)
    p.progress.revival = { ...offer, pending: false }
    p.revision++
    return { status: choice === 1 ? 'revived' : 'respawned', changed: true }
  }

  profile(address: string): PlayerProfile | undefined {
    const p = this.players.get(address)
    if (!p) return undefined
    return { mountSizes: [...p.progress.mountSizes], equippedMount: p.progress.equippedMount,
      mountRevision: p.progress.mountRevision, tutorialSteps: p.progress.tutorial!.steps, tutorialDialogues: p.progress.tutorial!.dialogues,
      cash: this.integer(p.progress.cash), cashRevision: this.cashRevision(address),
      revivalId: p.progress.revival?.id ?? '', revivalMass: p.progress.revival?.mass ?? 0,
      revivalByShark: p.progress.revival?.byShark ?? false, revivalByMythic: p.progress.revival?.byMythic ?? false,
      revivalPending: p.progress.revival?.pending ?? false,
      revivalEaterName: p.progress.revival?.eaterName ?? '',
      counts: [...p.progress.counts], largest: [...p.progress.largest], best: p.progress.best,
      peak: p.peak, guest: p.guest, saveStatus: !this.persistent ? 'preview' : p.guest ? 'guest' : p.failures > 0 ? 'retrying'
        : p.saving ? 'saving' : p.savedRevision === p.revision ? 'saved' : 'checkpoint',
      saved: this.persistent && !p.guest && p.savedRevision === p.revision, result: p.result }
  }

  flush(address: string): Promise<void> {
    const p = this.players.get(address)
    if (!this.persistent || !p || p.guest || p.savedRevision === p.revision) return Promise.resolve()
    const pending = this.pendingSaves.get(address)
    if (pending) { p.saveRequested = true; return pending.promise }
    if (Date.now() < p.retryAt) return Promise.resolve()
    let resolve!: () => void
    const promise = new Promise<void>(done => { resolve = done })
    const job: SaveJob = { address, record: p, promise, resolve }
    p.saving = true
    this.pendingSaves.set(address, job)
    this.saveQueue.push(job)
    this.drainSaves()
    return promise
  }

  private drainSaves(): void {
    // Storage shares a host-call budget with the whole scene. Never flush every rider at once.
    while (this.activeSaves < MAX_CONCURRENT_SAVES && this.saveQueue.length) {
      const job = this.saveQueue.shift()!
      this.activeSaves++
      void this.write(job).finally(() => {
        this.activeSaves--
        if (job.record.saveRequested && job.record.savedRevision !== job.record.revision && job.record.retryAt === 0) {
          this.saveQueue.push(job)
        } else {
          job.record.saving = false
          this.pendingSaves.delete(job.address)
          job.resolve()
        }
        this.drainSaves()
      })
    }
  }

  private async write({ address, record: p }: SaveJob): Promise<void> {
    p.saveRequested = false
    const revision = p.revision
    const snapshot: Progress = { ...p.progress, mountSizes: [...p.progress.mountSizes], tutorial: { ...p.progress.tutorial! },
      counts: [...p.progress.counts], largest: [...p.progress.largest] }
    try {
      if (!await Storage.player.set(address, KEY, snapshot)) throw new Error('Storage did not confirm the save')
      p.savedRevision = revision
      p.failures = 0; p.retryAt = 0
    } catch (error) {
      p.failures = Math.min(p.failures + 1, 5)
      p.retryAt = Date.now() + Math.min(30000, 1000 * 2 ** p.failures)
      console.error('[SERVER] Progress save pending; retrying with backoff.', String(error))
    }
  }

  retryFailed(): void {
    // This timer retries failed checkpoints only; it never creates periodic autosaves.
    const now = Date.now()
    for (const [address, p] of this.players) if (p.retryAt > 0 && now >= p.retryAt) void this.flush(address)
  }

  forget(address: string): boolean {
    const p = this.players.get(address)
    if (!p || p.saving || (this.persistent && !p.guest && p.savedRevision !== p.revision)) return false
    // A later visit must read Storage again, including progress saved by another instance.
    return this.players.delete(address)
  }

  private readRevival(value: RevivalState | undefined): RevivalState | undefined {
    if (!value || typeof value.id !== 'string' || !value.id || value.id.length > 128 || !this.validFishMass(value.mass)
      || typeof value.byShark !== 'boolean' || typeof value.pending !== 'boolean') return
    return { id: value.id, mass: value.mass, byShark: value.byShark, byMythic: value.byMythic === true,
      pending: value.pending, eaterName: value.byShark || value.byMythic === true ? '' : cleanDisplayName(value.eaterName) }
  }
  private integer(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
  }
  private fishMass(value: unknown): number {
    return this.validFishMass(value) ? value : 1
  }
  private validFishMass(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 0x7fffffff
  }
  private numbers(value: unknown): number[] {
    return SPECIES.map((_, i) => this.integer(Array.isArray(value) ? value[i] : 0))
  }
}
