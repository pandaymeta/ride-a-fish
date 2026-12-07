import { chooseDockSeaPoint } from './tutorialSpawns'
import { foodOutsideDock } from './foodClearance'
import type { DockLanding } from '../shared/dockSurfaces'
import { BOARDING_SPOTS, BOARDING_TIMEOUT } from '../shared/boarding'
import { ARENA_TICK_SECONDS, FISH_JUMP_COOLDOWN } from '../shared/fishJump'
import { insideLobbyIsland } from '../shared/lobbyIsland'
import { SharkContact } from './sharkContact'
import { SharkBrain, type SharkBody } from './sharkBrain'
import { isShark, SHARK_RULES, SHARK_SPECIES } from '../shared/shark'
import { ENTRY_POINTS, ENTRY_SHIELD, FOOD_COUNT, SEA, SPECIES } from '../shared/config'
import { FoodState, PickupNotice, SharkTouch } from '../shared/messages'
import { NpcAnchor } from '../shared/npcs'
import { createFoodSpawns } from './foodSpawns'
import { chooseAreaRespawnPoint, FOOD_SPACING, SpawnBlocker, SpawnPoint } from './respawnPoints'
import { distanceSquared, fishInEatingContact, foodEatRadius } from '../shared/eating'
import { ArenaPowerups, PowerupEvent } from './powerups'
import { insideLagoon, LAGOON_CENTER_X, LAGOON_CENTER_Z } from '../shared/lagoon'
import { constrainSharkToWater, SHARK_WATER_MARGIN, withinSharkBoundary } from '../shared/sharkWaters'
import { constrainToUnlockedOcean, OCEAN_AREAS, stockedOceanRadius } from '../shared/oceanAreas'
import { areaAtPoint, foodGrowthAt, npcGrowthMass, npcRespawnSeconds } from '../shared/areaBalance'
import { DANGER_ZONE, OceanZoneTrigger, type OceanZone } from '../shared/oceanZones'
import { fishMaxRiderY } from '../shared/fishGeometry'

interface Fish extends SharkBody {
  boardingUntil: number
  dockLanding?: DockLanding
  powerShield: number; boost: number
}
interface Food extends FoodState { respawnAt: number }

// Keep owner lookups constant-time as the player population grows. Membership
// changes update both indexes, including catches, departures and NPC respawns.
class FishPopulation extends Map<number, Fish> {
  readonly mounts = new Map<string, Fish>()
  set(id: number, fish: Fish): this {
    const previous = this.get(id)
    if (previous?.owner) this.mounts.delete(previous.owner)
    super.set(id, fish)
    if (fish.owner) this.mounts.set(fish.owner, fish)
    return this
  }
  delete(id: number): boolean {
    const fish = this.get(id)
    if (fish?.owner) this.mounts.delete(fish.owner)
    return super.delete(id)
  }
  clear(): void { super.clear(); this.mounts.clear() }
}
export type ArenaEvent =
  | PowerupEvent
  | { type: 'catch'; owner: string; species: number; mass: number }
  | { type: 'end'; owner: string; reason: string }
  | { type: 'eaten'; owner: string; eater: string; eventId: string; byShark: boolean; mass: number }
  | { type: 'growth'; owner: string; mass: number; checkpoint?: boolean }
  | { type: 'parked'; owner: string; mass: number }
  | { type: 'pickup'; owner: string; coins: number; pickup: Omit<PickupNotice, 'cashTotal' | 'cashRevision'> }

export class Arena {
  readonly fish = new FishPopulation()
  readonly food: Food[] = []
  readonly events: ArenaEvent[] = []
  readonly powerups = new ArenaPowerups(() => this.powerupBlockers())
  private sharkBrain = new SharkBrain()
  private sharkContact = new SharkContact()
  private readonly zoneTriggers = new Map<number, OceanZoneTrigger>()
  private nextId = 1
  private nextFoodId = 0
  private pickupSequence = 0
  private session = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  private pending: { at: number; slot: number; x: number; z: number }[] = []
  time = 0
  tick = 0

