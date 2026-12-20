import { engine, Entity, InputAction, inputSystem, MainCamera, PointerEventType, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'

type Mode = 'lobby' | 'fish'

const MOBILE_RIDE_CAMERA_PITCH = 51 * Math.PI / 180

/** Native camera aim for the final landing, including any boarding retries. */
export function mobileRideCameraTarget(seat: Vector3, facing: Vector3): Vector3 {
  const distance = Math.hypot(facing.x - seat.x, facing.z - seat.z)
  return Vector3.create(facing.x, seat.y - distance * Math.tan(MOBILE_RIDE_CAMERA_PITCH), facing.z)
}
const DEG = Math.PI / 180
// BACKFIRE's held-key orbit and normalized zoom rates and smoothing.
const ORBIT_RATE = 100 * DEG, ZOOM_RATE = 0.65
const MIN_ZOOM = 0.23, START_ZOOM = 0.53
const FOCUS_HEIGHT = 1.2
const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x))
const down = (key: InputAction): boolean => inputSystem.isPressed(key)
  || inputSystem.isTriggered(key, PointerEventType.PET_DOWN)

/** Mobile only. Explorer keeps its own camera until the first numbered button is used. */
export class MobileCameraControls {
  private camera?: Entity
  private mode?: Mode
  private waitForRelease = false
  private yaw = 0
  private pendingTurn = 0
  private pitch = 0
  private reach = 0
  private zoom = START_ZOOM
  private wantedZoom = START_ZOOM

  /** Return true while the scene is supplying the local player's view. */
  update(dt: number, mode: Mode | undefined): boolean {
    if (!isMobile()) return false
    const bound = MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
    const owns = this.camera !== undefined && bound === this.camera
    if (!mode || (this.mode !== undefined && this.mode !== mode) || (bound && !owns)
      || (owns && !this.mode)) {
      // A conversation owns its own rig. Never clear another camera's binding.
      this.release(owns)
      return false
    }
    const zin = down(InputAction.IA_ACTION_3), zout = down(InputAction.IA_ACTION_4)
    const left = down(InputAction.IA_ACTION_5), right = down(InputAction.IA_ACTION_6)
    const pressed = zin || zout || left || right
    // Numbered buttons borrow the view only while held. Explorer owns touch look
    // and pinch again on the very first input frame with no numbered button down.
    if (!pressed) {
      if (owns) this.release(true)
      this.waitForRelease = false
      return false
    }
    // Simultaneous zoom buttons also hand control back without needing to dock.
    if ((zin && zout) || this.waitForRelease) {
      if (zin && zout) this.release(owns)
      return false
    }
    const player = Transform.getOrNull(engine.PlayerEntity)
    const native = Transform.getOrNull(engine.CameraEntity)
    if (!player || !native) { this.release(owns); return false }

    const focus = player.position, fy = focus.y + FOCUS_HEIGHT
    if (!owns) {
      // Begin from the current native view. The arena's high overhead framing
      // would be out of scale for this dock; use the rider's own camera distance.
      const dx = native.position.x - focus.x, dz = native.position.z - focus.z
      const dy = native.position.y - fy, horizontal = Math.hypot(dx, dz)
      if (horizontal > 0.5) this.yaw = Math.atan2(-dx, -dz)
      else {
        const forward = Vector3.rotate(Vector3.Forward(), native.rotation)
        this.yaw = Math.atan2(forward.x, forward.z)
      }
      this.pitch = horizontal > 0.5 ? clamp(Math.atan2(dy, horizontal), 12 * DEG, 70 * DEG) : 25 * DEG
      this.reach = clamp(Math.hypot(dx, dy, dz) / START_ZOOM, 10, 45)
      this.wantedZoom = this.zoom = START_ZOOM
      this.pendingTurn = 0
      if (this.camera === undefined) {
        this.camera = engine.addEntity()
        Transform.create(this.camera)
        VirtualCamera.create(this.camera, { fov: 60,
          defaultTransition: { transitionMode: VirtualCamera.Transition.Time(.18) } })
      }
    }
    const e = this.camera!
    // Keep steering in FishMount relative to the displayed camera, just like the native view.
    const step = clamp(dt, 0, .1)
    this.wantedZoom = clamp(this.wantedZoom + (Number(zout) - Number(zin)) * ZOOM_RATE * step, MIN_ZOOM, 1)
    this.zoom += Math.abs(this.wantedZoom - this.zoom) < .001 ? this.wantedZoom - this.zoom
      : (this.wantedZoom - this.zoom) * (1 - Math.exp(-step / .12))
    this.pendingTurn = clamp(this.pendingTurn + (Number(right) - Number(left)) * ORBIT_RATE * step, -48 * DEG, 48 * DEG)
    const turn = Math.abs(this.pendingTurn) < .035 * DEG ? this.pendingTurn
      : clamp(this.pendingTurn * (1 - Math.exp(-step / .07)), -230 * DEG * step, 230 * DEG * step)
    this.yaw += turn
    this.pendingTurn -= turn
    const radius = this.zoom * this.reach
    const horizontal = Math.cos(this.pitch) * radius
    const x = focus.x - Math.sin(this.yaw) * horizontal, z = focus.z - Math.cos(this.yaw) * horizontal
    const y = fy + Math.sin(this.pitch) * radius
    const prev = Transform.get(e).position
    if (!owns || turn || Math.abs(x - prev.x) + Math.abs(y - prev.y) + Math.abs(z - prev.z) > .002) {
      const pose = Transform.getMutable(e)
      pose.position = Vector3.create(x, y, z)
      if (!owns || turn) pose.rotation = Quaternion.fromLookAt(pose.position, Vector3.create(focus.x, fy, focus.z))
    }
    if (!owns) MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: e })
    this.mode = mode
    return true
  }

  private release(owns: boolean): void {
    if (owns) MainCamera.getMutable(engine.CameraEntity).virtualCameraEntity = undefined
    this.mode = undefined
    this.waitForRelease = true
  }
}
