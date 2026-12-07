import { engine, Entity, InputAction, inputSystem, MeshCollider, Transform } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { movePlayerTo } from '~system/RestrictedActions'
import { SEA_Y, SPEED } from '../shared/config'
import { constrainToLagoon, moveFishInLagoon } from '../shared/lagoon'
import { unlockedOceanRadius } from '../shared/oceanAreas'
import { riderSeatOffsetY } from '../shared/fishGeometry'
import { RIDER_HIP_HEIGHT } from './riderPose'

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
  private placement?: Promise<void>
  private seatPromise?: Promise<boolean>
  private finishSeat?: (success: boolean) => void
  private readonly mobile = isMobile()
  private previousSeat?: Vector3

  constructor(readonly root: Entity, private height: () => number, private bodyRadius: () => number,
    private onReseated: () => void, private mass: () => number) {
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

  get seatHeight(): number { return this.height() / 2 - RIDER_HIP_HEIGHT }
  get isSeated(): boolean { return this.seated && !this.disposed && !this.placement }

  get position(): Vector3 {
    const t = Transform.get(this.root)
    const offset = Vector3.rotate(Vector3.create(0, riderSeatOffsetY(this.height()), 0), t.rotation)
    return Vector3.add(t.position, offset)
  }

  get landingPosition(): Vector3 {
    const seat = this.position
    // Landing exactly on a support surface can make Android fall through it.
    // Land from above; seating is still checked against the original seat position.
    return this.mobile ? Vector3.create(seat.x, seat.y + 0.2, seat.z) : seat
  }

  syncSupport(): void {
    if (!this.mobile || this.disposed) return
    const seat = this.position
    const position = Transform.get(this.platform).position
    if (Math.abs(position.x - seat.x) > 0.001 || Math.abs(position.z - seat.z) > 0.001
      || Math.abs(position.y - (seat.y - 0.125)) > 0.001) {
      Transform.getMutable(this.platform).position = Vector3.create(seat.x, seat.y - 0.125, seat.z)
    }
  }

  waitForSeat(recheck = false): Promise<boolean> {
    if (this.disposed || this.failed) return Promise.resolve(false)
    if (recheck && !this.finishSeat) {
      this.seated = false; this.boarding = true; this.releaseMovement = true
      this.stableTime = 0; this.boardTime = 0; this.settleDuration = 0.75
      this.previousSeat = undefined
      this.seatPromise = undefined
    }
    if (this.seated) return Promise.resolve(true)
    this.checking = true
    return this.seatPromise ?? (this.seatPromise = new Promise(resolve => { this.finishSeat = resolve }))
  }

  update(dt: number, speedMultiplier = 1, enabled = true): void {
    this.moving = false; this.steering = 0
    if (this.disposed || this.failed) return
    // Keep growth, idle wave motion and an existing overlap clear of the shore too.
    const rootPose = Transform.getMutable(this.root)
    const clearance = this.bodyRadius()
    constrainToLagoon(rootPose.position, clearance, clearance, unlockedOceanRadius(this.mass()))
    if (!this.mobile) {
      const platform = Transform.getMutable(this.platform)
      if (Math.abs(platform.position.y - (this.seatHeight - 0.05)) > 0.001) platform.position.y = this.seatHeight - 0.05
    }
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
    // The player sample can lag the platform by one frame on mobile, especially in a jump.
    const aligned = nearSeat(seat) || (this.mobile && !this.boarding && !!this.previousSeat && nearSeat(this.previousSeat))
    this.previousSeat = { ...seat }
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
      if (this.driftTime >= 0.2 && this.retryWait <= 0) {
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
      const step = Math.min(dt, this.mobile ? 0.1 : 0.05) * SPEED * speedMultiplier
      moveFishInLagoon(t.position, x * step, z * step, this.bodyRadius(), unlockedOceanRadius(this.mass()))
      t.rotation = Quaternion.slerp(t.rotation, Quaternion.fromEulerDegrees(0, Math.atan2(x, z) * 180 / Math.PI, 0), 1 - Math.exp(-dt * 12))
    }
  }

  suspend(): Promise<void> {
    this.checking = false; this.seated = false; this.moving = false; this.boarding = false
    return this.placement ?? Promise.resolve()
  }

  dispose(): Promise<void> {
    this.disposed = true; this.seated = false; this.moving = false
    this.finishSeat?.(false); this.finishSeat = undefined
    engine.removeEntity(this.platform)
    // Let a previous seat teleport finish before the caller teleports back to the lobby.
    return this.placement ?? Promise.resolve()
  }

  private async reseat(): Promise<void> {
    try {
      const seat = this.landingPosition
      const forward = Vector3.rotate(Vector3.Forward(), Transform.get(this.root).rotation)
      const result = await movePlayerTo({ newRelativePosition: seat, duration: 0.12,
        avatarTarget: Vector3.create(seat.x + forward.x * 10, seat.y, seat.z + forward.z * 10) })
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