  constructor(private readonly anchors: NpcAnchor[]) {
    for (const anchor of anchors) this.spawnNpc(anchor)
    createFoodSpawns(FOOD_COUNT, anchors).forEach(point => {
      this.food.push({ id: this.nextFoodId++, ...point, respawnAt: 0 })
    })
    this.powerups.initialize()
  }

  getMount(owner: string): Fish | undefined {
    return this.fish.mounts.get(owner)
  }

  playerZone(owner: string): OceanZone | undefined {
    const fish = this.getMount(owner)
    return fish ? this.zoneTriggers.get(fish.id)?.zone : undefined
  }

  reserve(owner: string, slot: number, mass = 1): boolean {
    if (this.getMount(owner)) return true
    const p = BOARDING_SPOTS[slot]
    if (!p) return false
    const restoredMass = Number.isInteger(mass) && mass >= 1 && mass <= 0x7fffffff ? mass : 1
    this.fish.set(this.nextId, { id: this.nextId++, owner, species: 0, skin: 0, slot: -1,
      x: p.x, z: p.z, mass: restoredMass, yaw: p.yaw, shield: 0, tracking: false, tutorialProtected: false, powerShield: 0, boost: 0,
      boardState: 0, boardSlot: slot, boardingUntil: 0 })
    return true
  }

  beginBoarding(owner: string, id: number): boolean {
    const f = this.getMount(owner)
    if (!f || f.id !== id || f.boardState !== 0) return false
    f.boardState = 1; f.boardingUntil = this.time + BOARDING_TIMEOUT
    return true
  }

  finishBoarding(owner: string, id: number, tutorialProtected: boolean): boolean {
    const f = this.getMount(owner)
    if (!f || f.id !== id || f.boardState !== 1 || this.time > f.boardingUntil
      || this.time < f.boardingUntil - BOARDING_TIMEOUT + 0.8) return false
    f.boardState = 2; f.tracking = true
    f.tutorialProtected = tutorialProtected
    f.shield = tutorialProtected ? 0 : ENTRY_SHIELD
    return true
  }

  beginDocking(owner: string, slot: number, landing: DockLanding): boolean {
    const f = this.getMount(owner)
    if (!f || f.boardState !== 2 || !BOARDING_SPOTS[slot]) return false
    f.boardState = 3; f.boardSlot = slot; f.tracking = false
    f.boardingUntil = this.time + BOARDING_TIMEOUT + 5
    f.dockLanding = landing; f.jumpTick = 0; f.motion = 0
    return true
  }

  finishDocking(owner: string): boolean {
    const f = this.getMount(owner)
    const spot = f && BOARDING_SPOTS[f.boardSlot]
    if (!f || f.boardState !== 3 || !spot) return false
    // Keep this exact fish and mass; parked fish never participate in arena combat.
    f.x = spot.x; f.z = spot.z; f.yaw = spot.yaw
    f.boardState = 0; f.tracking = false; f.boardingUntil = 0
    f.shield = 0; f.jumpTick = 0; f.motion = 0; f.dockLanding = undefined
    this.events.push({ type: 'parked', owner, mass: f.mass })
    return true
  }

  jump(owner: string, fishId: number): void {
    const fish = this.getMount(owner)
    if (!fish || fish.id !== fishId || fish.boardState !== 2 || !fish.tracking) return
    if ((fish.jumpTick ?? 0) > 0 && (this.tick - fish.jumpTick!) * ARENA_TICK_SECONDS < FISH_JUMP_COOLDOWN) return
    fish.jumpTick = this.tick
  }

