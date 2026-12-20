import { AssetLoad, engine, Entity, GltfNodeModifiers, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { getPlatform } from '@dcl/sdk/platform'
import { insideSandCollision } from '../shared/sandCollision'

const FRAMES_PER_SHEET = 32
const SHEETS = Array.from({ length: 4 }, (_, i) => `assets/Images/tai-shore-foam-frames-${i}.png`)
const FRAME_COUNT = FRAMES_PER_SHEET * SHEETS.length
const SCROLL_SPEED = 0.0175 // Unity's TAI_Water_01A noise repeats per second.
const STEP = 1 / 24
const SHORE_CHECK = 0.25
const RESUME_DISTANCE = 75
const HIDE_DISTANCE = 92
const FADE_SECONDS = 0.6

export function startOceanFoam(): void {
  const bands = [
    { name: 'Island Shore Foam A', entity: null as Entity | null, culled: false },
    { name: 'Island Shore Foam B', entity: null as Entity | null, culled: false }
  ]
  AssetLoad.create(engine.addEntity(), { assets: SHEETS })
  let clock = 0
  let phase = 0
  let platform = getPlatform()
  let checkIn = 0
  let near = true
  let opacity = 1

  engine.addSystem(dt => {
    clock += dt
    checkIn -= dt
    if (platform !== 'desktop' && platform !== 'web' && checkIn <= 0) {
      checkIn = SHORE_CHECK
      platform ??= getPlatform()
      if (platform === 'mobile') {
        // Use the actual coastline polygon and the viewing camera, including dock close-ups.
        const eye = Transform.getOrNull(engine.CameraEntity)?.position
        if (eye) near = insideSandCollision(eye.x, eye.z, near ? HIDE_DISTANCE : RESUME_DISTANCE)
      }
    }
    // Keep elapsed time while hidden so the atlas resumes at the current wave phase.
    if (!near && opacity === 0) return
    if (clock < STEP) return
    phase = (phase + clock * SCROLL_SPEED * FRAME_COUNT) % FRAME_COUNT
    // Limit the first fade step after a long absence so returning never flashes on.
    if (!near || opacity < 1) {
      const step = Math.min(clock, 0.1) / FADE_SECONDS
      opacity = near ? Math.min(1, opacity + step) : Math.max(0, opacity - step)
    }
    clock = 0
    const frame = Math.floor(phase)
    const mix = phase - frame

    // Alternate which mesh advances so a frame changes while that mesh is transparent.
    for (let slot = 0; slot < bands.length; slot++) {
      const band = bands[slot]
      band.entity ??= engine.getEntityOrNullByName(band.name)
      if (band.entity === null) continue
      if (opacity === 0) {
        if (VisibilityComponent.getOrNull(band.entity)?.visible !== false) {
          VisibilityComponent.createOrReplace(band.entity, { visible: false })
          band.culled = true
        }
        continue
      }
      const override = GltfNodeModifiers.getMutableOrNull(band.entity)?.modifiers[0]?.material?.material
      if (override?.$case !== 'pbr') continue
      const pbr = override.pbr
      const texture = pbr.texture?.tex
      if (texture?.$case !== 'texture' || !pbr.albedoColor || !SHEETS.includes(texture.texture.src)) continue
      const incoming = slot !== frame % 2
      const index = (frame + Number(incoming)) % FRAME_COUNT
      texture.texture.src = SHEETS[Math.floor(index / FRAMES_PER_SHEET)]
      texture.texture.offset = { x: 0, y: -(index % FRAMES_PER_SHEET) / FRAMES_PER_SHEET }
      pbr.albedoColor.a = (incoming ? mix : 1 - mix) * opacity
      if (band.culled) {
        VisibilityComponent.getMutable(band.entity).visible = true
        band.culled = false
      }
    }
  }, undefined, 'unity-shore-foam')
}
