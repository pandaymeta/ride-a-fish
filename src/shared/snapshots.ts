import type { ArenaSnapshot, FishState, SnapshotPart } from './messages'

// Bound each message below the SDK's 12 KiB transport limit. This is a packet
// budget, not a player limit; larger populations use additional parts.
export const SNAPSHOT_FISH_PER_PART = 64

export function splitSnapshot<F extends FishState>(snapshot: Omit<ArenaSnapshot, 'fish'> & { fish: F[] }) {
  const total = Math.max(1, Math.ceil(snapshot.fish.length / SNAPSHOT_FISH_PER_PART))
  return Array.from({ length: total }, (_, index) => ({
    runId: snapshot.runId, tick: snapshot.tick, index, total,
    fish: snapshot.fish.slice(index * SNAPSHOT_FISH_PER_PART, (index + 1) * SNAPSHOT_FISH_PER_PART),
    food: index === 0 ? snapshot.food : [], powerups: index === 0 ? snapshot.powerups ?? [] : []
  }))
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
    const snapshot: ArenaSnapshot = { runId: part.runId, tick: part.tick, fish: [], food: [], powerups: [] }
    for (let index = 0; index < frame.total; index++) {
      const data = frame.parts.get(index)!
      snapshot.fish.push(...data.fish)
      if (index === 0) { snapshot.food = data.food; snapshot.powerups = data.powerups ?? [] }
    }
    return snapshot
  }
}
