import { rollDangerSpecies, rollSafeSpecies, selectStockedAnchors } from './fishSpawns'
import { isWildMythic, MYTHIC_INTERVAL, MYTHIC_DURATION, MYTHIC_SLOT } from '../shared/mythic'
import { mythicBodyContact } from '../shared/fishContactGeometry'
import { riderHitbox, riderHitboxesTouch, type RiderHitbox } from '../shared/pvpContact'
import { swimMythic } from './mythicSwim'
import { chooseDockSeaPoint } from './tutorialSpawns'
import { foodOutsideDock } from './foodClearance'
import type { DockLanding } from '../shared/dockSurfaces'
import { BOARDING_SPOTS, BOARDING_TIMEOUT } from '../shared/boarding'
import { ARENA_TICK_SECONDS, FISH_JUMP_COOLDOWN } from '../shared/fishJump'
import { insideLobbyIsland } from '../shared/lobbyIsland'
import { RoamingContact } from './roamingContact'
import { SharkContact } from './sharkContact'
import { SharkBrain, type SharkBody } from './sharkBrain'
import { isShark, SHARK_RULES, SHARK_SPECIES } from '../shared/shark'
import { ENTRY_POINTS, ENTRY_SHIELD, FOOD_COUNT, SEA, SPECIES, SPEED } from '../shared/config'
import type { FoodState, MythicResult, PickupNotice, SharkTouch } from '../shared/messages'
import { NpcAnchor } from '../shared/npcs'
import { createFoodSpawns } from './foodSpawns'
import { chooseAreaRespawnPoint, FOOD_SPACING, SpawnBlocker, SpawnPoint } from './respawnPoints'
import { distanceSquared, foodEatRadius, roamingCatchContact, staticNpcCatch, staticNpcInCatchRange } from '../shared/eating'
import { ArenaPowerups, PowerupEvent, type PowerupRider } from './powerups'
import { constrainToLagoon, insideLagoon, LAGOON_CENTER_X, LAGOON_CENTER_Z } from '../shared/lagoon'
import { constrainSharkToWater, SHARK_WATER_MARGIN, withinSharkBoundary } from '../shared/sharkWaters'
import { constrainToUnlockedOcean, OCEAN_AREAS, stockedOceanRadius, unlockedOceanRadius } from '../shared/oceanAreas'
import { areaAtPoint, foodGrowthAt, npcRespawnSeconds } from '../shared/areaBalance'
import { npcCatchCoins, NPC_SIZE_RANGES } from '../shared/fishRarity'
import { DANGER_ZONE, OceanZoneTrigger, type OceanZone } from '../shared/oceanZones'
import { fishBodyScale, fishMaxRiderY, riderShoreRadius } from '../shared/fishGeometry'

const RIDER_HEADING_SAMPLE_SECONDS = 0.15
const RIDER_SWIM_REPORT_LIFETIME = 1.5

interface Fish extends SharkBody, PowerupRider {
  trail?: RoamingContact
  seenFrame?: { tick: number; received: number }
  swimReport?: { moving: boolean; received: number }
  headingSample?: { x: number; z: number; time: number }
  boardingUntil: number
  dockLanding?: DockLanding
  dockArrivalSeen?: boolean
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
  | { type: 'sharkChase'; owner: string; fishId: number }
  | { type: 'catch'; owner: string; species: number; mass: number }
  | { type: 'end'; owner: string; reason: string }
  | { type: 'eaten'; owner: string; eater: string; fishId: number; eventId: string; byShark: boolean; byMythic: boolean; mass: number }
  | { type: 'growth'; owner: string; mass: number; checkpoint?: boolean }
  | { type: 'parked'; owner: string; mass: number; skin: number }
  | { type: 'pickup'; owner: string; coins: number; pickup: Omit<PickupNotice, 'cashTotal' | 'cashRevision'> }

export class Arena {
  readonly fish = new FishPopulation()
  readonly food: Food[] = []
  readonly events: ArenaEvent[] = []
  readonly powerups = new ArenaPowerups(() => this.powerupBlockers())
  private sharkBrain = new SharkBrain(rider => {
    this.events.push({ type: 'sharkChase', owner: rider.owner, fishId: rider.id })
  })
  private sharkContact = new SharkContact()
  private sharkActiveTick = 0
  private readonly zoneTriggers = new Map<number, OceanZoneTrigger>()
  private pvpPoses = new Map<number, { box: RiderHitbox; protected: boolean }>()
  private nextId = 1
  private nextFoodId = 0
  private pickupSequence = 0
  private session = Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  private pending: { at: number; slot: number; x: number; z: number }[] = []
  private serverSecond: number
  private mythicWindow = -1
  private mythicReservation?: { window: number; ready: boolean; retryAt: number }
  private marlinId?: number
  private mythicResult?: MythicResult
  time = 0
  tick = 0

