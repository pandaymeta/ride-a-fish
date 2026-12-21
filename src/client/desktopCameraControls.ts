import { engine, Entity, InputAction, inputSystem, MainCamera, PointerEventType, PointerLock,
  PrimaryPointerInfo, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'

type Mode = 'lobby' | 'fish'
type CameraPose = { offset: Vector3; rotation: Quaternion }
type CameraBlend = { from: CameraPose; returning: boolean; elapsed: number }

const WIDE_DISTANCE = 25
const FOCUS_HEIGHT = 1.2
const WIDE_TRANSITION_SECONDS = 1.2
const RETURN_SECONDS = .9
const DEGREES_PER_PIXEL = .15
const clampPitch = (degrees: number) => Math.min(85, Math.max(12, degrees))

// Store the offset in camera space so a turn between views follows an arc around the rider.
function relativePose(camera: { position: Vector3; rotation: Quaternion }, focus: Vector3): CameraPose {
  const { x, y, z, w } = camera.rotation
  const rotation = Quaternion.create(x, y, z, w)
  const inverse = Quaternion.create(-x, -y, -z, w)
  return { offset: Vector3.rotate(Vector3.subtract(camera.position, focus), inverse), rotation }
}

/** Explorer owns mouse-wheel zoom. The desktop 2 key toggles the wider orbit. */
export class DesktopCameraControls {
  private camera?: Entity
  private mode?: Mode
  private nativePose?: CameraPose
  private blend?: CameraBlend
  private yaw = 0
  private pitch = 0
  private widePose: CameraPose = {
    offset: Vector3.create(0, 0, -WIDE_DISTANCE),
    rotation: Quaternion.Identity()
  }

  update(dt: number, mode?: Mode): void {
    const bound = MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
    const owns = this.camera !== undefined && bound === this.camera
    if (!mode || (owns && this.mode !== mode) || (bound && !owns)) {
      // A dialogue can take over and later restore our binding. Release a restored camera.
      this.release(owns)
      return
    }
    const toggle = inputSystem.isTriggered(InputAction.IA_ACTION_4, PointerEventType.PET_DOWN)
    const normal = inputSystem.isTriggered(InputAction.IA_ACTION_3, PointerEventType.PET_DOWN)
    if (!owns && (!toggle || normal)) return

    const player = Transform.getOrNull(engine.PlayerEntity)
    const camera = Transform.getOrNull(engine.CameraEntity)
    if (!player || !camera) {
      this.release(owns)
      return
    }
    const focus = Vector3.create(player.position.x, player.position.y + FOCUS_HEIGHT, player.position.z)
    if (!owns) {
      this.mode = mode
      this.nativePose = relativePose(camera, focus)
      this.blend = undefined
      const forward = Vector3.rotate(Vector3.Forward(), camera.rotation)
      this.yaw = Math.atan2(forward.x, forward.z) * 180 / Math.PI
      this.pitch = clampPitch(Math.atan2(-forward.y, Math.hypot(forward.x, forward.z)) * 180 / Math.PI)
      this.widePose.rotation = Quaternion.fromEulerDegrees(this.pitch, this.yaw, 0)
      if (this.camera === undefined) {
        this.camera = engine.addEntity()
        Transform.create(this.camera)
        VirtualCamera.create(this.camera, { fov: 70,
          defaultTransition: { transitionMode: VirtualCamera.Transition.Time(WIDE_TRANSITION_SECONDS) } })
      }
    } else if (toggle || (normal && !this.blend?.returning)) {
      this.blend = { from: relativePose(camera, focus), returning: normal || !this.blend?.returning, elapsed: 0 }
    }

    if (owns && !this.blend?.returning && PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked) {
      const delta = PrimaryPointerInfo.getOrNull(engine.RootEntity)?.screenDelta
      if (delta && (delta.x || delta.y)) {
        this.yaw += delta.x * DEGREES_PER_PIXEL
        this.pitch = clampPitch(this.pitch + delta.y * DEGREES_PER_PIXEL)
        this.widePose.rotation = Quaternion.fromEulerDegrees(this.pitch, this.yaw, 0)
      }
    }

    let pose = this.widePose
    let finished = false
    const blend = this.blend
    if (blend) {
      blend.elapsed += Math.max(0, dt)
      const duration = blend.returning ? RETURN_SECONDS : WIDE_TRANSITION_SECONDS
      const progress = Math.min(1, blend.elapsed / duration)
      // Explorer finishes the last part of the return with its native blend.
      const mix = progress * progress * (3 - 2 * progress) * (blend.returning ? .9 : 1)
      const target = blend.returning ? this.nativePose! : this.widePose
      pose = {
        offset: Vector3.lerp(blend.from.offset, target.offset, mix),
        rotation: Quaternion.slerp(blend.from.rotation, target.rotation, mix)
      }
      finished = progress === 1
    }
    const entity = this.camera!
    const position = Vector3.add(focus, Vector3.rotate(pose.offset, pose.rotation))
    const previous = owns ? Transform.get(entity) : undefined
    const rotation = pose.rotation
    if (!previous || previous.rotation.x !== rotation.x || previous.rotation.y !== rotation.y
      || previous.rotation.z !== rotation.z || previous.rotation.w !== rotation.w
      || !Vector3.equals(previous.position, position)) {
      const transform = Transform.getMutable(entity)
      transform.position = position
      transform.rotation = rotation
    }
    if (!owns) MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: entity })
    if (finished) {
      this.blend = undefined
      if (blend?.returning) this.release(true)
    }
  }

  private release(owns: boolean): void {
    if (owns) MainCamera.getMutable(engine.CameraEntity).virtualCameraEntity = undefined
    this.mode = undefined
    this.nativePose = undefined
    this.blend = undefined
  }
}
