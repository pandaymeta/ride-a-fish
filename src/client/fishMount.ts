import { engine, Entity, InputAction, inputSystem, MainCamera, MeshCollider, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { movePlayerTo } from '~system/RestrictedActions'
import { SEA_Y, SPEED } from '../shared/config'
import { constrainToLagoon, moveFishInLagoon } from '../shared/lagoon'
import { unlockedOceanRadius } from '../shared/oceanAreas'
import { MobileSeatTrack } from './mobileSeatTrack'
import { mobileRideCameraTarget } from './mobileCameraControls'

// Stay within mobile Explorer's short walkable-support probe when lowering the seat.
const MAX_MOBILE_SEAT_DROP = .075
const MOBILE_FACING_TOLERANCE = 8 * Math.PI / 180
const MOBILE_TURN_SETTLE = 5 * Math.PI / 180
const MOBILE_FACING_INTERVAL = .4

function heading(rotation: Quaternion): number {
  const forward = Vector3.rotate(Vector3.Forward(), rotation)
  return Math.atan2(forward.x, forward.z)
}

function headingDifference(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
}

function currentMobileCameraTarget(position: Vector3): Vector3 | undefined {
  if (MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity) return
  const camera = Transform.getOrNull(engine.CameraEntity)
  if (!camera) return
  const forward = Vector3.rotate(Vector3.Forward(), camera.rotation)
  return Vector3.add(position, Vector3.scale(forward, 10))
}

// Native platform motion carries the avatar; input is gated by confirmed seating.
export class FishMount {
  readonly platform: Entity
  moving = false
  steering = 0
  failed = false
  private seated = false
  private checking = false
  private releaseMovement = true
  private settleDuration = 0.5
  private boarding = true
  private disposed = false
  private stableTime = 0
  private driftTime = 0
  private boardTime = 0
  private retryWait = 0
  private attempts = 0
  private supportJumpHeight = 0
  private steeringHeading?: number
  private lastFacingHeading?: number
  private facingCooldown = 0
  private facingRequest?: Promise<void>
  private placement?: Promise<void>
  private seatPromise?: Promise<boolean>
  private finishSeat?: (success: boolean) => void
  private readonly mobile = isMobile()
  private readonly track = new MobileSeatTrack()

  constructor(readonly root: Entity, private seatOffset: () => number, private bodyRadius: () => number,
    private onReseated: () => void, private mass: () => number, private surfaceY: () => number) {
    this.platform = engine.addEntity()
    if (this.mobile) {
      const seat = this.position
      // Keep the player's floor level while the visible fish pitches and banks.
      Transform.create(this.platform, { position: Vector3.create(seat.x, seat.y - 0.125, seat.z),
        scale: Vector3.create(1.8, 0.25, 1.8) })
    } else {
      Transform.create(this.platform, { parent: root, position: Vector3.create(0, this.seatHeight - 0.05, 0),
        scale: Vector3.create(1.25, 0.1, 1.25) })
    }
    MeshCollider.setBox(this.platform, 2)
  }

  get awaitingMovementRelease(): boolean { return this.releaseMovement }
  get jumpSupportRaised(): boolean { return this.supportJumpHeight > .01 }

  // Keep the desktop support surface 5 cm below the avatar landing target.
  get seatHeight(): number { return this.seatOffset() - .05 }
  get isSeated(): boolean { return this.seated && !this.disposed && !this.placement }

  get position(): Vector3 {
    const t = Transform.get(this.root)
    const seatHeight = this.seatOffset()
    if (this.mobile) {
      return Vector3.create(t.position.x, this.surfaceY() + this.supportJumpHeight + seatHeight, t.position.z)
    }
    return Vector3.add(t.position, Vector3.rotate(Vector3.create(0, seatHeight, 0), t.rotation))
  }

  get landingPosition(): Vector3 {
    const seat = this.position
    // Landing exactly on a support surface can make Android fall through it.
    // Land from above; seating is still checked against the original seat position.
    return this.mobile ? Vector3.create(seat.x, seat.y + 0.2, seat.z) : seat
  }

  syncSupport(jumpHeight = 0): void {
    if (this.disposed) return
    if (!this.mobile) {
      // Use this frame's rendered scale, including any growth since the last snapshot.
      const y = this.seatHeight - 0.05
      if (Math.abs(Transform.get(this.platform).position.y - y) > 0.001) Transform.getMutable(this.platform).position.y = y
      // The desktop floor inherits the final wave, jump and bank of the root.
      // Record that world-space seat before the next avatar sample arrives.
      if (this.seated) this.track.record(this.position)
      return
    }
    // A large descent update can drop the capsule out of floor contact. Keep
    // carrying the rider through the last part of the hop after a slow frame.
    this.supportJumpHeight = Math.max(jumpHeight, this.supportJumpHeight - MAX_MOBILE_SEAT_DROP)
    const seat = this.position
    const position = Transform.get(this.platform).position
    if (Math.abs(position.x - seat.x) > 0.001 || Math.abs(position.z - seat.z) > 0.001
      || Math.abs(position.y - (seat.y - 0.125)) > 0.001) {
      Transform.getMutable(this.platform).position = Vector3.create(seat.x, seat.y - 0.125, seat.z)
    }
    this.track.record(seat)
  }

  waitForSeat(recheck = false): Promise<boolean> {
    if (this.disposed || this.failed) return Promise.resolve(false)
    if (recheck && !this.finishSeat) {
      this.seated = false; this.boarding = true; this.releaseMovement = true
      this.stableTime = 0; this.boardTime = 0; this.settleDuration = 0.75
      this.track.reset()
      this.lastFacingHeading = undefined
      this.seatPromise = undefined
    }
    if (this.seated) return Promise.resolve(true)
    this.checking = true
    return this.seatPromise ?? (this.seatPromise = new Promise(resolve => { this.finishSeat = resolve }))
  }

  update(dt: number, speedMultiplier = 1, enabled = true): void {
    this.moving = false; this.steering = 0
    this.steeringHeading = undefined
    if (this.disposed || this.failed) return
    this.track.advance(dt)
    // Keep growth, idle wave motion and an existing overlap clear of the shore too.
    const rootPose = Transform.getMutable(this.root)
    const clearance = this.bodyRadius()
    const outerRadius = unlockedOceanRadius(this.mass())
    constrainToLagoon(rootPose.position, clearance, clearance, outerRadius)
    if (!this.checking) return
    this.retryWait = Math.max(0, this.retryWait - dt)
    if (this.boarding && (this.boardTime += dt) > 10) { this.fail(); return }
    if (this.placement) return
    const player = Transform.getOrNull(engine.PlayerEntity)?.position
    const seat = this.position
    const tolerance = this.boarding ? 0.12 : 0.55
    const nearSeat = (target: Vector3): boolean => !!player
      && (player.x - target.x) ** 2 + (player.z - target.z) ** 2 <= tolerance ** 2
      && Math.abs(player.y - target.y) <= 0.3
    const aligned = nearSeat(seat) || (!this.boarding && !!player && this.track.contains(player, tolerance, .3))
    if (aligned) {
      this.driftTime = 0
      if (!this.seated) {
        this.stableTime += Math.min(dt, 0.05)
        if (this.stableTime < this.settleDuration) return
        this.seated = true
        this.boarding = false
        this.attempts = 0
        this.finishSeat?.(true); this.finishSeat = undefined
      }
    } else {
      this.driftTime += Math.min(dt, 0.1)
      // One delayed avatar transform must not reset wave motion or reseat at the apex.
      // Persistent drift still uses the existing safe reseat/recovery path.
      if (this.boarding || !this.seated || this.driftTime >= 0.2) {
        this.seated = false; this.stableTime = 0
        if (this.boarding) this.releaseMovement = true
      }
      if (this.driftTime >= 0.2 && this.retryWait <= 0 && !this.facingRequest) {
        if (this.attempts >= 4) { this.fail(); return }
        this.attempts++; this.retryWait = 1; this.driftTime = 0
        this.placement = this.reseat().finally(() => { this.placement = undefined })
      }
      // Keep held swimming input through a delayed avatar sample while the seat is still valid.
      if (!this.seated || this.placement) return
    }
    if (!enabled) return
    const camera = Transform.getOrNull(engine.CameraEntity)
    const w = inputSystem.isPressed(InputAction.IA_FORWARD), s = inputSystem.isPressed(InputAction.IA_BACKWARD)
    const a = inputSystem.isPressed(InputAction.IA_LEFT), d = inputSystem.isPressed(InputAction.IA_RIGHT)
    // A held entry key must never become a swimming command when the seat unlocks.
    if (this.releaseMovement) {
      if (!w && !s && !a && !d) this.releaseMovement = false
      return
    }
    const forward = Number(w) - Number(s)
    const right = Number(d) - Number(a)
    this.steering = right
    this.moving = !!camera && (forward !== 0 || right !== 0)
    const t = Transform.getMutable(this.root)
    if (this.moving && camera) {
      const direction = Vector3.rotate(Vector3.Forward(), camera.rotation)
      const yaw = Math.atan2(direction.x, direction.z)
      const length = Math.hypot(forward, right)
      const x = (Math.sin(yaw) * forward + Math.cos(yaw) * right) / length
      const z = (Math.cos(yaw) * forward - Math.sin(yaw) * right) / length
      // Keep normal swimming speed down to 10 FPS. The lagoon sweep already
      // subdivides long steps, and the cap prevents a jump after a long stall.
      const step = Math.min(dt, 0.1) * SPEED * speedMultiplier
      moveFishInLagoon(t.position, x * step, z * step, clearance, outerRadius)
      const targetHeading = Math.atan2(x, z)
      this.steeringHeading = targetHeading
      t.rotation = Quaternion.slerp(t.rotation, Quaternion.fromEulerDegrees(0, targetHeading * 180 / Math.PI, 0), 1 - Math.exp(-dt * 12))
    }
  }

  syncMobileFacing(dt: number, enabled: boolean): void {
    if (!this.mobile) return
    this.facingCooldown = Math.max(0, this.facingCooldown - dt)
    if (!enabled || !this.isSeated || this.releaseMovement || this.jumpSupportRaised
      || this.facingRequest || this.facingCooldown > 0) return

    const player = Transform.getOrNull(engine.PlayerEntity)
    if (!player) return
    const yaw = heading(Transform.get(this.root).rotation)
    if (this.steeringHeading !== undefined && headingDifference(yaw, this.steeringHeading) > MOBILE_TURN_SETTLE) return
    if (headingDifference(yaw, heading(player.rotation)) <= MOBILE_FACING_TOLERANCE) {
      this.lastFacingHeading = undefined
      return
    }
    // Attempt each heading once until Explorer reports the new avatar rotation.
    if (this.lastFacingHeading !== undefined && headingDifference(yaw, this.lastFacingHeading) <= MOBILE_FACING_TOLERANCE) return
    const seat = this.position
    const position = player.position
    if ((seat.x - position.x) ** 2 + (seat.z - position.z) ** 2 > .7 ** 2 || Math.abs(seat.y - position.y) > .15) return
    const cameraTarget = currentMobileCameraTarget(position)
    if (!cameraTarget) return

    // On mobile the floor carries position only. Aim the avatar separately
    // after each turn so the camera stays independent of joystick steering.
    const avatarTarget = Vector3.create(position.x + Math.sin(yaw) * 10, position.y, position.z + Math.cos(yaw) * 10)
    this.lastFacingHeading = yaw
    this.facingCooldown = MOBILE_FACING_INTERVAL
    this.facingRequest = this.faceMobileRider({ ...position }, avatarTarget, cameraTarget)
      .finally(() => { this.facingRequest = undefined })
  }

  suspend(): Promise<void> {
    this.checking = false; this.seated = false; this.moving = false; this.boarding = false
    return this.placement ?? this.facingRequest ?? Promise.resolve()
  }

  dispose(): Promise<void> {
    this.disposed = true; this.seated = false; this.moving = false
    this.finishSeat?.(false); this.finishSeat = undefined
    engine.removeEntity(this.platform)
    // Let the native seat or facing request finish before returning to the lobby.
    return this.placement ?? this.facingRequest ?? Promise.resolve()
  }

  private async faceMobileRider(position: Vector3, avatarTarget: Vector3, cameraTarget: Vector3): Promise<void> {
    try {
      await movePlayerTo({ newRelativePosition: position, avatarTarget, cameraTarget })
    } catch (error) {
      if (!this.disposed) console.log('[CLIENT] Could not align mobile rider.', String(error))
    }
  }

  private async reseat(): Promise<void> {
    try {
      this.track.reset()
      this.lastFacingHeading = undefined
      const seat = this.landingPosition
      const forward = Vector3.rotate(Vector3.Forward(), Transform.get(this.root).rotation)
      const facing = Vector3.create(seat.x + forward.x * 10, seat.y, seat.z + forward.z * 10)
      // A boarding retry can run after the first landing. Use the same framing.
      // Once underway, align the avatar while preserving the current mobile view.
      const cameraTarget = this.mobile
        ? (this.boarding ? mobileRideCameraTarget(seat, facing) : currentMobileCameraTarget(seat))
        : undefined
      const avatarTarget = !this.mobile || cameraTarget ? facing : undefined
      const result = await movePlayerTo({ newRelativePosition: seat, duration: 0.12, avatarTarget, cameraTarget })
      if (result?.success !== false && this.checking && !this.disposed && !this.boarding) this.onReseated()
    } catch (error) {
      if (!this.disposed) console.log('[CLIENT] Retrying fish seat.', String(error))
    }
  }

  private fail(): void {
    this.failed = true; this.seated = false; this.moving = false
    this.finishSeat?.(false); this.finishSeat = undefined
  }
}
