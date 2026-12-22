import { Billboard, BillboardMode, engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { fishGrowthMultiplier, SEA_Y } from '../shared/config'
import { BOOST_SPLASH_TEXTURE } from './startupTextures'

// Roblox small-grow-fade sprites: narrow at the body, wider at the boost wake end.
// Swimming, takeoff and landing reuse one small quad pool.
const MAX_PARTICLES = 24 // Shared by both modes; no per-frame entity churn.
export type WaterTrailMode = 'normal' | 'boost'
const DRAG = 5 * Math.LN2
const ROBLOX_BODY_HEIGHT = 1.85
const FOAM_SURFACE_Y = SEA_Y + .06
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const FOAM_COLOR = { r: 2.2, g: 2.2, b: 2.2 }
function foamSize(t: number, boosted: boolean): number {
  // Keep the small -> grow motion; retain larger foam toward the far end
  // and use opacity to fade it rather than shrinking it into tiny crumbs.
  const multiplier = boosted ? 1.6 : .9
  return (t < .45 ? lerp(.28, .85, t / .45) : lerp(.85, .50, (t - .45) / .55)) * multiplier
}

function foamAlpha(t: number): number {
  return 1 - (t < .65 ? lerp(.08, .35, t / .65) : lerp(.35, 1, (t - .65) / .35))
}

export function foamAppearance(t: number, boosted = true) {
  t = Math.max(0, Math.min(1, t))
  return { size: foamSize(t, boosted), alpha: foamAlpha(t), color: FOAM_COLOR }
}

interface Foam {
  entity: Entity; textureSrc: string; age: number; lifetime: number; origin: Vector3; velocity: Vector3
  unit: number; foamScale: number; alpha: number; shown: boolean; boosted: boolean; lateral: Vector3; splash: boolean
}

export class RobloxBoostTrail {
  private readonly particles: Foam[] = []
  private textureSrc: string = BOOST_SPLASH_TEXTURE
  private debt = 0
  private last?: Vector3
  private renderTime = 0
  private nextSide = 1
  private mode: WaterTrailMode = 'boost'

  update(dt: number, emitting: boolean, position: Vector3, forward: Vector3, bodyHeight: number, mass: number, mode: WaterTrailMode = 'boost'): void {
    if (mode !== this.mode) { this.clear(); this.mode = mode }
    const boosted = mode === 'boost'
    // Roblox grows the emitter with sqrt(logarithmic fish scale). Convert studs
    // relative to the current fish body so different game model dimensions agree.
    const bodyGrowth = fishGrowthMultiplier(mass)
    const sourceScale = Math.min(18, bodyGrowth)
    const foamScale = Math.sqrt(sourceScale)
    const unit = Math.max(.01, bodyHeight) / (ROBLOX_BODY_HEIGHT * bodyGrowth)
    const headDiameter = foamSize(0, boosted) * foamScale * unit
    // Start under the rear of the body at the water surface.
    // Each sprite then rises with its original upward foam motion.
    const bodyBack = bodyHeight * .10
    const horizontal = Vector3.normalize(Vector3.create(forward.x, 0, forward.z))
    const origin = Vector3.create(position.x - forward.x * bodyBack - horizontal.x * headDiameter * .10,
      FOAM_SURFACE_Y,
      position.z - forward.z * bodyBack - horizontal.z * headDiameter * .10)
    this.advance(dt)
    if (emitting && dt > 0 && dt <= .25) {
      const rate = boosted ? Math.min(18, Math.max(12, Math.floor(12 * foamScale)))
        : Math.min(10, Math.max(8, Math.floor(8 * foamScale)))
      this.debt += rate * dt
      const count = Math.floor(this.debt)
      this.debt -= count
      for (let i = 0; i < count; i++) {
        const age = (this.debt + count - i - 1) / rate
        const t = 1 - age / dt
        const at = this.last ? Vector3.lerp(this.last, origin, t) : origin
        this.spawn(at, horizontal, unit, foamScale, age, boosted)
      }
    } else this.debt = 0
    this.last = origin
  }

  // Advance an existing burst without emitting a moving wake while airborne.
  advance(dt: number): void {
    this.renderTime += dt
    const render = this.renderTime >= 1 / 30
    if (render) this.renderTime = 0
    for (const particle of this.particles) if (particle.shown) {
      particle.age += dt
      if (particle.age >= particle.lifetime) this.hide(particle)
      else if (render) this.render(particle)
    }
  }

  splash(position: Vector3, bodyHeight: number, mass: number, landing: boolean): void {
    this.clear()
    const growth = fishGrowthMultiplier(mass)
    const foamScale = Math.sqrt(Math.min(18, growth))
    const unit = Math.max(.01, bodyHeight) / (ROBLOX_BODY_HEIGHT * growth)
    const count = landing ? 10 : 6
    const width = 1.6 // Wider footprint; retain the earlier droplet size, lift and duration.
    const phase = Math.random() * Math.PI * 2
    for (let i = 0; i < count; i++) {
      const angle = phase + (i + (Math.random() - .5) * .3) * Math.PI * 2 / count
      const radial = (landing ? lerp(1.8, 3, Math.random()) : lerp(1.1, 2, Math.random())) * foamScale * unit * width
      const radius = (landing ? .20 : .12) * foamScale * unit * width
      const origin = Vector3.create(position.x + Math.cos(angle) * radius, SEA_Y + .07,
        position.z + Math.sin(angle) * radius)
      const particle = this.spawn(origin, Vector3.Forward(), unit, foamScale, 0, landing)
      if (!particle) break
      particle.splash = true
      particle.velocity = Vector3.create(Math.cos(angle) * radial,
        (landing ? lerp(1.6, 2.8, Math.random()) : lerp(1.2, 2.1, Math.random())) * foamScale * unit,
        Math.sin(angle) * radial)
      particle.lifetime = landing ? lerp(.55, .8, Math.random()) : lerp(.4, .6, Math.random())
      this.render(particle)
    }
  }

  clear(): void {
    for (const particle of this.particles) if (particle.shown) this.hide(particle)
    this.debt = 0; this.last = undefined; this.nextSide = 1
  }

  dispose(): void {
    for (const particle of this.particles) engine.removeEntity(particle.entity)
    this.particles.length = 0
  }

  // Spread initial mesh and material binding over several frames. Only the
  // first binding starts warmup. An early landing can still grow the pool on demand.
  prepare(textureSrc: string): boolean {
    this.textureSrc = textureSrc
    if (this.particles.length >= MAX_PARTICLES) return false
    const first = this.particles.length === 0
    this.createParticle(1, 1, false)
    return first
  }

  private createParticle(unit: number, foamScale: number, boosted: boolean): Foam {
    const entity = engine.addEntity()
    Transform.create(entity)
    MeshRenderer.setPlane(entity)
    Billboard.create(entity, { billboardMode: BillboardMode.BM_ALL })
    const texture = Material.Texture.Common({ src: this.textureSrc })
    Material.setPbrMaterial(entity, {
      texture, emissiveTexture: texture, albedoColor: { r: 0, g: 0, b: 0, a: foamAlpha(0) },
      emissiveColor: FOAM_COLOR, emissiveIntensity: .9,
      metallic: 0, roughness: 1, specularIntensity: 0, directIntensity: 0,
      castShadows: false, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND
    })
    VisibilityComponent.create(entity, { visible: false })
    const particle: Foam = { entity, textureSrc: this.textureSrc, age: 0, lifetime: 1, origin: Vector3.Zero(), velocity: Vector3.Zero(),
      unit, foamScale, alpha: foamAlpha(0), shown: false, boosted, lateral: Vector3.Zero(), splash: false }
    this.particles.push(particle)
    return particle
  }

  private spawn(origin: Vector3, forward: Vector3, unit: number, foamScale: number, age: number, boosted: boolean): Foam | undefined {
    let particle = this.particles.find(p => !p.shown)
    if (!particle) {
      if (this.particles.length >= MAX_PARTICLES) return
      particle = this.createParticle(unit, foamScale, boosted)
    }
    // Boost foam fans out later in life; normal foam stays on its birth line.
    const spread = boosted ? 35 : 0
    const ax = (Math.random() - .5) * spread * Math.PI / 180
    const az = (Math.random() - .5) * spread * Math.PI / 180
    const speed = (boosted ? lerp(1.5, 5, Math.random()) : lerp(.1, .35, Math.random())) * foamScale * unit
    const direction = Vector3.normalize(Vector3.create(Math.tan(ax), 1, Math.tan(az)))
    particle.velocity = Vector3.create((direction.x * forward.z + direction.z * forward.x) * speed,
      direction.y * speed, (-direction.x * forward.x + direction.z * forward.z) * speed)
    const width = (boosted ? 1.3 : 0) * foamScale * unit * lerp(.55, 1, Math.random())
    particle.lateral = Vector3.create(forward.z * this.nextSide * width, 0, -forward.x * this.nextSide * width)
    this.nextSide *= -1
    particle.origin = Vector3.clone(origin); particle.unit = unit; particle.foamScale = foamScale
    particle.age = age; particle.boosted = boosted; particle.splash = false
    particle.lifetime = boosted ? lerp(.6, 1.2, Math.random()) : lerp(.24, .38, Math.random())
    particle.shown = true
    VisibilityComponent.createOrReplace(particle.entity, { visible: true })
    this.render(particle)
    return particle
  }

  private render(particle: Foam): void {
    const age = particle.age
    const travel = (1 - Math.exp(-DRAG * age)) / DRAG
    const progress = Math.min(1, age / particle.lifetime)
    // A small hint of spread at the marked section, building to the same
    // established far-end width. Both ramps ease in and out without a jump.
    const beginning = Math.max(0, Math.min(1, (progress - .10) / .35))
    const ending = Math.max(0, Math.min(1, (progress - .45) / .45))
    const fan = particle.boosted ? .15 * beginning * beginning * (3 - 2 * beginning)
      + .85 * ending * ending * (3 - 2 * ending) : 0
    const diameter = foamSize(progress, particle.boosted) * particle.foamScale * particle.unit
    const transform = Transform.getMutable(particle.entity)
    if (particle.splash) {
      // Earlier light splash arc, with a wider horizontal footprint.
      transform.position = Vector3.create(particle.origin.x + particle.velocity.x * age,
        Math.max(SEA_Y + .025, particle.origin.y + particle.velocity.y * age - 4 * particle.unit * age * age),
        particle.origin.z + particle.velocity.z * age)
    } else {
      transform.position = Vector3.create(particle.origin.x + (particle.velocity.x * travel + particle.lateral.x) * fan,
        particle.origin.y + particle.velocity.y * travel + .5 * (particle.boosted ? 1.5 : .1) * particle.unit * age * age,
        particle.origin.z + (particle.velocity.z * travel + particle.lateral.z) * fan)
    }
    transform.scale = Vector3.create(diameter, diameter, diameter)
    // A mutable material resends the entire PBR component. Keep motion smooth,
    // coalesce small opacity changes and always reset opacity when reusing a sprite.
    const alpha = foamAlpha(progress)
    // Slots can change owners or skins. Rebind only the sprites in use, even if opacity is unchanged.
    const retexture = particle.textureSrc !== this.textureSrc
    if (!retexture && alpha <= particle.alpha && particle.alpha - alpha < .065) return
    const material = Material.getMutable(particle.entity).material
    if (material?.$case === 'pbr' && material.pbr.albedoColor) {
      if (retexture) {
        const texture = Material.Texture.Common({ src: this.textureSrc })
        material.pbr.texture = texture
        material.pbr.emissiveTexture = texture
        particle.textureSrc = this.textureSrc
      }
      material.pbr.albedoColor.a = alpha
      particle.alpha = alpha
    }
  }

  private hide(particle: Foam): void {
    particle.shown = false
    VisibilityComponent.createOrReplace(particle.entity, { visible: false })
  }
}