  observe(owner: string, position: { x: number; y: number; z: number }): void {
    const f = this.getMount(owner)
    // The server supplies the observed position and controls fish state.
    // A waiting fish stays reserved until its rider finishes the boarding animation.
    if (!f || f.boardState !== 2 || (!f.tracking && insideLobbyIsland(position.x, position.z)) || position.y > fishMaxRiderY(f) || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return
    if (position.x < SEA.minX || position.x > SEA.maxX || position.z < SEA.minZ || position.z > SEA.maxZ || !insideLagoon(position.x, position.z) || position.y < -3) {
      this.leave(owner, 'You left the sea. Return to the dock to ride again.'); return
    }
    // A client cannot collect or bite in a locked area by reporting a position beyond its gate.
    const allowed = { x: position.x, z: position.z }
    constrainToUnlockedOcean(allowed, f.mass, LAGOON_CENTER_X, LAGOON_CENTER_Z)
    const dx = allowed.x - f.x, dz = allowed.z - f.z
    if (Math.hypot(dx, dz) > 0.01) f.yaw = Math.atan2(dx, dz)
    f.x = allowed.x; f.z = allowed.z; f.tracking = true
  }

  confirmSharkContact(owner: string, report: SharkTouch): void {
    const { eater, prey, tick } = report
    const rider = this.getMount(owner), shark = this.fish.get(eater)
    if (!rider || rider.id !== prey || rider.boardState !== 2 || !rider.tracking || !shark || !isShark(shark)) return
    if (tick > this.tick || tick < this.tick - 20 || rider.mass >= shark.mass) return
    if (rider.tutorialProtected || rider.shield > 0 || rider.powerShield > 0 || shark.shield > 0 || !withinSharkBoundary(rider)) return
    this.sharkContact.confirm(this.time, shark, rider, report)
  }

  leave(owner: string, reason = 'You returned to the island lobby.'): void {
    const f = this.getMount(owner)
    if (!f) return
    // A dock return already approved by the server remains safe if its client disconnects.
    if (f.boardState === 3) this.finishDocking(owner)
    this.fish.delete(f.id)
    this.zoneTriggers.delete(f.id)
    this.events.push({ type: 'end', owner, reason })
  }

  step(dt: number): void {
    this.time += dt
    this.tick++
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const spawn = this.pending[i]
      if (spawn.at > this.time) continue
      const point = this.respawnPoint(spawn, true)
      if (!point) { spawn.at = this.time + 1; continue }
      this.spawnNpc({ ...this.anchors[spawn.slot], ...point, yaw: Math.random() * Math.PI * 2 })
      this.pending.splice(i, 1)
    }
    const list = Array.from(this.fish.values())
    for (const f of list) {
      if (f.owner) {
        let trigger = this.zoneTriggers.get(f.id)
        if (!trigger) {
          trigger = new OceanZoneTrigger(LAGOON_CENTER_X, LAGOON_CENTER_Z)
          this.zoneTriggers.set(f.id, trigger)
        }
        trigger.update(f)
      }
      if (f.owner && f.boardState !== 2) {
        if (f.boardState === 3 && this.time >= f.boardingUntil) this.finishDocking(f.owner)
        if (f.boardState === 1 && this.time >= f.boardingUntil) f.boardState = 0
        continue
      }
      f.shield = Math.max(0, f.shield - dt)
      // Static NPCs remain collectible-only; the shark has its own player-only brain.
      if (!f.owner || !f.tracking) continue
      this.eatFood(f)
    }
    this.powerups.step(dt, this.time, this.tick, list)
    this.events.push(...this.powerups.events.splice(0))
    const shark = list.find(isShark)
    if (shark) this.sharkBrain.update(dt, this.time, shark, list)
    this.sharkContact.update(this.time, shark, list)
    // Snapshot sizes for arbitration; one prey can be awarded only once this tick.
    // Parked/boarding fish cannot eat or be eaten. Leave them out of combat
    // comparisons so a busy dock does not multiply every swimmer's bite checks.
    const ordered = list.filter(f => !f.owner || (f.boardState === 2 && f.tracking))
      .map(f => ({ ...f })).sort((a, b) => b.mass - a.mass || a.id - b.id)
    for (const eater of ordered) {
      const predator = isShark(eater)
      if ((eater.owner && eater.boardState !== 2) || (!eater.owner && !predator) || !eater.tracking || !this.fish.has(eater.id)) continue
      for (const prey of ordered) {
        if (eater.id === prey.id || !this.fish.has(prey.id) || eater.mass <= prey.mass) continue
        // Both players must be in Danger Zone. Never allow a bite across the safe boundary.
        if (eater.owner && prey.owner && (this.zoneTriggers.get(eater.id)?.zone !== DANGER_ZONE
          || this.zoneTriggers.get(prey.id)?.zone !== DANGER_ZONE)) continue
        if (predator && (!prey.owner || !withinSharkBoundary(prey))) continue
        if (prey.owner && (prey.boardState !== 2 || !prey.tracking)) continue
        if (isShark(prey) && prey.shield > 0) continue
        // Entry grace blocks PvP both ways. A collected shield protects its holder, who can still eat unshielded prey.
        if (prey.owner && (prey.tutorialProtected || eater.shield > 0 || prey.shield > 0 || prey.powerShield > 0)) continue
        if (predator ? !this.sharkContact.canBite(this.time, eater, prey) : !fishInEatingContact(eater, prey)) continue
        this.fish.delete(prey.id)
        this.zoneTriggers.delete(prey.id)
        const live = this.fish.get(eater.id)!
        live.mass += prey.mass
        if (eater.owner) this.events.push({ type: 'growth', owner: eater.owner, mass: live.mass, checkpoint: true })
        if (!prey.owner) {
          live.tutorialProtected = false
          this.pickup(live, 1, prey.id, prey.species, prey.x, prey.z, prey.mass, prey.mass)
          this.events.push({ type: 'catch', owner: eater.owner, species: prey.species, mass: prey.mass })
        }
        // Player catches pay coins too, without adding a wild species to the Index.
        if (prey.owner && eater.owner) this.pickup(live, 2, prey.id, -1, prey.x, prey.z, prey.mass, prey.mass)
        if (prey.owner) this.events.push({ type: 'eaten', owner: prey.owner, eater: eater.owner,
          eventId: this.session + ':eaten:' + prey.id, byShark: predator, mass: prey.mass })
        if (prey.owner) this.events.push({ type: 'end', owner: prey.owner,
          reason: predator ? 'The Hammerhead Shark ate you. Your cash and discoveries are safe.'
            : 'A larger player fish ate you. Your discoveries are safe.' })
        else this.pending.push({ at: this.time + (isShark(prey) ? 8 : npcRespawnSeconds(prey.species, areaAtPoint(this.anchors[prey.slot]))), slot: prey.slot, x: prey.x, z: prey.z })
      }
    }
    for (const food of this.food) {
      if (food.respawnAt > 0 && food.respawnAt <= this.time) {
        const point = this.respawnPoint(food)
        if (!point) { food.respawnAt = this.time + 1; continue }
        food.x = point.x; food.z = point.z
        // A new lifetime gets a new id so delayed pickup replies cannot hide its replacement.
        food.id = this.nextFoodId++
        food.respawnAt = 0
      }
    }
  }

