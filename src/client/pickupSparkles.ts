import {
  Billboard, BillboardMode, engine, Entity,
  Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { SEA_Y } from '../shared/config'
import { PowerupState, SHIELD_POWERUP } from '../shared/powerups'

import { PICKUP_SPARKLE_TEXTURE, textureReady } from './startupTextures'
const STARS_PER_PICKUP = 3
const CHECK_INTERVAL = 0.2
const ANIMATION_INTERVAL = 1 / 20
const NEAR_DISTANCE = 28
const RETAIN_DISTANCE = 32

interface PickupView { entity: Entity; state: PowerupState }
interface Slot {
  id?: number; target?: PowerupState; kind: number; visible: boolean; stars: Entity[]
}

// Billboard stars leave the eight desktop water emitters available.
// Fixed pool: at most 12 quads on desktop / 6 on mobile; no particle systems or lights.
export class PickupSparkles {
  private readonly slots: Slot[]
  private clock = 0
  private checkClock = 0
  private animationClock = 0

  constructor(full: boolean) {
    this.slots = Array.from({ length: full ? 4 : 2 },
      () => ({ kind: -1, visible: false, stars: [] }))
  }

  useFullBudget(): void {
    while (this.slots.length < 4) this.slots.push({ kind: -1, visible: false, stars: [] })
    this.checkClock = 0
  }

  update(dt: number, views: ReadonlyMap<number, PickupView>, position?: Vector3): void {
    this.clock += dt
    if (!textureReady(PICKUP_SPARKLE_TEXTURE) || !position) { this.clear(); return }
    this.checkClock -= dt
    let changed = false
    if (this.checkClock <= 0) {
      this.checkClock = CHECK_INTERVAL
      changed = this.select(views, position)
    }
    this.animationClock += dt
    if (!changed && this.animationClock < ANIMATION_INTERVAL) return
    this.animationClock %= ANIMATION_INTERVAL
    for (const slot of this.slots) this.animate(slot)
  }

  release(id: number): void {
    const slot = this.slots.find(slot => slot.id === id)
    if (slot) this.hide(slot)
    this.checkClock = 0
  }

  clear(): void {
    for (const slot of this.slots) if (slot.id !== undefined) this.hide(slot)
    this.checkClock = 0
  }

  private select(views: ReadonlyMap<number, PickupView>, position: Vector3): boolean {
    const candidates: { target: PowerupState; distance: number }[] = []
    for (const view of views.values()) {
      if (VisibilityComponent.getOrNull(view.entity)?.visible === false) continue
      const target = view.state
      const retained = this.slots.some(slot => slot.id === target.id)
      const dx = position.x - target.x, dz = position.z - target.z
      const distance = dx * dx + dz * dz
      const range = retained ? RETAIN_DISTANCE : NEAR_DISTANCE
      if (distance < range * range) candidates.push({ target, distance: distance * (retained ? 0.85 : 1) })
    }
    candidates.sort((a, b) => a.distance - b.distance)
    const selected: PowerupState[] = []
    // Keep the nearest of each kind represented when both are in range.
    for (const kind of [0, 1]) {
      const candidate = candidates.find(candidate => candidate.target.kind === kind)
      if (candidate) selected.push(candidate.target)
    }
    for (const candidate of candidates) {
      if (selected.length >= this.slots.length) break
      if (!selected.includes(candidate.target)) selected.push(candidate.target)
    }
    let changed = false
    for (const slot of this.slots) if (slot.id !== undefined && !selected.some(target => target.id === slot.id)) {
      this.hide(slot); changed = true
    }
    for (const target of selected) {
      const retained = this.slots.find(slot => slot.id === target.id)
      if (retained) { retained.target = target; continue }
      const slot = this.slots.find(slot => slot.id === undefined)!
      this.bind(slot, target)
      changed = true
    }
    return changed
  }

  private bind(slot: Slot, target: PowerupState): void {
    if (!slot.stars.length) for (let i = 0; i < STARS_PER_PICKUP; i++) {
      const star = engine.addEntity()
      Transform.create(star, { scale: Vector3.create(0, 0, 0) })
      MeshRenderer.setPlane(star)
      Billboard.create(star, { billboardMode: BillboardMode.BM_ALL })
      VisibilityComponent.create(star, { visible: false })
      slot.stars.push(star)
    }
    if (slot.kind !== target.kind) {
      const shield = target.kind === SHIELD_POWERUP
      const color = shield ? { r: 0.6, g: 0.92, b: 1, a: 1 } : { r: 1, g: 0.82, b: 0.62, a: 1 }
      for (const star of slot.stars) Material.setPbrMaterial(star, {
        texture: Material.Texture.Common({ src: PICKUP_SPARKLE_TEXTURE }),
        albedoColor: color, emissiveColor: { r: color.r, g: color.g, b: color.b },
        emissiveIntensity: 2, metallic: 0, roughness: 1, castShadows: false,
        transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND
      })
      slot.kind = target.kind
    }
    slot.id = target.id
    slot.target = target
    slot.visible = false
  }

  private hide(slot: Slot): void {
    if (slot.visible) for (const star of slot.stars) VisibilityComponent.getMutable(star).visible = false
    slot.id = undefined; slot.target = undefined; slot.visible = false
  }

  private animate(slot: Slot): void {
    const target = slot.target
    if (!target) return
    for (let i = 0; i < slot.stars.length; i++) {
      const phase = (this.clock / 1.8 + i / STARS_PER_PICKUP + target.id * 0.137) % 1
      const angle = i * Math.PI * 2 / STARS_PER_PICKUP + target.id * 2.4 + phase * 0.7
      const radius = 0.47 + i * 0.11
      const size = (0.30 + i * 0.05) * Math.sin(Math.PI * phase)
      const transform = Transform.getMutable(slot.stars[i])
      transform.position.x = target.x + Math.cos(angle) * radius
      transform.position.y = SEA_Y + 0.24 + phase * 0.85
      transform.position.z = target.z + Math.sin(angle) * radius
      transform.scale.x = size; transform.scale.y = size; transform.scale.z = size
    }
    if (!slot.visible) {
      for (const star of slot.stars) VisibilityComponent.getMutable(star).visible = true
      slot.visible = true
    }
  }
}
