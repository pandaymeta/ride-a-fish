import type { ArenaSnapshot, FishState, SnapshotPart } from './messages'
import { isShark } from './shark'
import { isWildMythic } from './mythic'
import { ARENA_TICK_SECONDS } from './fishJump'

export const FULL_SNAPSHOT_INTERVAL_TICKS = Math.round(1 / ARENA_TICK_SECONDS)

// Keep the serialized part under 12 KiB even with 82 rider addresses and the pickup lists.
export const SNAPSHOT_FISH_PER_PART = 82

export function splitSnapshot<F extends FishState>(snapshot: Omit<ArenaSnapshot, 'fish'> & { fish: F[] }) {
  const total = Math.max(1, Math.ceil(snapshot.fish.length / SNAPSHOT_FISH_PER_PART))
  return Array.from({ length: total }, (_, index) => ({
    runId: snapshot.runId, tick: snapshot.tick, serverSecond: snapshot.serverSecond, index, total,
    fish: snapshot.fish.slice(index * SNAPSHOT_FISH_PER_PART, (index + 1) * SNAPSHOT_FISH_PER_PART),
    food: index === 0 ? snapshot.food : [], powerups: index === 0 ? snapshot.powerups ?? [] : [],
    mythicResult: index === 0 ? snapshot.mythicResult : undefined,
    chaseTarget: index === 0 ? snapshot.chaseTarget : undefined
  }))
}

type SwimmerUpdate = Pick<ArenaSnapshot, 'runId' | 'tick' | 'serverSecond' | 'fish' | 'mythicResult' | 'chaseTarget'> & { baseTick: number }

function swimmer(fish: FishState): boolean {
  return !!fish.owner || isShark(fish) || isWildMythic(fish)
}

// Food and power-ups get a new ID on respawn. Send a full frame on world
// changes and at least once a second so joins and packet loss self-heal.
function sameItems(a: { id: number }[] = [], b: { id: number }[] = []): boolean {
  return a.length === b.length && a.every((item, i) => item.id === b[i].id)
}

export function swimmerUpdate<F extends FishState>(base: ArenaSnapshot, next: Omit<ArenaSnapshot, 'fish'> & { fish: F[] }) {
  if (base.runId !== next.runId || base.fish.length !== next.fish.length || !sameItems(base.food, next.food)
    || !sameItems(base.powerups, next.powerups)) return
  const fish: F[] = []
  for (let i = 0; i < next.fish.length; i++) {
    const prev = base.fish[i], current = next.fish[i]
    if (current.id !== prev.id) return
    if (swimmer(current)) fish.push(current)
    else if (current.x !== prev.x || current.z !== prev.z || current.yaw !== prev.yaw
      || current.mass !== prev.mass || current.shield !== prev.shield || current.species !== prev.species) return
  }
  return { runId: next.runId, tick: next.tick, baseTick: base.tick, serverSecond: next.serverSecond,
    fish, mythicResult: next.mythicResult, chaseTarget: next.chaseTarget }
}

// Each update contains every swimmer, independent of intervening updates.
// Never apply one across a restart, a missing world change, or a different roster.
export function mergeSwimmers(previous: ArenaSnapshot, update: SwimmerUpdate): ArenaSnapshot | undefined {
  if (update.runId !== previous.runId || update.tick <= previous.tick || previous.tick < update.baseTick) return
  const fish = previous.fish.slice()
  let n = 0
  for (let i = 0; i < fish.length; i++) {
    if (!swimmer(fish[i])) continue
    const current = update.fish[n++]
    if (!current || current.id !== fish[i].id) return
    fish[i] = current
  }
  if (n !== update.fish.length) return
  return { runId: previous.runId, tick: update.tick, serverSecond: update.serverSecond, mythicResult: update.mythicResult,
    fish, food: previous.food, powerups: previous.powerups, chaseTarget: update.chaseTarget }
}

// Apply only a complete frame. A missing/delayed packet must never look like
// fish disappearing, a rider dying, or the dock reservation being lost.
export class SnapshotAssembler {
  private frames = new Map<string, { at: number; total: number; parts: Map<number, SnapshotPart> }>()

  add(part: SnapshotPart, now = Date.now()): ArenaSnapshot | undefined {
    if (!part.runId || !Number.isInteger(part.index) || !Number.isInteger(part.total)
      || part.total < 1 || part.index < 0 || part.index >= part.total) return
    for (const [key, frame] of this.frames) if (now - frame.at > 1500) this.frames.delete(key)
    const key = part.runId + ':' + part.tick
    let frame = this.frames.get(key)
    if (!frame) {
      // Bound in-flight memory even when a connection continually loses parts.
      if (this.frames.size >= 3) this.frames.delete(this.frames.keys().next().value!)
      frame = { at: now, total: part.total, parts: new Map() }
      this.frames.set(key, frame)
    }
    if (frame.total !== part.total) return
    frame.parts.set(part.index, part)
    if (frame.parts.size !== frame.total) return
    this.frames.delete(key)
    const snapshot: ArenaSnapshot = { runId: part.runId, tick: part.tick, serverSecond: part.serverSecond, fish: [], food: [], powerups: [] }
    for (let index = 0; index < frame.total; index++) {
      const data = frame.parts.get(index)!
      snapshot.fish.push(...data.fish)
      if (index === 0) {
        snapshot.food = data.food
        snapshot.powerups = data.powerups ?? []
        snapshot.mythicResult = data.mythicResult
        snapshot.chaseTarget = data.chaseTarget
      }
    }
    return snapshot
  }
}