  snapshot() {
    return {
      tick: this.tick,
      fish: Array.from(this.fish.values()).map(({ id, owner, species, skin, slot, x, z, yaw, mass, shield, powerShield, boost, motion, jumpTick, boardState, boardSlot }) =>
        ({ id, owner, species, skin, slot, x, z, yaw, mass, shield, powerShield, boost, motion: motion ?? 0, jumpTick: jumpTick ?? 0, boardState, boardSlot })),
      food: this.food.filter(f => f.respawnAt === 0).map(({ id, x, z }) => ({ id, x, z })),
      powerups: this.powerups.snapshot()
    }
  }

  private eatFood(f: Fish): void {
    let reach = foodEatRadius(f.mass)
    for (const food of this.food) {
      if (food.respawnAt === 0 && distanceSquared(f.x, f.z, food.x, food.z) < reach * reach) {
        food.respawnAt = this.time + 4
        const growth = foodGrowthAt(food)
        f.mass += growth
        reach = foodEatRadius(f.mass)
        this.events.push({ type: 'growth', owner: f.owner, mass: f.mass })
        this.pickup(f, 0, food.id, -1, food.x, food.z, growth, 1)
      }
    }
  }

  private respawnPoint(previous: SpawnPoint, npc = false): SpawnPoint | undefined {
    const blockers: SpawnBlocker[] = [{ x: previous.x, z: previous.z, clearance: npc ? 10 : FOOD_SPACING }]
    for (const entry of ENTRY_POINTS) blockers.push({ ...entry, clearance: npc ? 6 : 4 })
    // Reserve dormant food positions too, so simultaneous respawns keep their spacing.
    for (const food of this.food) if (food !== previous) {
      blockers.push({ x: food.x, z: food.z, clearance: npc ? 3 : FOOD_SPACING })
    }
    for (const fish of this.fish.values()) {
      blockers.push({ x: fish.x, z: fish.z, clearance: fish.owner ? 6 : npc ? 7 : 3 })
    }
    for (const powerup of this.powerups.items) blockers.push({ x: powerup.x, z: powerup.z, clearance: 4 })
    const starter = npc ? ('slot' in previous && previous.slot === 0) : previous === this.food[0] || previous === this.food[1]
    const slot = npc && 'slot' in previous ? Number(previous.slot) : -1
    const roamingShark = npc && slot >= 0 && this.anchors[slot]?.species === SHARK_SPECIES
    const area = areaAtPoint(npc && slot >= 0 ? this.anchors[slot] : previous)
    const common = area === 0
    const allowed = (p: SpawnPoint): boolean => {
      const radius = Math.hypot(p.x - LAGOON_CENTER_X, p.z - LAGOON_CENTER_Z)
      if (roamingShark) return insideLagoon(p.x, p.z, SHARK_WATER_MARGIN) && withinSharkBoundary(p, SHARK_WATER_MARGIN)
      return (npc || foodOutsideDock(p)) && (common ? radius < OCEAN_AREAS[0].outerRadius - 4
        : radius > OCEAN_AREAS[0].outerRadius + 4 && radius < stockedOceanRadius() - 4)
    }
    return (starter ? chooseDockSeaPoint(blockers, npc ? 12 : 14, npc ? 25 : 32, allowed) : undefined)
      ?? chooseAreaRespawnPoint(roamingShark ? DANGER_ZONE : area, blockers, allowed)
  }