  constructor(private readonly anchors: NpcAnchor[], private readonly now: () => number = Date.now,
    private readonly onlinePlayers?: ReadonlyMap<string, unknown>,
    private readonly reserveMythicWindow?: (window: number) => Promise<boolean>) {
    this.serverSecond = Math.floor(this.now() / 1000)
    const stockedAnchors = selectStockedAnchors(anchors)
    for (const anchor of stockedAnchors) if (anchor.slot !== MYTHIC_SLOT) this.spawnNpc(anchor)
    createFoodSpawns(FOOD_COUNT, stockedAnchors).forEach(point => {
      this.food.push({ id: this.nextFoodId++, ...point, respawnAt: 0 })
    })
    this.powerups.initialize()
    this.updateMythic(this.serverSecond)
  }

  // Unix time keeps all servers on UTC :00 / :30 even after sleep or a late start.
  // Record a successful spawn for the entire window, including after a catch.
  private updateMythic(second: number): void {
    const window = Math.floor(second / MYTHIC_INTERVAL)
    const open = second % MYTHIC_INTERVAL < MYTHIC_DURATION
    if (this.marlinId !== undefined && (!open || this.mythicWindow !== window)) {
      this.fish.delete(this.marlinId)
      this.marlinId = undefined
      this.mythicResult = { second: this.mythicWindow * MYTHIC_INTERVAL + MYTHIC_DURATION, winner: '' }
    }
    if (!open || this.mythicWindow === window || !this.mythicSpawnAllowed(window, second)) return
    const anchor = this.anchors[MYTHIC_SLOT]
    const point = this.respawnPoint(anchor, true)
    if (!point) return // Retry next second without consuming the event.
    this.marlinId = this.spawnNpc({ ...anchor, ...point, yaw: Math.random() * Math.PI * 2 })
    this.mythicWindow = window
    this.mythicResult = undefined
  }

  private mythicSpawnAllowed(window: number, second: number): boolean {
    if (!this.reserveMythicWindow) return true
    if (this.mythicReservation?.window !== window) {
      this.mythicReservation = { window, ready: false, retryAt: second }
    }
    const reservation = this.mythicReservation
    if (second >= reservation.retryAt) {
      // Reserve the window before showing a fish, even if the server stops before a catch can be saved.
      reservation.retryAt = Infinity
      void this.reserveMythicWindow(window).then(ready => { reservation.ready = ready }, error => {
        reservation.retryAt = this.serverSecond + 10
        console.error('[SERVER] Mythic window reservation will retry.', String(error))
      })
    }
    return reservation.ready
  }

  getMount(owner: string): Fish | undefined {
    return this.fish.mounts.get(owner)
  }

  playerZone(owner: string): OceanZone | undefined {
    const fish = this.getMount(owner)
    return fish ? this.zoneTriggers.get(fish.id)?.zone : undefined
  }

  reserve(owner: string, slot: number, mass = 1, skin = 0): boolean {
    if (this.getMount(owner)) return true
    const p = BOARDING_SPOTS[slot]
    if (!p) return false
    const restoredMass = Number.isInteger(mass) && mass >= 1 && mass <= 0x7fffffff ? mass : 1
    this.fish.set(this.nextId, { id: this.nextId++, owner, species: 0, skin, slot: -1,
      x: p.x, z: p.z, mass: restoredMass, yaw: p.yaw, shield: 0, tracking: false, tutorialProtected: false, powerShield: 0, boost: 0,
      boardState: 0, boardSlot: slot, boardingUntil: 0 })
    return true
  }

  beginBoarding(owner: string, id: number): boolean {
    const f = this.getMount(owner)
    if (!f || f.id !== id || f.boardState !== 0) return false
    // FishMount enforces shore clearance even while boarding. Send the corrected
    // seat in the first boarding snapshot so the landing and seat check agree.
    const clearance = riderShoreRadius(fishBodyScale(f))
    constrainToLagoon(f, clearance, clearance, unlockedOceanRadius(f.mass))
    f.boardState = 1; f.boardingUntil = this.time + BOARDING_TIMEOUT
    return true
  }

