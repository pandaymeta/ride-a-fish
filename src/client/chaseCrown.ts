import { Billboard, BillboardMode, engine, Entity, InputAction, inputSystem, Material, MaterialTransparencyMode,
  MeshRenderer, PointerEventType, TextureFilterMode, TextureWrapMode, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { getPlatform } from '@dcl/sdk/platform'
import { CHASE_TARGET_ADDRESS } from '../shared/config'
import { ChaseTarget, room } from '../shared/messages'

const CHASE_RANGE = 200
const SNAP_DISTANCE_SQUARED = 8 ** 2
const CROWN = 'assets/Images/ui/chase-crown.png'

// A separate marker avoids the native nametag's distance fade.
export class ChaseCrown {
  private entity?: Entity
  private owner?: string
  private position?: Vector3

  pollToggle(address: string, runId: string, fishId: number, session: string): void {
    if (!address || address !== CHASE_TARGET_ADDRESS || getPlatform() !== 'desktop') return
    // Desktop 4. Mobile uses this action to orbit the camera.
    const press = inputSystem.getInputCommand(InputAction.IA_ACTION_6, PointerEventType.PET_DOWN)
    if (press) void room.send('toggleChaseCrown', { runId, fishId, requestId: session + '-' + press.timestamp })
  }

  hide(): void {
    if (this.entity === undefined) return
    engine.removeEntity(this.entity)
    this.entity = undefined
    this.owner = undefined
    this.position = undefined
  }

  update(dt: number, local: Vector3 | undefined, target: ChaseTarget | undefined, avatar?: Vector3): void {
    if (!target || !local) return this.hide()
    const camera = Transform.getOrNull(engine.CameraEntity)
    // An avatar can stop receiving updates at a distance. A stale pose must
    // not keep the crown at the last place the observer saw the rider.
    const live = avatar && (avatar === local || Vector3.distanceSquared(avatar, target) < SNAP_DISTANCE_SQUARED)
    const point = live ? avatar : target
    // Measure across the water so jumping or zooming never changes the cutoff.
    if (!camera || (point.x - local.x) ** 2 + (point.z - local.z) ** 2 > CHASE_RANGE ** 2) return this.hide()

    // Follow the actual avatar when rendered. Smooth only the distant server samples.
    this.position = !live && this.owner === target.address && this.position
      && Vector3.distanceSquared(this.position, point) < SNAP_DISTANCE_SQUARED
      ? Vector3.lerp(this.position, point, 1 - Math.exp(-dt * 14))
      : Vector3.clone(point)
    this.owner = target.address
    const ray = Vector3.subtract(this.position, camera.position)
    ray.y += 2.1
    const distance = Vector3.length(ray)
    if (distance < .1) return this.hide()

    // Keep the same viewing angle while bringing distant crowns inside the
    // near scene, clear of ocean fog. Screen-up also works in top-down views.
    const depth = Math.min(distance, 32)
    const size = depth * .065
    const lift = depth * (.038 + Math.min(.04, 3 / distance))
    const up = Vector3.rotate(Vector3.Up(), camera.rotation)
    const center = Vector3.add(camera.position, Vector3.scale(ray, depth / distance))
    const position = Vector3.add(center, Vector3.scale(up, lift))
    if (this.entity === undefined) {
      this.entity = engine.addEntity()
      Transform.create(this.entity)
      Billboard.create(this.entity, { billboardMode: BillboardMode.BM_ALL })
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
    const pose = Transform.getMutable(this.entity)
    pose.position = position
    pose.scale = Vector3.create(size, size, 1)
  }
}
