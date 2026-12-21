import { FISH_SWIM_CLIP } from '../shared/fishAssets'
import { Animator, AvatarAnchorPointType, AvatarAttach, EngineInfo, engine, Entity, GltfContainer, InputAction, inputSystem, Material,
  MeshRenderer, PlayerIdentityData, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlatform, isMobile } from '@dcl/sdk/platform'

import { PLAYER_SKINS, SEA_Y, SPECIES } from '../shared/config'
import { isShark, SHARK_SPECIES } from '../shared/shark'
import { withinSharkBoundary } from '../shared/sharkWaters'
import { isWildMythic, MYTHIC_SLOT } from '../shared/mythic'
import type { SharkTouch } from '../shared/messages'
import { SharkMotion as RoamingFishMotion } from './sharkMotion'
import { fishBodyScale, fishMaxRiderY, fishWaterHeight, riderSeatOffsetY, riderShoreRadius } from '../shared/fishGeometry'
import { insideLagoon } from '../shared/lagoon'
import { distanceSquared, fishInEatingContact, roamingCatchContact } from '../shared/eating'
import { NPC_SLOTS } from '../shared/npcs'
import { areaAtPoint } from '../shared/areaBalance'
import { ArenaSnapshot, FishState, FoodState, room } from '../shared/messages'
import { NUMBER_UPDATE_INTERVAL, PlayerFishNumbers } from './fishNumbers'
import { ChaseCrown } from './chaseCrown'
import { FishMount } from './fishMount'
import { FishWaveMotion } from './fishWaveMotion'
import { FishJump } from './fishJump'
import { takeMobileRideJump } from './mobileControls'
import { NpcRarityBadge } from './npcRarityBadge'
import { PickupPrediction } from './pickupPrediction'
import type { LocalPickup } from './pickupPrediction'
import type { LocalPowerControls } from './powerups'
import { FishPowerEffects } from './fishPowerEffects'
import { FishWaterEffectsPool, WaterEffectCandidate } from './fishWaterEffectsPool'

const FOOD_MATERIAL = {
  albedoColor: { r: 101 / 255, g: 235 / 255, b: 53 / 255, a: 1 },
  castShadows: false, metallic: 0, roughness: 0.55, specularIntensity: 0.2, emissiveIntensity: 0
}
const NPC_IDLE_SPEED = 0.55
const NPC_IDLE_START_DISTANCE = 30
const NPC_IDLE_STOP_DISTANCE = 36
// Unity Explorer places the position anchor 0.75 m below the avatar root.
const AVATAR_POSITION_ANCHOR_LIFT = 0.75
const REMOTE_HEADING_MIN_DISTANCE = 0.04
const REMOTE_HEADING_SNAP_DISTANCE = 4

// Keep the rider, movement and network position on one axis. Slide only the
// visible fish back so the selected point on its spine sits under the hips.
function bodyOffsetZ(skin: number, scale: number): number {
  return -PLAYER_SKINS[skin].seat.z * scale
}

function inverseRotation(rotation: Quaternion): Quaternion {
  return Quaternion.create(-rotation.x, -rotation.y, -rotation.z, rotation.w)
}

function npcAnimationSpeed(state: FishState, roaming: boolean): number {
  if (!roaming || state.shield > 0) return NPC_IDLE_SPEED
  return (state.motion ?? 0) > 0 ? 1.35 : 1
}

function idleInRange(camera: Vector3 | undefined, position: Vector3, active: boolean): boolean {
  // A missing camera sample during a camera change is not a range crossing.
  if (!camera) return active
  const range = active ? NPC_IDLE_STOP_DISTANCE : NPC_IDLE_START_DISTANCE
  return Vector3.distanceSquared(camera, position) < range * range
}

interface FishView {
  root: Entity; body: Entity; waveMotion?: FishWaveMotion; jump?: FishJump; npcMotion?: RoamingFishMotion; powerEffects?: FishPowerEffects; waterCandidate?: WaterEffectCandidate; rarityBadge?: NpcRarityBadge; scale: number; state: FishState
  authored: boolean; moving: boolean; animationSpeed: number; lastTouchTick?: number; lastTouchAt?: number
  attached: boolean; lastX: number; lastZ: number; movingUntil: number
  riderAnchor?: { entity: Entity; lift?: number }
  remoteSwim?: { x: number; z: number; yaw: number; targetYaw: number }
}

export class ArenaView {
  readonly fish = new Map<number, FishView>()
  private food = new Map<number, Entity>()
  private foodPool: Entity[] = []
  private confirmedFood = new Map<number, number>()
  private confirmedFish = new Map<number, number>()
  private foodTargets: FoodState[] = []
  private npcTargets: FishState[] = []
  private confirmedMass = 0
  private prediction = new PickupPrediction((kind, id, visible) => this.pickupVisibility(kind, id, visible),
    pickup => this.contact(pickup))
  private playerNumbers = new PlayerFishNumbers()
  readonly chaseCrown = new ChaseCrown()
  private readonly waterEffects = new FishWaterEffectsPool()
  private readonly waterCandidates: WaterEffectCandidate[] = []
  private readonly playerStates: FishState[] = []
  private readonly remotePlayers = new Map<string, { position: Vector3; rotation: Quaternion }>()
  private numberClock = 0
  private mount?: FishMount
  private mountedFish?: number
  private sharkId?: number
  private runId = ''
  private snapshotTick = 0
  private populationLogged = false