  finishBoarding(owner: string, id: number, tutorialProtected: boolean): boolean {
    const f = this.getMount(owner)
    if (!f || f.id !== id || f.boardState !== 1 || this.time > f.boardingUntil
      || this.time < f.boardingUntil - BOARDING_TIMEOUT + 0.8) return false
    f.boardState = 2; f.tracking = true; f.seenFrame = undefined
    f.swimReport = undefined; f.headingSample = undefined; f.motion = 0
    f.tutorialProtected = tutorialProtected
    f.shield = tutorialProtected ? 0 : ENTRY_SHIELD
    return true
  }

  beginDocking(owner: string, slot: number, landing: DockLanding): boolean {
    const f = this.getMount(owner)
    if (!f || f.boardState !== 2 || !BOARDING_SPOTS[slot]) return false
    f.boardState = 3; f.boardSlot = slot; f.tracking = false
    f.boardingUntil = this.time + BOARDING_TIMEOUT + 5
    f.dockLanding = landing; f.dockArrivalSeen = false; f.jumpTick = 0; f.motion = 0
    return true
  }

  finishDocking(owner: string): boolean {
    const f = this.getMount(owner)
    const spot = f && BOARDING_SPOTS[f.boardSlot]
    if (!f || f.boardState !== 3 || !spot) return false
    // Keep this exact fish and mass; parked fish never participate in arena combat.
    f.x = spot.x; f.z = spot.z; f.yaw = spot.yaw
    f.boardState = 0; f.tracking = false; f.boardingUntil = 0
    f.shield = 0; f.jumpTick = 0; f.motion = 0; f.dockLanding = undefined; f.dockArrivalSeen = undefined
    this.events.push({ type: 'parked', owner, mass: f.mass, skin: f.skin })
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
    // The avatar and the dismount acknowledgement can arrive on different ticks.
    // Remember a verified landing for this return, even if the player walks away immediately.
    if (f?.boardState === 3 && f.dockLanding) {
      const landing = f.dockLanding
      if (Math.hypot(position.x - landing.x, position.z - landing.z) <= 1.25
        && Math.abs(position.y - landing.y) <= .8) f.dockArrivalSeen = true
      return
    }
    // The server supplies the observed position and controls fish state.
    // A waiting fish stays reserved until its rider finishes the boarding animation.
    if (!f || f.boardState !== 2 || (!f.tracking && insideLobbyIsland(position.x, position.z)) || position.y > fishMaxRiderY(f) || !Number.isFinite(position.x) || !Number.isFinite(position.z)) return
    if (position.x < SEA.minX || position.x > SEA.maxX || position.z < SEA.minZ || position.z > SEA.maxZ || !insideLagoon(position.x, position.z) || position.y < -3) {
      this.leave(owner, 'You left the sea. Return to the dock to ride again.'); return
    }
    // A client cannot collect or bite in a locked area by reporting a position beyond its gate.
    const allowed = { x: position.x, z: position.z }
    constrainToUnlockedOcean(allowed, f.mass, LAGOON_CENTER_X, LAGOON_CENTER_Z)
    this.updateRiderHeading(f, allowed)
    f.x = allowed.x; f.z = allowed.z; f.tracking = true
  }

  reportSwim(owner: string, fishId: number, moving: boolean): void {
    const fish = this.getMount(owner)
    if (!fish || fish.id !== fishId || fish.boardState !== 2 || !fish.tracking) return
    fish.swimReport = { moving, received: this.time }
    if (!moving) {
      fish.headingSample = undefined
      fish.motion = 0
    }
  }

  private updateRiderHeading(fish: Fish, position: { x: number; z: number }): void {
    const report = fish.swimReport
    if (report && !report.moving && this.time - report.received < RIDER_SWIM_REPORT_LIFETIME) return

    const sample = fish.headingSample ??= { ...position, time: this.time }
    const elapsed = this.time - sample.time
    if (elapsed < RIDER_HEADING_SAMPLE_SECONDS - 1e-6) return
    const dx = position.x - sample.x, dz = position.z - sample.z
    const distanceSquared = dx * dx + dz * dz
    sample.x = position.x; sample.z = position.z; sample.time = this.time
    // Mounted avatars inherit some horizontal wave motion. Only turn from
    // sustained swim displacement, and rebase after a large position correction.
    const minDistance = SPEED * 0.4 * elapsed
    const maxDistance = SPEED * 2 * elapsed + 0.5
    fish.motion = distanceSquared >= minDistance * minDistance && distanceSquared <= maxDistance * maxDistance ? 1 : 0
    if (fish.motion) fish.yaw = Math.atan2(dx, dz)
  }

