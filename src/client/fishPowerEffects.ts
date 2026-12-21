import { AssetLoad, engine, Entity, getWorldRotation, GltfContainer, GltfNodeModifiers, Material, MaterialTransparencyMode,
  type PBMaterial_PbrMaterial, TextureWrapMode, Transform, Tween, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color3, Vector2, Vector3 } from '@dcl/sdk/math'
import { FISH_MODELS } from '../shared/fishAssets'
import { RIDER_SITTING_ANIMATION } from './riderPose'
import { BOOST_TEXTURES, SHIELD_CELL_TEXTURE, textureReady } from './startupTextures'

const BUBBLE_DIAMETER = 1.14
const SHIELD_BUBBLE_MODEL = 'assets/Models/shield-geodesic-blue-v1.glb'
const SHIELD_GRADIENT_SPEED = 0.5 / 12 // Two rainbows per texture width, one color cycle every 12 seconds.
const SEAM_SHELL_SCALE = 1.002

type ShieldBubble = { panels: Entity; seams: Entity }

export class FishPowerEffects {
  private shielded = false
  private boostTexture?: string
  private bubble?: ShieldBubble
  private originalModifiers: Parameters<typeof GltfNodeModifiers.createOrReplace>[1] | null = null

  constructor(private body: Entity) {}

  static preload(): void {
    const owner = engine.addEntity()
    Transform.create(owner)
    AssetLoad.create(owner, { assets: [FISH_MODELS.clownfish.model, RIDER_SITTING_ANIMATION, SHIELD_BUBBLE_MODEL] })
  }

  update(shield: boolean, boostedSkin?: string): void {
    shield = shield && textureReady(SHIELD_CELL_TEXTURE)
    if (shield !== this.shielded) {
      this.shielded = shield
      if (shield && this.bubble === undefined) this.bubble = this.createBubble()
      if (this.bubble !== undefined) {
        const { panels, seams } = this.bubble
        VisibilityComponent.createOrReplace(panels, { visible: shield, propagateToChildren: true })
        Tween.getMutable(panels).playing = shield
        Tween.getMutable(seams).playing = shield
      }
    }

    if (shield && this.bubble !== undefined) this.syncBubble(this.bubble.panels)

    const texture = boostedSkin ? BOOST_TEXTURES[boostedSkin] : undefined
    const readyTexture = texture && textureReady(texture) ? texture : undefined
    if (readyTexture === this.boostTexture) return
    if (!readyTexture) {
      this.restoreMaterial()
      return
    }
    if (!this.boostTexture) {
      const original = GltfNodeModifiers.getOrNull(this.body)
      this.originalModifiers = original ? JSON.parse(JSON.stringify(original)) : null
    }
    this.boostTexture = readyTexture
    const starter = boostedSkin === 'clownfish'
    GltfNodeModifiers.createOrReplace(this.body, { modifiers: [{ path: '',
      material: { material: { $case: 'pbr', pbr: {
        texture: Material.Texture.Common({ src: readyTexture }),
        albedoColor: starter ? { r: 1, g: 0.28, b: 0.25, a: 1 } : { r: 1, g: 0.16, b: 0.12, a: 1 },
        // A little red emission keeps the effect visible on blue fins and at night.
        emissiveColor: starter ? undefined : Color3.create(0.25, 0.01, 0.005),
        emissiveIntensity: starter ? undefined : 1,
        metallic: 0, roughness: 0.85, transparencyMode: MaterialTransparencyMode.MTM_OPAQUE
      } } }
    }] })
  }

  dispose(): void {
    if (this.bubble !== undefined) {
      engine.removeEntity(this.bubble.seams)
      engine.removeEntity(this.bubble.panels)
    }
    if (this.boostTexture) this.restoreMaterial()
  }

  private createBubble(): ShieldBubble {
    const texture = Material.Texture.Common({ src: SHIELD_CELL_TEXTURE, wrapMode: TextureWrapMode.TWM_REPEAT })
    const material = { texture, emissiveTexture: texture, emissiveColor: Color3.White(), metallic: 0, roughness: 1 }
    const panels = this.createShieldLayer(this.body, BUBBLE_DIAMETER, {
      ...material, albedoColor: { r: 1, g: 1, b: 1, a: 0.65 },
      emissiveIntensity: 1.1, specularIntensity: .1, transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND
    })
    // The texture's brightest seams pass the cutoff and write depth before the water.
    // Place them just outside the translucent panels to avoid overlapping surfaces.
    const seams = this.createShieldLayer(panels, SEAM_SHELL_SCALE, {
      ...material, albedoColor: { r: 0, g: 0, b: 0, a: 1 },
      emissiveIntensity: .85, directIntensity: 0, specularIntensity: 0,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_TEST, alphaTest: .45
    })
    return { panels, seams }
  }

  private createShieldLayer(parent: Entity, scale: number, material: PBMaterial_PbrMaterial): Entity {
    const layer = engine.addEntity()
    Transform.create(layer, { parent, scale: Vector3.create(scale, scale, scale) })
    GltfContainer.create(layer, {
      src: SHIELD_BUBBLE_MODEL,
      visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0
    })
    GltfNodeModifiers.create(layer, { modifiers: [{ path: '', castShadows: false,
      material: { material: { $case: 'pbr', pbr: material } } }] })
    Tween.setTextureMoveContinuous(layer, Vector2.create(1, 0), SHIELD_GRADIENT_SPEED)
    return layer
  }

  private syncBubble(bubble: Entity): void {
    const current = Transform.get(bubble)
    // Cancel yaw, pitch and bank to keep the shield upright.
    const rotation = getWorldRotation(engine, this.body)
    if (Math.abs(current.rotation.x + rotation.x) < .00001
      && Math.abs(current.rotation.y + rotation.y) < .00001
      && Math.abs(current.rotation.z + rotation.z) < .00001
      && Math.abs(current.rotation.w - rotation.w) < .00001) return
    const transform = Transform.getMutable(bubble)
    transform.rotation.x = -rotation.x; transform.rotation.y = -rotation.y
    transform.rotation.z = -rotation.z; transform.rotation.w = rotation.w
  }

  private restoreMaterial(): void {
    if (this.originalModifiers) GltfNodeModifiers.createOrReplace(this.body, this.originalModifiers)
    else GltfNodeModifiers.deleteFrom(this.body)
    this.boostTexture = undefined
    this.originalModifiers = null
  }
}
