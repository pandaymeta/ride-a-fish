import { engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, TextureWrapMode, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { SEA_Y } from '../shared/config'
import type { TutorialPoint } from '../shared/tutorialTargets'

const TILE = 'assets/Images/ui/rean/tutorial-arrow-rounded-proportional.png'
const MAX_SEGMENTS = 8
const WIDTH = 0.85
// Square UV tiles cover equal world distances, keeping arrow proportions intact.
const SPACING = WIDTH
const FLOW_SPEED = 1
const MOBILE_SPACING = 1.15
const MOBILE_ARROW_COUNT = 14
const MOBILE_ARROW_UVS = [0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0]
const WATER_ARROW_Y = SEA_Y + .22
// A bounded pool of camera-facing ribbons: no particles, physics, or network replication.
// The white repeating arrows scroll toward the goal like the Roblox tutorial Beam.
export class TutorialTrail {
  private readonly ribbons: Entity[] = []
  private readonly endpoints: { x: number; y: number; z: number }[] = []
  private phase = 0
  private visible = 0
  private readonly mobileArrows: Entity[] = []
  private mobileVisible = 0
  private mobileDistance = 0
  private mobileSource?: { x: number; z: number }
  private mobileTarget?: { x: number; z: number }
  private mobileRoutePause = 0

  update(dt: number, source: Vector3 | undefined, points: readonly TutorialPoint[],
    surfaceHeight?: (point: TutorialPoint) => number): void {
    this.hideMobile()
    if (!source || !points.length) { this.hide(); return }
    this.phase = (this.phase + dt * FLOW_SPEED / SPACING) % 1
    const camera = Transform.getOrNull(engine.CameraEntity)?.position
    if (!camera) { this.hide(); return }
    // Move with the rendered fish and camera every frame, independently of the slow target search.
    const smoothing = 1 - Math.exp(-18 * Math.min(dt, .1))
    let start = Vector3.create(source.x, surfaceHeight ? surfaceHeight(source) : SEA_Y + 0.22, source.z), remaining = 0, count = 0
    const segments = Math.min(points.length, MAX_SEGMENTS)
    for (let i = 0; i < segments; i++) {
      const point = points[i]
      const targetY = surfaceHeight ? surfaceHeight(point) : SEA_Y + 0.22
      const end = this.endpoints[i] ?? (this.endpoints[i] = Vector3.create(point.x, targetY, point.z))
      end.x += (point.x - end.x) * smoothing; end.z += (point.z - end.z) * smoothing
      end.y += (targetY - end.y) * smoothing
      remaining += Vector3.distance(i === 0 ? start : this.endpoints[i - 1], end)
    }
    for (let i = 0; i < segments; i++) {
      const end = this.endpoints[i]
      const delta = Vector3.subtract(end, start), length = Vector3.length(delta)
      if (length > 0.2) {
        const entity = this.ribbon(count++)
        const direction = Vector3.scale(delta, 1 / length), center = Vector3.scale(Vector3.add(start, end), .5)
        const toCamera = Vector3.subtract(camera, center)
        let side = Vector3.cross(direction, toCamera)
        if (Vector3.lengthSquared(side) < .001) side = Vector3.create(1, 0, 0)
        side = Vector3.normalize(side)
        const normal = Vector3.normalize(Vector3.cross(side, direction))
        const t = Transform.getMutable(entity)
        t.position = center; t.rotation = Quaternion.lookRotation(Vector3.scale(normal, -1), direction)
        t.scale = Vector3.create(WIDTH, length, 1)
        // Anchor UVs at the goal so movement and route corners cannot restart the arrow pattern.
        const a = -this.phase - remaining / SPACING, b = a + length / SPACING
        // Reuse the plane's UV storage instead of allocating meshes or materials per frame.
        const uvs = MeshRenderer.getMutable(entity).mesh
        if (uvs?.$case === 'plane') {
          const v = uvs.plane.uvs
          v[0] = 0; v[1] = a; v[2] = 0; v[3] = b; v[4] = 1; v[5] = b; v[6] = 1; v[7] = a
          v[8] = 0; v[9] = a; v[10] = 0; v[11] = b; v[12] = 1; v[13] = b; v[14] = 1; v[15] = a
        }
        VisibilityComponent.getMutable(entity).visible = true
      }
      remaining -= length
      start = end
    }
    for (let n = count; n < this.visible; n++) VisibilityComponent.getMutable(this.ribbons[n]).visible = false
    this.visible = count
  }

  updateMobileRide(dt: number, source: Vector3 | undefined, points: readonly TutorialPoint[]): void {
    this.hideRibbons()
    if (!source || !points.length) { this.hideMobile(); return }
    const elapsed = Math.min(dt, .1)
    this.mobileDistance = (this.mobileDistance + elapsed * FLOW_SPEED) % MOBILE_SPACING
    if (this.mobileRoutePause > 0) {
      this.mobileRoutePause -= elapsed
      return
    }

    // Use the native rider's rendered position, with a short filter for delayed samples.
    const from = this.mobileSource ??= Vector3.create(source.x, WATER_ARROW_Y, source.z)
    const smoothing = 1 - Math.exp(-22 * elapsed)
    from.x += (source.x - from.x) * smoothing
    from.z += (source.z - from.z) * smoothing
    const goal = points[points.length - 1]
    const to = this.mobileTarget ??= Vector3.create(goal.x, WATER_ARROW_Y, goal.z)
    to.x += (goal.x - to.x) * smoothing
    to.z += (goal.z - to.z) * smoothing

    let routeLength = 0
    let start: TutorialPoint = from
    for (let i = 0; i < points.length; i++) {
      const end = i === points.length - 1 ? to : points[i]
      routeLength += Math.hypot(end.x - start.x, end.z - start.z)
      start = end
    }
    // Anchor spacing to the goal and scroll it forward. Movement and waypoint
    // consumption never reset the phase or re-upload the arrow mesh.
    const lead = 1.15
    let distance = lead + ((this.mobileDistance + routeLength - lead) % MOBILE_SPACING + MOBILE_SPACING) % MOBILE_SPACING
    let count = 0
    start = from
    for (let i = 0; i < points.length && count < MOBILE_ARROW_COUNT; i++) {
      const end = i === points.length - 1 ? to : points[i]
      const dx = end.x - start.x, dz = end.z - start.z, length = Math.hypot(dx, dz)
      if (length > .01 && distance < length) {
        const direction = Vector3.create(dx / length, 0, dz / length)
        const rotation = Quaternion.lookRotation(Vector3.Down(), direction)
        while (distance < length && count < MOBILE_ARROW_COUNT) {
          if (distance >= .4 && distance <= length - .4) {
            const arrow = this.mobileArrow(count)
            const transform = Transform.getMutable(arrow)
            transform.position = Vector3.create(start.x + direction.x * distance, WATER_ARROW_Y, start.z + direction.z * distance)
            transform.rotation = rotation
            if (count >= this.mobileVisible) VisibilityComponent.getMutable(arrow).visible = true
            count++
          }
          distance += MOBILE_SPACING
        }
      }
      distance -= length
      start = end
    }
    for (let n = count; n < this.mobileVisible; n++) VisibilityComponent.getMutable(this.mobileArrows[n]).visible = false
    this.mobileVisible = count
  }

  resetMobileRoute(): void {
    const hadVisibleRoute = this.mobileVisible > 0
    this.hideMobile()
    // Let a consumed objective clear before displaying a different bearing.
    if (hadVisibleRoute) this.mobileRoutePause = .09
  }

  resetPath(): void { this.endpoints.length = 0 }

  hide(): void {
    this.hideRibbons()
    this.hideMobile()
  }

  private hideRibbons(): void {
    for (let n = 0; n < this.visible; n++) VisibilityComponent.getMutable(this.ribbons[n]).visible = false
    this.visible = 0
    this.resetPath()
  }

  private hideMobile(): void {
    for (let n = 0; n < this.mobileVisible; n++) VisibilityComponent.getMutable(this.mobileArrows[n]).visible = false
    this.mobileVisible = 0
    this.mobileSource = undefined
    this.mobileTarget = undefined
    this.mobileRoutePause = 0
  }

  private mobileArrow(index: number): Entity {
    const existing = this.mobileArrows[index]
    if (existing !== undefined) return existing
    const arrow = engine.addEntity()
    Transform.create(arrow, { scale: Vector3.create(WIDTH, WIDTH, 1) })
    MeshRenderer.setPlane(arrow, MOBILE_ARROW_UVS.slice())
    this.applyArrowMaterial(arrow, TextureWrapMode.TWM_CLAMP)
    VisibilityComponent.create(arrow, { visible: false })
    this.mobileArrows.push(arrow)
    return arrow
  }

  private ribbon(index: number): Entity {
    if (this.ribbons[index] !== undefined) return this.ribbons[index]
    const e = engine.addEntity()
    Transform.create(e)
    MeshRenderer.setPlane(e, new Array(16).fill(0))
    this.applyArrowMaterial(e, TextureWrapMode.TWM_REPEAT)
    VisibilityComponent.create(e, { visible: false })
    this.ribbons.push(e)
    return e
  }

  private applyArrowMaterial(entity: Entity, wrapMode: TextureWrapMode): void {
    const texture = Material.Texture.Common({ src: TILE, wrapMode })
    Material.setPbrMaterial(entity, { texture,
      albedoColor: { r: 1, g: 1, b: 1, a: 1 }, alphaTest: .5,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_TEST, castShadows: false,
      emissiveTexture: texture,
      emissiveColor: { r: 1, g: 1, b: 1 }, emissiveIntensity: 1,
      metallic: 0, roughness: 1, specularIntensity: 0 })
  }
}