  acknowledgeFrame(owner: string, tick: number): void {
    const rider = this.getMount(owner)
    if (!rider || rider.boardState !== 2 || !rider.tracking || !Number.isInteger(tick)
      || tick < 0 || tick > this.tick || tick < (rider.seenFrame?.tick ?? 0)) return
    rider.seenFrame = { tick, received: this.tick }
  }

  // The avatar transform can lag a seated fish. Accept one movement-validated
  // contact for the next pickup pass without moving the rider for combat.
  reportPowerupTouch(owner: string, target: number, position: { x: number; y: number; z: number }): void {
    const rider = this.getMount(owner)
    if (!rider?.tracking || rider.boardState !== 2 || position.y > fishMaxRiderY(rider)) return
    const { x, z } = position
    if (!insideLagoon(x, z) || distanceSquared(x, z, LAGOON_CENTER_X, LAGOON_CENTER_Z) > unlockedOceanRadius(rider.mass) ** 2
      || distanceSquared(x, z, rider.x, rider.z) > 2.5 ** 2) return
    rider.powerupTouch = { target, x, z }
  }

  reportRoamingTouch(owner: string, report: { eater: number; prey: number; tick: number },
    sample?: { x: number; y: number; z: number }): void {
    const rider = this.getMount(owner), prey = this.fish.get(report.prey)
    if (!rider || rider.id !== report.eater || rider.boardState !== 2 || !rider.tracking || !prey?.trail) return
    if (rider.mass <= prey.mass || prey.shield > 0 || !withinSharkBoundary(rider)) return
    const position = sample && sample.y <= fishMaxRiderY(rider) && withinSharkBoundary(sample)
      && distanceSquared(sample.x, sample.z, LAGOON_CENTER_X, LAGOON_CENTER_Z) <= unlockedOceanRadius(rider.mass) ** 2
      ? sample : undefined
    prey.trail.report(this.tick, rider.id, report.tick, rider.seenFrame, position)
  }