  private powerupBlockers(): SpawnBlocker[] {
    const blockers: SpawnBlocker[] = ENTRY_POINTS.map(p => ({ ...p, clearance: 6 }))
    for (const food of this.food) blockers.push({ x: food.x, z: food.z, clearance: 3 })
    for (const fish of this.fish.values()) blockers.push({ x: fish.x, z: fish.z, clearance: fish.owner ? 6 : 4 })
    return blockers
  }

  private pickup(fish: Fish, kind: number, target: number, species: number, x: number, z: number, value: number, coins: number): void {
    this.events.push({ type: 'pickup', owner: fish.owner, coins, pickup: {
      eventId: this.session + ':' + (++this.pickupSequence), eater: fish.id, tick: this.tick,
      kind, target, species, x, z, value, mass: fish.mass
    } })
  }

  private spawnNpc(anchor: NpcAnchor): void {
    const predator = isShark({ owner: '', species: anchor.species })
    const point = { x: anchor.x, z: anchor.z }
    if (predator) { this.sharkBrain.reset(); constrainSharkToWater(point) }
    this.fish.set(this.nextId, { id: this.nextId++, owner: '', species: anchor.species, skin: 0, slot: anchor.slot,
      x: point.x, z: point.z, yaw: anchor.yaw, mass: predator ? SPECIES[anchor.species].mass : npcGrowthMass(anchor.species, anchor, SPECIES[anchor.species].mass),
      shield: predator ? SHARK_RULES.spawnProtection : 0, tracking: predator, tutorialProtected: false,
      powerShield: 0, boost: 0, motion: 0, boardState: 2, boardSlot: -1, boardingUntil: 0 })
  }

}