  constructor(private contact: (pickup: LocalPickup) => void = () => {},
    private readonly localSplash?: (landing: boolean) => void) {
    // Reveal timed swimmers only when the server confirms an active spawn.
    for (const slot of [NPC_SLOTS.find(entry => entry?.species === SHARK_SPECIES), NPC_SLOTS[MYTHIC_SLOT]]) {
      if (!slot) continue
      const entity = engine.getEntityOrNullByName(slot.name)
      if (entity !== null) VisibilityComponent.createOrReplace(entity, { visible: false })
    }
    FishPowerEffects.preload()
    NpcRarityBadge.preload()
  }

  tutorialAvailable(kind: 'food' | 'fish', id: number): boolean {
    const entity = kind === 'food' ? this.food.get(id) : this.fish.get(id)?.root
    return entity !== undefined && (VisibilityComponent.getOrNull(entity)?.visible ?? true)
  }

  get localFishPosition(): Vector3 | undefined {
    return this.mount ? Transform.get(this.mount.root).position : undefined
  }

  localSharkContact(id: number | undefined): Omit<SharkTouch, 'tick'> | undefined {
    const rider = id === undefined ? undefined : this.fish.get(id)
    const shark = this.sharkId === undefined ? undefined : this.fish.get(this.sharkId)
    if (!rider || !shark || !this.localRiderSeated || !rider.state.owner) return
    if (shark.state.shield > 0 || shark.state.mass <= rider.state.mass || rider.state.shield > 0 || (rider.state.powerShield ?? 0) > 0) return
    const r = Transform.get(rider.root), s = Transform.get(shark.root)
    // Each rotated collision box, including the seat offset, fits inside one body scale.
    // Keep checking every frame at close range without building distant contact poses.
    const range = fishBodyScale(rider.state) + fishBodyScale(shark.state)
    if (distanceSquared(r.position.x, r.position.z, s.position.x, s.position.z) > range * range) return
    const yaw = (q: Quaternion) => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y))
    const pose = (t: typeof r) => ({ ...t.position, qx: t.rotation.x, qy: t.rotation.y, qz: t.rotation.z, qw: t.rotation.w })
    const sharkPose = pose(s), riderPose = pose(r)
    const touching = fishInEatingContact({ ...shark.state, yaw: yaw(s.rotation), pose: sharkPose },
      { ...rider.state, yaw: yaw(r.rotation), pose: riderPose })
    return touching ? { eater: shark.state.id, prey: rider.state.id, sharkPose, riderPose } : undefined
  }

  sharkContactDiagnostics(id: number | undefined): unknown {
    const rider = id === undefined ? undefined : this.fish.get(id)
    const shark = this.sharkId === undefined ? undefined : this.fish.get(this.sharkId)
    if (!rider || !shark) return { available: false }
    const r = Transform.get(rider.root), s = Transform.get(shark.root)
    const yaw = (q: Quaternion) => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y))
    const predator = { ...shark.state, x: s.position.x, z: s.position.z, yaw: yaw(s.rotation) }
    const prey = { ...rider.state, x: r.position.x, z: r.position.z, yaw: yaw(r.rotation) }
    return { available: true, visibleHeadContact: fishInEatingContact(predator, prey),
      shark: { x: predator.x, z: predator.z, yaw: predator.yaw }, fish: { x: prey.x, z: prey.z } }
  }

  get localRiderSeated(): boolean { return this.mount?.isSeated ?? false }
  get awaitingMovementRelease(): boolean { return this.mount?.awaitingMovementRelease ?? false }
  get mountFailed(): boolean { return this.mount?.failed ?? false }

  waitForLocalFishSeat(id: number, recheck = false): Promise<boolean> {
    return this.mountedFish === id && this.mount ? this.mount.waitForSeat(recheck) : Promise.resolve(false)
  }

  mountLocalFish(id: number, onReseated: () => void): Vector3 {
    this.confirmedMass = 0
    const view = this.fish.get(id)
    if (!view || view.authored) throw new Error('Player fish is not ready.')
    this.mount?.dispose()
    this.clearRiderAnchor(view)
    this.restoreFishBody(view)
    const t = Transform.getMutable(view.root)
    t.parent = engine.RootEntity
    t.position = Vector3.create(view.state.x, fishWaterHeight(view.state, view.scale), view.state.z)
    t.rotation = Quaternion.fromEulerDegrees(0, view.state.yaw * 180 / Math.PI, 0)
    view.attached = false
    this.mountedFish = id
    view.jump?.reset()
    this.mount = new FishMount(view.root, () => riderSeatOffsetY(view.state.skin, view.scale),
      () => riderShoreRadius(view.scale), onReseated, () => view.state.mass,
      () => fishWaterHeight(view.state, view.scale))
    return this.mount.landingPosition
  }

  get localFishAirborne(): boolean {
    return this.mountedFish !== undefined
      && (!!this.fish.get(this.mountedFish)?.jump?.airborne || !!this.mount?.jumpSupportRaised)
  }

  pauseLocalFish(): Promise<void> { return this.mount?.suspend() ?? Promise.resolve() }

  releaseLocalFish(id: number, hide = true): Promise<void> {
    let settled = Promise.resolve()
    this.prediction.endRide()
    this.confirmedMass = 0
    if (this.mountedFish === id) { settled = this.mount?.dispose() ?? settled; this.mount = undefined; this.mountedFish = undefined }
    const view = this.fish.get(id)
    if (!view || view.authored) return settled
    this.restoreFishBody(view)
    VisibilityComponent.createOrReplace(view.root, { visible: !hide, propagateToChildren: true })
    view.jump?.reset()
    const transform = Transform.getMutable(view.root)
    transform.parent = engine.RootEntity
    transform.position = Vector3.create(view.state.x, fishWaterHeight(view.state, view.scale), view.state.z)
    view.attached = false
    return settled
  }

  confirmPickup(kind: number, target: number, tick: number, mass = 0): void {
    this.prediction.confirm(kind, target)
    this.confirmedMass = Math.max(this.confirmedMass, mass)
    if (kind === 0) {
      this.confirmedFood.set(target, tick)
      this.foodTargets = this.foodTargets.filter(food => food.id !== target)
      const entity = this.food.get(target)
      if (entity !== undefined) { engine.removeEntity(entity); this.food.delete(target) }
    } else {
      this.confirmedFish.set(target, tick)
      this.npcTargets = this.npcTargets.filter(fish => fish.id !== target)
      const view = this.fish.get(target)
      if (view?.authored) {
        this.waterEffects.release(target)
        this.setNpcAnimation(view, false)
        VisibilityComponent.createOrReplace(view.root, { visible: false })
        view.rarityBadge?.dispose()
        this.fish.delete(target)
      }
    }
  }

  resetSnapshotState(): void {
    this.confirmedMass = 0
    this.confirmedFood.clear()
    this.confirmedFish.clear()
    this.apply({ runId: '', tick: 0, serverSecond: 0, fish: [], food: [] })
  }

  confirmRiderDefeat(id: number, tick: number): void {
    // A defeat can arrive ahead of an older roster. Keep the mount gone until
    // the roster has reached the tick that removed it.
    if (tick > this.snapshotTick) this.confirmedFish.set(id, tick)
    const view = this.fish.get(id)
    if (view && !view.authored && id !== this.mountedFish) this.removeFishView(id, view)
  }

  private removeFishView(id: number, view: FishView): void {
    view.rarityBadge?.dispose()
    view.powerEffects?.dispose()
    this.waterEffects.release(id)
    if (view.authored) {
      this.setNpcAnimation(view, false)
      VisibilityComponent.createOrReplace(view.root, { visible: false })
    } else {
      engine.removeEntity(view.body)
      if (view.riderAnchor) engine.removeEntity(view.riderAnchor.entity)
      engine.removeEntity(view.root)
    }
    this.fish.delete(id)
  }

  apply(snapshot: ArenaSnapshot, keepFish?: number, fullRoster = true): void {
    this.runId = snapshot.runId
    this.snapshotTick = snapshot.tick
    if (!this.populationLogged && snapshot.food.length > 0) {
      this.populationLogged = true
      console.log('[AREA SUPPLY]', JSON.stringify(Array.from({ length: 2 }, (_, area) => ({
        area,
        fish: snapshot.fish.filter(f => !f.owner && !isShark(f) && areaAtPoint(f) === area).length,
        food: snapshot.food.filter(f => areaAtPoint(f) === area).length,
        shield: snapshot.powerups?.filter(p => p.kind === 0 && areaAtPoint(p) === area).length ?? 0,
        speed: snapshot.powerups?.filter(p => p.kind === 1 && areaAtPoint(p) === area).length ?? 0
      }))))
    }
    if (fullRoster) {
      for (const [id, tick] of this.confirmedFood) if (snapshot.tick >= tick) this.confirmedFood.delete(id)
      for (const [id, tick] of this.confirmedFish) if (snapshot.tick >= tick) this.confirmedFish.delete(id)
    }
    const fishStates = snapshot.fish.filter(f => !this.confirmedFish.has(f.id))
    const foodStates = snapshot.food.filter(f => !this.confirmedFood.has(f.id))
    const present = new Set(fishStates.map(f => f.id))
    const foodIds = new Set(foodStates.map(f => f.id))
    this.foodTargets = foodStates
    this.npcTargets = fishStates.filter(f => !f.owner)
    if (fullRoster) this.prediction.reconcile(foodIds, present, snapshot.tick)
    for (const [id, view] of this.fish) {
      if (!present.has(id) && id !== keepFish) this.removeFishView(id, view)
    }
    for (const state of fishStates) {
      const current = this.fish.get(state.id)
      if (current) {
        if (!current.authored && state.skin !== current.state.skin) {
          // A parked mount keeps its network id. Swap only the body, preserving anchors and effects.
          GltfContainer.createOrReplace(current.body, { src: PLAYER_SKINS[state.skin].model,
            visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
          current.scale = fishBodyScale(state)
          const body = Transform.getMutable(current.body)
          body.scale = Vector3.create(current.scale, current.scale, current.scale)
          if (body.parent === current.root) body.position.z = bodyOffsetZ(state.skin, current.scale)
          Animator.createOrReplace(current.body, { states: [{ clip: FISH_SWIM_CLIP, playing: true, loop: true,
            speed: current.animationSpeed, weight: 1, shouldReset: false }] })
        }
        current.moving = Math.hypot(state.x - current.state.x, state.z - current.state.z) > 0.015
        current.state = state
        current.jump?.sync(state.jumpTick ?? 0, snapshot.tick)
        current.npcMotion?.push(snapshot.tick, state, fishStates)
      } else {
        const view = this.createFish(state, snapshot.tick)
        if (view) this.fish.set(state.id, view)
      }
    }
    for (const [id, entity] of this.food) {
      if (!foodIds.has(id)) {
        VisibilityComponent.createOrReplace(entity, { visible: false })
        this.foodPool.push(entity); this.food.delete(id)
      }
    }
    for (const food of foodStates) {
      if (this.food.has(food.id)) continue
      const pooled = this.foodPool.pop()
      const entity = pooled ?? engine.addEntity()
      const size = areaAtPoint(food) === 1 ? 0.96 : 0.48
      const position = Vector3.create(food.x, SEA_Y + size / 4, food.z)
      const scale = Vector3.create(size, size, size)
      if (pooled !== undefined) {
        const transform = Transform.getMutable(entity)
        transform.position = position
        transform.scale = scale
      }
      else {
        Transform.create(entity, { position, scale })
        MeshRenderer.setSphere(entity)
        Material.setPbrMaterial(entity, FOOD_MATERIAL)
      }
      VisibilityComponent.createOrReplace(entity, { visible: true })
      this.food.set(food.id, entity)
    }
  }

  update(dt: number, myMass: number, myFishId?: number, followPlayer = false, predictPickups = followPlayer, localPower?: LocalPowerControls,
    controlsBlocked = !predictPickups, showPlayerLabels = true, chaseTarget?: ArenaSnapshot['chaseTarget']): void {
    this.mount?.update(dt, localPower?.speedMultiplier ?? 1, followPlayer && !controlsBlocked)
    const alpha = 1 - Math.exp(-dt * 14)
    const playerStates = this.playerStates
    playerStates.length = 0
    this.waterCandidates.length = 0
    this.numberClock += dt
    const updateNumbers = this.numberClock >= NUMBER_UPDATE_INTERVAL
    if (updateNumbers) this.numberClock = 0
    const camera = Transform.getOrNull(engine.CameraEntity)?.position
    const localAvatar = Transform.getOrNull(engine.PlayerEntity)
    const local = localAvatar?.position
    const mobile = isMobile()
    const touchJump = mobile && takeMobileRideJump()
    const mine = myFishId === undefined ? undefined : this.fish.get(myFishId)
    if (predictPickups && followPlayer && this.localRiderSeated && mine && local && local.y <= fishMaxRiderY(mine.state)) {
      const position = this.mount && this.mountedFish === myFishId ? Transform.get(mine.root).position : local
      this.prediction.update(position, Math.max(myMass, this.confirmedMass), this.foodTargets, this.npcTargets)
    }
    const waveTime = Date.now() * 0.001
    const sceneVisible = !EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden
    const remotePlayers = this.remotePlayers
    remotePlayers.clear()
    for (const [entity, identity, transform] of engine.getEntitiesWith(PlayerIdentityData, Transform)) {
      if (entity !== engine.PlayerEntity) remotePlayers.set(identity.address.toLowerCase(), transform)
    }
    for (const [id, view] of this.fish) {
      // Stationary swimmers only need distance checks for their badge and idle clip.
      if (view.authored && !view.npcMotion && !updateNumbers) continue
      const boosting = id === myFishId ? !!localPower?.boosting : (view.state.boost ?? 0) > 0
      const remote = view.state.owner && view.state.boardState === 2 && id !== myFishId && id !== this.mountedFish
        ? remotePlayers.get(view.state.owner.toLowerCase()) : undefined
      // The avatar and arena arrive on separate clocks. A stale fish snapshot can be
      // many metres behind a boosted rider. Detach on shore or dismount instead.
      const rider = remote && remote.position.y >= SEA_Y - 0.75 && remote.position.y <= fishMaxRiderY(view.state)
        && insideLagoon(remote.position.x, remote.position.z) ? remote : undefined
      if (!rider) this.clearRiderAnchor(view)
      const localMount = id === this.mountedFish && !!this.mount
      const attachLocalBody = mobile && localMount && followPlayer && view.state.boardState === 2 && localAvatar !== null
      if (!attachLocalBody && !view.authored && Transform.get(view.body).parent === engine.PlayerEntity) {
        this.restoreFishBody(view)
      }
      if (!view.authored) {
        view.scale += (fishBodyScale(view.state) - view.scale) * (1 - Math.exp(-dt * 4))
        const swimHeight = fishWaterHeight(view.state, view.scale)
        const t = Transform.getMutable(view.root)
        if (id === this.mountedFish && this.mount) {
          view.moving = this.mount.moving
        } else if (id === myFishId && followPlayer && Transform.has(engine.PlayerEntity)) {
          const position = Transform.get(engine.PlayerEntity).position
          if (Math.hypot(position.x - view.lastX, position.z - view.lastZ) > 0.001) view.movingUntil = Date.now() + 140
          view.lastX = position.x; view.lastZ = position.z
          view.moving = Date.now() < view.movingUntil
          if (!view.attached) {
            t.parent = engine.PlayerEntity
            t.position = Vector3.create(0, swimHeight - position.y, 0)
            t.rotation = Quaternion.Identity()
            view.attached = true
          } else if (Math.abs(t.position.y - (swimHeight - position.y)) > 0.001) t.position.y = swimHeight - position.y
        } else if (rider) {
          const yaw = this.updateRemoteSwimYaw(view, rider.position, dt)
          t.rotation = Quaternion.fromEulerDegrees(0, yaw * 180 / Math.PI, 0)
        } else {
          t.position.x += (view.state.x - t.position.x) * alpha
          t.position.z += (view.state.z - t.position.z) * alpha
          t.rotation = Quaternion.slerp(t.rotation, Quaternion.fromEulerDegrees(0, view.state.yaw * 180 / Math.PI, 0), alpha)
        }
        if (!view.attached && Math.abs(t.position.y - swimHeight) > 0.001) t.position.y = swimHeight
        if (Math.abs(Transform.get(view.body).scale.y - view.scale) > 0.0001) {
          const body = Transform.getMutable(view.body)
          body.scale = Vector3.create(view.scale, view.scale, view.scale)
          if (body.parent === view.root) body.position.z = bodyOffsetZ(view.state.skin, view.scale)
        }
        // One clip continues without resetting its cursor when speed changes.
        // Player animations stay active at every distance.
        const speed = view.moving ? boosting ? 1.45 : 1 : 0.45
        if (speed !== view.animationSpeed) {
          Animator.getMutable(view.body).states[0].speed = speed
          view.animationSpeed = speed
        }
      } else {
        if (view.npcMotion) {
          const t = Transform.getMutable(view.root)
          const pose = view.npcMotion.sample(dt, followPlayer && this.localRiderSeated ? this.localFishPosition : undefined, myFishId)
          t.position.x = pose.x; t.position.z = pose.z
          t.position.y = fishWaterHeight(view.state, t.scale.y)
          t.rotation = Quaternion.fromEulerDegrees(0, pose.yaw * 180 / Math.PI, 0)
          if (sceneVisible && predictPickups && followPlayer && mine && this.localRiderSeated
            && local && local.y <= fishMaxRiderY(mine.state)) {
            this.reportRoamingTouch(mine, view, pose, local.y)
          }
          const targetScale = fishBodyScale(view.state)
          if (Math.abs(t.scale.y - targetScale) > 0.001) {
            const scale = t.scale.y + (targetScale - t.scale.y) * (1 - Math.exp(-dt * 4))
            t.scale = Vector3.create(scale, scale, scale)
          }
          view.scale = t.scale.y
        }
        if (updateNumbers) {
          const active = (!!view.npcMotion || (sceneVisible
            && idleInRange(camera, Transform.get(view.root).position, view.animationSpeed > 0)))
            && (VisibilityComponent.getOrNull(view.root)?.visible ?? true)
            && !this.prediction.hidden(1, id)
          this.setNpcAnimation(view, active)
        }
      }
      const jumpReady = localMount && followPlayer && predictPickups && this.localRiderSeated
        && !this.mount!.awaitingMovementRelease && !this.mount!.jumpSupportRaised
      const jumpHeld = localMount && inputSystem.isPressed(InputAction.IA_JUMP)
      if (view.jump?.update(dt, jumpReady && !controlsBlocked, jumpHeld, localMount && touchJump)) {
        void room.send('jump', { fishId: id })
      }
      const jumpHeight = view.jump?.height ?? 0
      if (view.waveMotion) {
        const ready = view.state.boardState === 2 && (localMount ? followPlayer && (predictPickups || !controlsBlocked) && this.localRiderSeated : !view.attached)
        const moving = view.npcMotion ? view.state.shield <= 0 : view.moving
        const bodyHeight = (view.state.owner ? PLAYER_SKINS[view.state.skin].height : SPECIES[view.state.species].height) * view.scale
        view.waveMotion.update(view.root, fishWaterHeight(view.state, view.scale), waveTime, dt,
          moving, boosting, ready, bodyHeight,
          localMount ? this.mount!.steering : 0, jumpHeight, view.jump?.velocity ?? 0, view.jump?.airborne ?? false)
        if (attachLocalBody && localAvatar) {
          this.followLocalAvatar(view, localAvatar.rotation, riderSeatOffsetY(view.state.skin, view.scale))
        }
        if (rider) {
          const seatOffset = riderSeatOffsetY(view.state.skin, view.scale)
          // Wake and badge systems use the scene-space pose. The visible mesh follows the renderer.
          const pose = Transform.getMutable(view.root)
          const offset = Vector3.rotate(Vector3.create(0, seatOffset, 0), pose.rotation)
          pose.position = Vector3.subtract(rider.position, offset)
          if (localAvatar) this.updateRiderAnchor(view, rider, localAvatar, seatOffset, pose.rotation)
        }
      }
      if (view.waterCandidate) {
        const height = view.state.owner ? PLAYER_SKINS[view.state.skin].height : SPECIES[view.state.species].height
        const visible = view.state.boardState === 2 && sceneVisible && (id !== myFishId || followPlayer)
          && (VisibilityComponent.getOrNull(view.root)?.visible ?? true) && !this.prediction.hidden(1, id)
        const fast = boosting || (!!view.npcMotion && (view.state.motion ?? 0) > 0)
        const candidate = view.waterCandidate
        candidate.bodyHeight = height * view.scale; candidate.fast = fast; candidate.boosting = boosting; candidate.mass = view.state.mass; candidate.allowed = visible
        candidate.local = id === myFishId; candidate.jumpHeight = jumpHeight
        candidate.onSplash = jumpReady ? this.localSplash : undefined
        this.waterCandidates.push(candidate)
      }
      if (view.powerEffects) {
        const shielded = id === myFishId && localPower ? localPower.shielded : (view.state.powerShield ?? 0) > 0
        view.powerEffects.update(shielded, boosting ? PLAYER_SKINS[view.state.skin].id : undefined)
      }
      if (view.state.owner) {
        if (view.state.boardState === 2 && (id !== myFishId || followPlayer)) playerStates.push(view.state)
      } else if (view.rarityBadge && updateNumbers && camera && local && !this.prediction.hidden(1, id)) {
        const position = Transform.get(view.root).position
        view.rarityBadge.update(view.state.mass, myMass, Vector3.distance(camera, position),
          Vector3.distance(local, position), view.scale, SPECIES[view.state.species].height)
      }
    }
    // Wave and jump motion must finish before updating the mobile rider's level floor.
    this.mount?.syncSupport(this.mountedFish !== undefined ? this.fish.get(this.mountedFish)?.jump?.height : 0)
    this.waterEffects.update(dt, this.waterCandidates, camera)
    this.playerNumbers.update(dt, playerStates, myMass, sceneVisible && showPlayerLabels)
    if (sceneVisible && chaseTarget) {
      const self = PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address.toLowerCase() === chaseTarget.address
      this.chaseCrown.update(dt, local, chaseTarget, self ? local : remotePlayers.get(chaseTarget.address)?.position)
    } else this.chaseCrown.hide()
  }

  private reportRoamingTouch(rider: FishView, prey: FishView, pose: { tick: number; x: number; z: number; yaw: number }, y: number): void {
    const mass = Math.max(rider.state.mass, this.confirmedMass)
    if (mass <= prey.state.mass || prey.state.shield > 0) return
    const { position, rotation: q } = Transform.get(rider.root)
    // Skip pose copies and body tests for distant swimmers.
    const range = rider.scale + prey.scale
    if (distanceSquared(position.x, position.z, pose.x, pose.z) > range * range) {
      if (prey.lastTouchAt !== undefined) {
        this.prediction.leftSwimmer(prey.state.id)
        prey.lastTouchAt = undefined
      }
      return
    }
    if (!withinSharkBoundary(position)) return
    // A lost report should not dissolve a sustained overlap during a gap.
    const now = Date.now()
    if (prey.lastTouchTick === this.snapshotTick && now - (prey.lastTouchAt ?? 0) < 250) return
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y))
    if (!roamingCatchContact({ ...rider.state, mass, x: position.x, z: position.z, yaw },
      { ...prey.state, ...pose }, this.snapshotTick)) return
    // Keep tracking and retrying the hidden swimmer until the server resolves the bite.
    this.prediction.roamingBite(prey.state.id, mass, pose.tick)
    prey.lastTouchTick = this.snapshotTick; prey.lastTouchAt = now
    void room.send('roamingTouch', { runId: this.runId, eater: rider.state.id, prey: prey.state.id, tick: pose.tick,
      rider: { x: position.x, y, z: position.z, seenTick: this.snapshotTick } })
  }

  private updateRemoteSwimYaw(view: FishView, position: Vector3, dt: number): number {
    const swim = view.remoteSwim ??= { x: position.x, z: position.z, yaw: view.state.yaw, targetYaw: view.state.yaw }
    const dx = position.x - swim.x
    const dz = position.z - swim.z
    const distanceSquared = dx * dx + dz * dz
    if (distanceSquared >= REMOTE_HEADING_MIN_DISTANCE ** 2) {
      swim.x = position.x
      swim.z = position.z
      // A large position correction gives no useful swim direction.
      swim.targetYaw = distanceSquared >= REMOTE_HEADING_SNAP_DISTANCE ** 2 ? view.state.yaw : Math.atan2(dx, dz)
    }
    // Hold the last heading between position samples and ease across the shortest turn.
    const angle = swim.targetYaw - swim.yaw
    swim.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 22))
    return swim.yaw
  }

  private followLocalAvatar(view: FishView, avatarRotation: Quaternion, seatHeight: number): void {
    // The collider and gameplay position stay in scene space. Only the visible
    // mesh follows the same native transform as the seated avatar.
    const worldRotation = Transform.get(view.root).rotation
    const rotation = Quaternion.multiply(inverseRotation(avatarRotation), worldRotation)
    const offset = Vector3.rotate(Vector3.create(0, -seatHeight, bodyOffsetZ(view.state.skin, view.scale)), rotation)
    const pose = Transform.get(view.body)
    if (pose.parent === engine.PlayerEntity && Vector3.distanceSquared(pose.position, offset) < .000001
      && Math.abs(pose.rotation.x - rotation.x) < .0005 && Math.abs(pose.rotation.y - rotation.y) < .0005
      && Math.abs(pose.rotation.z - rotation.z) < .0005 && Math.abs(pose.rotation.w - rotation.w) < .0005) return
    const body = Transform.getMutable(view.body)
    body.parent = engine.PlayerEntity
    body.position = offset
    body.rotation = rotation
  }

  private restoreFishBody(view: FishView): void {
    if (Transform.get(view.body).parent === view.root) return
    const body = Transform.getMutable(view.body)
    body.parent = view.root
    body.position = Vector3.create(0, 0, bodyOffsetZ(view.state.skin, view.scale))
    body.rotation = Quaternion.Identity()
  }

  private updateRiderAnchor(view: FishView, rider: { position: Vector3; rotation: Quaternion },
    observer: { position: Vector3; rotation: Quaternion }, seatOffset: number, worldRotation: Quaternion): void {
    if (!view.riderAnchor) {
      const entity = engine.addEntity()
      Transform.create(entity, { position: Vector3.create(0, -1024, 0) })
      AvatarAttach.create(entity, { avatarId: view.state.owner, anchorPointId: AvatarAnchorPointType.AAPT_POSITION })
      view.riderAnchor = { entity }
    }
    const anchor = view.riderAnchor
    const anchorPose = Transform.get(anchor.entity)
    const desktop = getPlatform() === 'desktop'
    if (anchor.lift === undefined) {
      // Wait for the renderer to resolve the attachment before moving the model to it.
      const rendered = Vector3.add(observer.position, anchorPose.position)
      if (desktop) {
        // Unity's fixed pivot is independent of the age of the two pose samples.
        // Measuring their difference mid-jump can lock in a wrong seat height.
        if (rendered.y < 0 || !insideLagoon(rendered.x, rendered.z)) return
        anchor.lift = AVATAR_POSITION_ANCHOR_LIFT
      } else {
        if (Math.hypot(rendered.x - rider.position.x, rendered.z - rider.position.z) > 2) return
        const lift = rider.position.y - rendered.y
        if (Math.abs(lift - AVATAR_POSITION_ANCHOR_LIFT) < 0.25) anchor.lift = AVATAR_POSITION_ANCHOR_LIFT
        else if (Math.abs(lift) < 0.25) anchor.lift = 0
        else return
      }
    }
    // Unity reports the native anchor rotation relative to the observing avatar.
    // Cancel the anchor's rotation while keeping its native position tracking.
    const anchorRotation = desktop ? Quaternion.multiply(observer.rotation, anchorPose.rotation) : rider.rotation
    const inverseAnchor = inverseRotation(anchorRotation)
    const rotation = Quaternion.multiply(inverseAnchor, worldRotation)
    const seatToBody = Vector3.rotate(Vector3.create(0, -seatOffset, bodyOffsetZ(view.state.skin, view.scale)), worldRotation)
    seatToBody.y += anchor.lift
    const offset = Vector3.rotate(seatToBody, inverseAnchor)
    const current = Transform.get(view.body)
    if (current.parent === anchor.entity && Vector3.distanceSquared(current.position, offset) < 0.000001
      && Math.abs(current.rotation.x - rotation.x) < 0.0005 && Math.abs(current.rotation.y - rotation.y) < 0.0005
      && Math.abs(current.rotation.z - rotation.z) < 0.0005 && Math.abs(current.rotation.w - rotation.w) < 0.0005) return
    const body = Transform.getMutable(view.body)
    body.parent = anchor.entity
    body.position = offset
    body.rotation = rotation
  }

  private clearRiderAnchor(view: FishView): void {
    view.remoteSwim = undefined
    if (!view.riderAnchor) return
    if (view.riderAnchor.lift !== undefined) this.restoreFishBody(view)
    engine.removeEntity(view.riderAnchor.entity)
    view.riderAnchor = undefined
  }

  private pickupVisibility(kind: number, id: number, visible: boolean): void {
    if (kind === 0) {
      const entity = this.food.get(id)
      if (entity !== undefined) VisibilityComponent.createOrReplace(entity, { visible })
      return
    }
    const view = this.fish.get(id)
    if (!view?.authored) return
    VisibilityComponent.createOrReplace(view.root, { visible })
    if (!visible) this.setNpcAnimation(view, false)
    if (!visible) view.rarityBadge?.hide()
  }

  private setNpcAnimation(view: FishView, active: boolean): void {
    const speed = active ? npcAnimationSpeed(view.state, !!view.npcMotion) : 0
    if (view.animationSpeed === speed) return
    const animator = Animator.getMutableOrNull(view.body)
    const animation = animator?.states.find(state => state.clip === FISH_SWIM_CLIP)
    if (!animation) return
    // Hold the current swim pose at zero speed. Stopping a stationary fish's
    // clip can expose the model's rest pose and snap its tail on re-entry.
    if (view.npcMotion) animation.playing = active
    animation.speed = speed
    view.animationSpeed = speed
  }

  private createFish(state: FishState, tick: number): FishView | undefined {
    const authored = !state.owner
    let root: Entity, body: Entity
    const scale = fishBodyScale(state)
    if (authored) {
      const entity = engine.getEntityOrNullByName(NPC_SLOTS[state.slot]?.name ?? '')
      if (entity === null || !Transform.has(entity)) return
      root = body = entity
      // Keep the editor entity and its shadow settings. A respawn may be a different species.
      const src = SPECIES[state.species].model
      if (GltfContainer.getOrNull(body)?.src !== src) {
        GltfContainer.createOrReplace(body, { src, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
      }
      const transform = Transform.getMutable(root)
      transform.position.x = state.x; transform.position.z = state.z
      transform.scale = Vector3.create(scale, scale, scale)
      transform.position.y = fishWaterHeight(state, scale)
      transform.rotation = Quaternion.fromEulerDegrees(0, state.yaw * 180 / Math.PI, 0)
      VisibilityComponent.createOrReplace(root, { visible: true })
    } else {
      root = engine.addEntity()
      Transform.create(root, { position: Vector3.create(state.x, fishWaterHeight(state, scale), state.z),
        rotation: Quaternion.fromEulerDegrees(0, state.yaw * 180 / Math.PI, 0) })
      body = engine.addEntity()
      Transform.create(body, { parent: root, position: Vector3.create(0, 0, bodyOffsetZ(state.skin, scale)),
        scale: Vector3.create(scale, scale, scale) })
      GltfContainer.create(body, { src: PLAYER_SKINS[state.skin].model, visibleMeshesCollisionMask: 0,
        invisibleMeshesCollisionMask: 0 })
    }
    const roaming = isShark(state) || isWildMythic(state)
    let animationSpeed = authored ? npcAnimationSpeed(state, roaming) : 0.45
    if (authored && !roaming) {
      const visible = !EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden
      animationSpeed = visible && idleInRange(Transform.getOrNull(engine.CameraEntity)?.position,
        Transform.get(root).position, false) ? NPC_IDLE_SPEED : 0
    }
    Animator.createOrReplace(body, { states: [{ clip: FISH_SWIM_CLIP, playing: true, loop: true,
      speed: animationSpeed, weight: 1, shouldReset: false }] })
    const rarityBadge = authored ? new NpcRarityBadge(root, SPECIES[state.species].rarity, roaming) : undefined
    if (isShark(state)) this.sharkId = state.id
    const waveMotion = !authored || roaming ? new FishWaveMotion() : undefined
    const jump = state.owner ? new FishJump() : undefined
    jump?.sync(state.jumpTick ?? 0, tick)
    const npcMotion = roaming ? new RoamingFishMotion() : undefined
    npcMotion?.push(tick, state)
    const powerEffects = authored ? undefined : new FishPowerEffects(body)
    const waterCandidate: WaterEffectCandidate | undefined = !authored || roaming
      ? { id: state.id, root, bodyHeight: 0, fast: false, boosting: false, allowed: false, local: false,
        shark: isShark(state), jumpHeight: 0, distance: Infinity } : undefined
    return { root, body, waveMotion, jump, npcMotion, powerEffects, waterCandidate, rarityBadge, state, scale, authored, moving: false, animationSpeed,
      attached: false, lastX: state.x, lastZ: state.z, movingUntil: 0 }
  }
}