  confirmSharkContact(owner: string, report: SharkTouch): void {
    const { eater, prey, tick } = report
    const rider = this.getMount(owner), shark = this.fish.get(eater)
    if (!rider || rider.id !== prey || rider.boardState !== 2 || !rider.tracking || !shark || !isShark(shark)) return
    // A touch from the idle window can arrive after the shark wakes up.
    if (tick < this.sharkActiveTick || tick > this.tick || tick < this.tick - 20 || rider.mass >= shark.mass) return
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
    const second = Math.floor(this.now() / 1000)
    if (second > this.serverSecond) {
      this.serverSecond = second
      this.updateMythic(second)
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const spawn = this.pending[i]
      const anchor = this.anchors[spawn.slot]
      const now = this.respawnClock(anchor.species === SHARK_SPECIES)
      if (spawn.at > now) continue
      const point = this.respawnPoint(spawn, true)
      if (!point) { spawn.at = now + 1; continue }
      this.spawnNpc({ ...anchor, ...point, yaw: Math.random() * Math.PI * 2 })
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
        if (f.boardState === 1 && this.time >= f.boardingUntil) {
          // A failed attempt must put the fish and boarding prompt back at its berth.
          const spot = BOARDING_SPOTS[f.boardSlot]
          f.x = spot.x; f.z = spot.z; f.yaw = spot.yaw
          f.boardState = 0; f.boardingUntil = 0
        }
        continue
      }
      if (f.shield > 0) {
        f.shield = isShark(f) ? Math.max(0, this.sharkActiveTick - this.tick) * ARENA_TICK_SECONDS
          : Math.max(0, f.shield - dt)
      }
      // Only riders collect food.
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
    const previousPvpPoses = this.pvpPoses
    this.pvpPoses = new Map()
    for (const fish of ordered) {
      if (!fish.owner || fish.shield > 0 || this.zoneTriggers.get(fish.id)?.zone !== DANGER_ZONE) continue
      this.pvpPoses.set(fish.id, { box: riderHitbox(fish, this.tick), protected: fish.tutorialProtected || fish.powerShield > 0 })
    }
    for (const eater of ordered) {
      const predator = isShark(eater)
      const mythic = isWildMythic(eater)
      if ((!eater.owner && !predator && !mythic) || !eater.tracking || !this.fish.has(eater.id)) continue
      const staticCatch = eater.owner ? staticNpcCatch(eater) : undefined
      for (const prey of ordered) {
        if (eater.id === prey.id || !this.fish.has(prey.id) || eater.mass <= prey.mass) continue
        if ((predator || mythic) && (!prey.owner || !withinSharkBoundary(prey))) continue
        if (prey.owner && (prey.boardState !== 2 || !prey.tracking)) continue
        const preyIsShark = isShark(prey)
        if (preyIsShark && prey.shield > 0) continue
        // Entry grace blocks PvP both ways. A collected shield protects its holder, who can still eat unshielded prey.
        if (prey.owner && (prey.tutorialProtected || eater.shield > 0 || prey.shield > 0 || prey.powerShield > 0)) continue
        let touching: boolean
        if (eater.owner && prey.owner) {
          // Both current poses must be in Danger Zone. Only sweep a pair whose
          // preceding poses also allowed PvP.
          const a = this.pvpPoses.get(eater.id), b = this.pvpPoses.get(prey.id)
          if (!a || !b) continue
          const previousB = previousPvpPoses.get(prey.id)
          touching = riderHitboxesTouch(a.box, b.box, previousPvpPoses.get(eater.id)?.box,
            previousB?.protected === false ? previousB.box : undefined)
        } else {
          touching = mythic ? mythicBodyContact(eater, prey, this.tick)
            : predator ? this.sharkContact.canBite(this.time, eater, prey)
            : prey.trail ? roamingCatchContact(eater, prey, this.tick) || prey.trail.matches(this.tick, eater, prey, this.sharkContact)
            : !!staticCatch && staticNpcInCatchRange(staticCatch, prey)
        }
        if (!touching) continue
        this.fish.delete(prey.id)
        this.zoneTriggers.delete(prey.id)
        const live = this.fish.get(eater.id)!
        // The hunt's catch size and reward stay fixed even when a rider dies.
        if (!mythic) live.mass += prey.mass
        if (predator) live.mass = Math.min(live.mass, SHARK_RULES.maxValue)
        if (eater.owner) this.events.push({ type: 'growth', owner: eater.owner, mass: live.mass, checkpoint: true })
        if (!prey.owner) {
          live.tutorialProtected = false
          const coins = npcCatchCoins(SPECIES[prey.species].rarity, prey.mass)
          this.pickup(live, 1, prey.id, prey.species, prey.x, prey.z, prey.mass, coins)
          this.events.push({ type: 'catch', owner: eater.owner, species: prey.species, mass: prey.mass })
        }
        // Player catches pay coins too, without adding a wild species to the Index.
        if (prey.owner && eater.owner) this.pickup(live, 2, prey.id, -1, prey.x, prey.z, prey.mass, prey.mass)
        if (prey.owner) this.events.push({ type: 'eaten', owner: prey.owner, eater: eater.owner, fishId: prey.id,
          eventId: this.session + ':eaten:' + prey.id, byShark: predator, byMythic: mythic, mass: prey.mass })
        if (prey.owner) this.events.push({ type: 'end', owner: prey.owner,
          reason: predator ? 'The Hammerhead Shark ate you. Your cash and discoveries are safe.'
            : mythic ? 'You touched a larger Mythic fish. Your cash and discoveries are safe.'
            : 'A larger player fish ate you. Your discoveries are safe.' })
        else if (prey.slot === MYTHIC_SLOT) {
          // Keep the window claimed after the fish is gone. Only the next timed event can refill it.
          this.marlinId = undefined
          this.mythicResult = { second: this.serverSecond, winner: eater.owner, species: prey.species }
        } else {
          const delay = preyIsShark ? SHARK_RULES.respawnSeconds
            : npcRespawnSeconds(SPECIES[prey.species].rarity, areaAtPoint(this.anchors[prey.slot]))
          this.pending.push({ at: this.respawnClock(preyIsShark) + delay, slot: prey.slot, x: prey.x, z: prey.z })
        }
      }
    }
    // Resolve rider contact at the current pose before the Mythic can escape.
    const marlin = this.marlinId === undefined ? undefined : this.fish.get(this.marlinId)
    if (marlin) swimMythic(dt, this.time, marlin, this.fish.mounts.values())
    // Capture the final positions for this tick, as sent in snapshots.
    marlin?.trail?.record(this.tick, marlin)
    if (shark && this.fish.has(shark.id)) shark.trail?.record(this.tick, shark)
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
      tick: this.tick, serverSecond: this.serverSecond, mythicResult: this.mythicResult,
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
    const roaming = npc && slot >= 0 && (slot === MYTHIC_SLOT || this.anchors[slot]?.species === SHARK_SPECIES)
    const area = areaAtPoint(npc && slot >= 0 ? this.anchors[slot] : previous)
    const common = area === 0
    const allowed = (p: SpawnPoint): boolean => {
      const radius = Math.hypot(p.x - LAGOON_CENTER_X, p.z - LAGOON_CENTER_Z)
      if (roaming) return insideLagoon(p.x, p.z, SHARK_WATER_MARGIN) && withinSharkBoundary(p, SHARK_WATER_MARGIN)
      return (npc || foodOutsideDock(p)) && (common ? radius < OCEAN_AREAS[0].outerRadius - 4
        : radius > OCEAN_AREAS[0].outerRadius + 4 && radius < stockedOceanRadius() - 4)
    }
    return (starter ? chooseDockSeaPoint(blockers, npc ? 12 : 14, npc ? 25 : 32, allowed) : undefined)
      ?? chooseAreaRespawnPoint(roaming ? DANGER_ZONE : area, blockers, allowed)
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

  private respawnClock(shark: boolean): number {
    // Five real minutes, independent of capped simulation steps and the preview's shifted Mythic clock.
    return shark ? Date.now() / 1000 : this.time
  }

  private sharkSpawnMass(): number {
    // Sample equipped mounts only when a spawn location is ready. A disconnected
    // player's mount can linger briefly while their profile is being saved.
    let largest = 0
    for (const [owner, fish] of this.fish.mounts) {
      if (this.onlinePlayers && !this.onlinePlayers.has(owner)) continue
      largest = Math.max(largest, fish.mass)
    }
    const { startValue, maxValue, respawnMultiplier } = SHARK_RULES
    if (largest === 0) return startValue
    // Vary the reward once a player can eat even a maximum-size shark.
    if (largest > maxValue) return startValue + Math.floor(Math.random() * (maxValue - startValue + 1))
    return Math.min(largest * respawnMultiplier, maxValue)
  }

  private spawnNpc(anchor: NpcAnchor): number {
    const predator = anchor.species === SHARK_SPECIES
    const roaming = predator || anchor.slot === MYTHIC_SLOT
    // The original editor anchor owns the zone. Only the occupants change.
    const original = this.anchors[anchor.slot]
    const species = roaming ? original.species
      : areaAtPoint(original) === DANGER_ZONE
        ? rollDangerSpecies(this.serverSecond) : rollSafeSpecies(original.species, this.serverSecond)
    const [min, max] = NPC_SIZE_RANGES[SPECIES[species].rarity]
    const mass = predator ? this.sharkSpawnMass() : min + Math.floor(Math.random() * (max - min + 1))
    const point = { x: anchor.x, z: anchor.z }
    if (predator) {
      this.sharkBrain.reset()
      // Start the full idle window on the spawn tick, including after a delayed respawn.
      this.sharkActiveTick = this.tick + Math.ceil(SHARK_RULES.spawnProtection / ARENA_TICK_SECONDS)
    }
    if (roaming) constrainSharkToWater(point)
    const id = this.nextId++
    const fish: Fish = { id, owner: '', species, skin: 0, slot: anchor.slot,
      trail: roaming ? new RoamingContact() : undefined,
      x: point.x, z: point.z, yaw: anchor.yaw, mass,
      shield: predator ? SHARK_RULES.spawnProtection : 0, tracking: roaming, tutorialProtected: false,
      powerShield: 0, boost: 0, motion: 0, boardState: 2, boardSlot: -1, boardingUntil: 0 }
    this.fish.set(id, fish)
    if (this.tick === 0) fish.trail?.record(0, fish)
    return id
  }

}
