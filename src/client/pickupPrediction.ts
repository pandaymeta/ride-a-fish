import { FishState, FoodState } from '../shared/messages'
import { distanceSquared, fishEatRadius, foodEatRadius } from '../shared/eating'
import { foodGrowthAt } from '../shared/areaBalance'
import { isWildMythic } from '../shared/mythic'
import { isShark } from '../shared/shark'
import { ARENA_TICK_SECONDS } from '../shared/fishJump'

export interface LocalPickup {
  kind: number; target: number; species: number; x: number; z: number; value: number
}

interface Pending { retryAt: number; retryTick: number; mass: number }
interface Group { pending: Map<number, Pending>; blocked: Map<number, number> }
const CONFIRM_GRACE_MS = 1250
const CONFIRM_GRACE_TICKS = Math.ceil(CONFIRM_GRACE_MS / (ARENA_TICK_SECONDS * 1000))

// Predict cosmetic contact feedback only. Cash, size and discoveries remain server-owned.
export class PickupPrediction {
  private food: Group = { pending: new Map(), blocked: new Map() }
  private fish: Group = { pending: new Map(), blocked: new Map() }
  private rosterAt = 0
  private rosterTick = 0

  constructor(private visibility: (kind: number, id: number, visible: boolean) => void,
    private contact: (pickup: LocalPickup) => void = () => {}) {}

  update(position: { x: number; z: number }, mass: number,
    foods: readonly FoodState[], fish: readonly FishState[]): void {
    const foodRadius = foodEatRadius(mass)
    for (const food of foods) {
      if (this.consider(0, this.food, food.id, mass, foodRadius,
        distanceSquared(position.x, position.z, food.x, food.z))) {
        this.contact({ kind: 0, target: food.id, species: -1, x: food.x, z: food.z, value: foodGrowthAt(food) })
      }
    }
    // Edible fish are smaller than the rider. This upper bound includes the
    // extra distance needed to clear a rejected prediction.
    const maxDistanceSquared = (fishEatRadius(mass, mass) + .2) ** 2
    for (const prey of fish) {
      // Roaming fish use the rendered body overlap in ArenaView, never a stale snapshot position.
      if (prey.owner || isWildMythic(prey) || isShark(prey) || mass <= prey.mass || prey.shield > 0) continue
      const distance = distanceSquared(position.x, position.z, prey.x, prey.z)
      if (distance > maxDistanceSquared) {
        if (this.fish.blocked.size) this.fish.blocked.delete(prey.id)
        continue
      }
      if (this.consider(1, this.fish, prey.id, mass, fishEatRadius(mass, prey.mass), distance)) {
        this.contact({ kind: 1, target: prey.id, species: prey.species, x: prey.x, z: prey.z, value: prey.mass })
      }
    }
  }

  // Only hide the model. The pickup message still owns sound, coins and discovery.
  roamingBite(id: number, mass: number, shownTick: number): void {
    if (this.fish.pending.has(id) || mass <= (this.fish.blocked.get(id) ?? 0)) return
    this.hide(1, this.fish, id, mass, shownTick)
  }

  leftSwimmer(id: number): void { this.fish.blocked.delete(id) }

  hidden(kind: number, id: number): boolean {
    return (kind === 0 ? this.food : this.fish).pending.has(id)
  }

  confirm(kind: number, id: number): void {
    const group = kind === 0 ? this.food : this.fish
    group.pending.delete(id)
    group.blocked.delete(id)
  }

  // Only a full roster can correct a prediction. Movement updates reuse the
  // previous list of stationary NPCs and food, even when delivery is delayed.
  reconcile(foodIds: Set<number>, fishIds: Set<number>, tick: number): void {
    this.rosterAt = Date.now()
    this.rosterTick = tick
    this.reconcileGroup(0, this.food, foodIds)
    this.reconcileGroup(1, this.fish, fishIds)
  }

  endRide(): void {
    // Docking ends contact, but the next roster still decides pending bites.
    this.food.blocked.clear()
    this.fish.blocked.clear()
  }

  private consider(kind: number, group: Group, id: number, mass: number, radius: number, distance: number): boolean {
    if (group.pending.has(id)) return false
    if (distance > (radius + 0.2) * (radius + 0.2)) {
      if (group.blocked.size) group.blocked.delete(id)
      return false
    }
    const blockedAt = group.blocked.get(id)
    if (blockedAt !== undefined && mass <= blockedAt) return false
    if (kind === 0 ? distance >= radius * radius : distance > radius * radius) return false
    this.hide(kind, group, id, mass)
    return true
  }

  private hide(kind: number, group: Group, id: number, mass: number, shownTick = 0): void {
    group.blocked.delete(id)
    // A queued pre-bite roster can arrive well after the local grace period.
    // Include the age of the last roster when estimating the first eligible tick.
    const retryAt = Date.now() + CONFIRM_GRACE_MS
    const retryTick = this.rosterTick + Math.ceil((retryAt - this.rosterAt) / (ARENA_TICK_SECONDS * 1000))
    group.pending.set(id, { retryAt, retryTick: Math.max(retryTick, shownTick + CONFIRM_GRACE_TICKS), mass })
    this.visibility(kind, id, false)
  }

  private reconcileGroup(kind: number, group: Group, ids: Set<number>): void {
    for (const id of group.blocked.keys()) if (!ids.has(id)) group.blocked.delete(id)
    for (const [id, pending] of group.pending) {
      if (!ids.has(id)) {
        group.pending.delete(id)
        continue
      }
      if (this.rosterAt < pending.retryAt || this.rosterTick < pending.retryTick) continue
      group.pending.delete(id)
      // A rejected pickup stays visible until the player leaves contact or grows.
      group.blocked.set(id, pending.mass)
      this.visibility(kind, id, true)
    }
  }
}
