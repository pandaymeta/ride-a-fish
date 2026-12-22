import { AvatarAttach, AvatarAnchorPointType, Billboard, BillboardMode, engine, Entity, InputAction, inputSystem, Material, MaterialTransparencyMode,
  MeshRenderer, PointerEventType, TextureFilterMode, TextureWrapMode, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { getPlatform } from '@dcl/sdk/platform'
import { CHASE_TARGET_ADDRESS } from '../shared/config'
import { ChaseTarget, room } from '../shared/messages'
import { PLAYER_NUMBER_DISTANCE, playerBadgePlacement, UNRESOLVED_AVATAR_ANCHOR_Y } from './fishNumbers'

const CHASE_RANGE = 200
const SNAP_DISTANCE_SQUARED = 8 ** 2
const KEEP_AVATAR_DISTANCE_SQUARED = 16 ** 2
const CROWN = 'assets/Images/ui/chase-crown.png'
const CROWN_HALF_HEIGHT_BELOW_CENTER = .38
const CROWN_ANGULAR_SIZE = .065
const DESKTOP_BADGE_CROWN_SIZE = 2
const MOBILE_BADGE_CROWN_SIZE = 2.35
const CROWN_BOTTOM_FROM_BADGE = .5

export class ChaseCrown {
  private entity?: Entity
  private owner?: string
  private position?: Vector3
  private nativeAnchor?: { address: string; root: Entity; facing: Entity }
  private followingAvatar = false

  pollToggle(address: string, runId: string, fishId: number, session: string): void {
    if (!address || address !== CHASE_TARGET_ADDRESS || getPlatform() !== 'desktop') return
    // Desktop 4. Mobile uses this action to orbit the camera.
    const press = inputSystem.getInputCommand(InputAction.IA_ACTION_6, PointerEventType.PET_DOWN)
    if (press) void room.send('toggleChaseCrown', { runId, fishId, requestId: session + '-' + press.timestamp })
  }

  hide(): void {
    if (this.entity !== undefined) engine.removeEntity(this.entity)
    this.entity = undefined
    this.releaseNativeAnchor()
    this.owner = undefined
    this.position = undefined
    this.followingAvatar = false
  }

  update(dt: number, local: Vector3 | undefined, target: ChaseTarget | undefined, avatar?: Vector3, badge?: Entity): void {
    if (!target || !local) return this.hide()
    const camera = Transform.getOrNull(engine.CameraEntity)
    const readyBadge = badge !== undefined && Transform.has(badge) ? badge : undefined
    const disagreement = this.owner === target.address && this.followingAvatar
      ? KEEP_AVATAR_DISTANCE_SQUARED : SNAP_DISTANCE_SQUARED
    // The rendered badge and server position arrive on different clocks.
    // Use the badge whenever its avatar attachment is resolved.
    const live = readyBadge !== undefined || (!!avatar && Vector3.distanceSquared(avatar, local) <= PLAYER_NUMBER_DISTANCE ** 2
      && (avatar === local || Vector3.distanceSquared(avatar, target) < disagreement))
    const point = live && avatar ? avatar : target
    // Measure across the water so jumping or zooming never changes the cutoff.
    if (!camera || (point.x - local.x) ** 2 + (point.z - local.z) ** 2 > CHASE_RANGE ** 2) return this.hide()

    // Follow the actual avatar when rendered. Smooth only the distant server samples.
    this.position = !live && this.owner === target.address && this.position
      && Vector3.distanceSquared(this.position, point) < SNAP_DISTANCE_SQUARED
      ? Vector3.lerp(this.position, point, 1 - Math.exp(-dt * 14))
      : Vector3.clone(point)
    this.owner = target.address
    this.followingAvatar = live
    if (live) {
      const desktop = getPlatform() === 'desktop'
      if (readyBadge !== undefined) {
        // The badge's parent already handles billboarding and avatar tracking.
        const size = desktop ? DESKTOP_BADGE_CROWN_SIZE : MOBILE_BADGE_CROWN_SIZE
        this.place(readyBadge, Vector3.create(0, CROWN_BOTTOM_FROM_BADGE + size * CROWN_HALF_HEIGHT_BELOW_CENTER, 0), size)
        // Keep the head anchor ready while the camera is near the native-tag handoff.
        if (desktop && Vector3.distanceSquared(camera.position, point) < 24 ** 2) this.getNativeAnchor(target.address)
        else this.releaseNativeAnchor()
        return
      }
      // The desktop's close-range plate is native UI and has no SDK entity.
      // Anchor to the same animated head and reserve room for the name and size.
      const anchor = this.getNativeAnchor(target.address)
      if (Transform.get(anchor.root).position.y > UNRESOLVED_AVATAR_ANCHOR_Y) {
        const horizontal = Math.hypot(camera.position.x - point.x, camera.position.z - point.z)
        const distance = Math.max(.1, Math.hypot(horizontal, camera.position.y - point.y - 1.5))
        let size = distance * CROWN_ANGULAR_SIZE
        let centerY = .32 * horizontal / distance + distance * .052 + size * (CROWN_HALF_HEIGHT_BELOW_CENTER + .05)
        if (desktop) {
          // Arrive at the badge stack's exact scale and height before the handoff.
          const cameraDistance = Math.hypot(horizontal, camera.position.y - point.y)
          const blend = Math.max(0, Math.min(1, (cameraDistance - 14) / 3))
          const stack = playerBadgePlacement(point, camera.position, true)
          const stackY = stack.centerY + stack.size * (CROWN_BOTTOM_FROM_BADGE + DESKTOP_BADGE_CROWN_SIZE * CROWN_HALF_HEIGHT_BELOW_CENTER)
          centerY += (stackY - centerY) * blend
          size += (stack.size * DESKTOP_BADGE_CROWN_SIZE - size) * blend
        }
        this.place(anchor.facing, Vector3.create(0, centerY, 0), size)
        return
      }
    } else {
      this.releaseNativeAnchor()
    }

    const ray = Vector3.subtract(this.position, camera.position)
    ray.y += 2.1
    const distance = Vector3.length(ray)
    if (distance < .1) return this.hide()

    // Keep the same viewing angle while bringing distant crowns inside the
    // near scene, clear of ocean fog. Screen-up also works in top-down views.
    const depth = Math.min(distance, 32)
    const size = depth * CROWN_ANGULAR_SIZE
    const lift = depth * (.038 + Math.min(.04, 3 / distance))
    const up = Vector3.rotate(Vector3.Up(), camera.rotation)
    const center = Vector3.add(camera.position, Vector3.scale(ray, depth / distance))
    this.place(engine.RootEntity, Vector3.add(center, Vector3.scale(up, lift)), size)
  }

  private getNativeAnchor(address: string): NonNullable<ChaseCrown['nativeAnchor']> {
    if (this.nativeAnchor?.address === address) return this.nativeAnchor
    this.releaseNativeAnchor()
    const root = engine.addEntity()
    Transform.create(root, { position: Vector3.create(0, UNRESOLVED_AVATAR_ANCHOR_Y, 0) })
    AvatarAttach.create(root, { avatarId: address, anchorPointId: getPlatform() === 'desktop'
      ? AvatarAnchorPointType.AAPT_HEAD : AvatarAnchorPointType.AAPT_NAME_TAG })
    const facing = engine.addEntity()
    Transform.create(facing, { parent: root })
    Billboard.create(facing, { billboardMode: BillboardMode.BM_ALL })
    return this.nativeAnchor = { address, root, facing }
  }

  private releaseNativeAnchor(): void {
    if (!this.nativeAnchor) return
    engine.removeEntity(this.nativeAnchor.facing)
    engine.removeEntity(this.nativeAnchor.root)
    this.nativeAnchor = undefined
  }

  private place(parent: Entity, position: Vector3, size: number): void {
    if (this.entity === undefined) {
      this.entity = engine.addEntity()
      Transform.create(this.entity)
      MeshRenderer.setPlane(this.entity)
      // Cut out the silhouette so the crown writes depth before the transparent ocean layers.
      // Emission keeps the crown readable at night without lighting up the plane.
      const texture = Material.Texture.Common({ src: CROWN, wrapMode: TextureWrapMode.TWM_CLAMP,
        filterMode: TextureFilterMode.TFM_TRILINEAR })
      Material.setPbrMaterial(this.entity, {
        texture, albedoColor: Color4.create(0, 0, 0, 1),
        transparencyMode: MaterialTransparencyMode.MTM_ALPHA_TEST, alphaTest: 0.5,
        emissiveTexture: texture, emissiveColor: Color3.White(), emissiveIntensity: 1,
        metallic: 0, roughness: 1, directIntensity: 0, specularIntensity: 0, castShadows: false
      })
    }
    const billboard = Billboard.has(this.entity)
    if (parent === engine.RootEntity && !billboard) Billboard.create(this.entity, { billboardMode: BillboardMode.BM_ALL })
    if (parent !== engine.RootEntity && billboard) Billboard.deleteFrom(this.entity)
    const current = Transform.get(this.entity)
    if (current.parent === parent && current.scale.x === size && Vector3.equals(current.position, position)) return
    const pose = Transform.getMutable(this.entity)
    pose.parent = parent
    pose.position = position
    pose.scale = Vector3.create(size, size, 1)
  }
}
