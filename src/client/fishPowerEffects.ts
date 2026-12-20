import { AssetLoad, engine, Entity, getWorldRotation, GltfContainer, GltfNodeModifiers, Material, MaterialTransparencyMode,
  TextureWrapMode, Transform, Tween, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color3, Vector2, Vector3 } from '@dcl/sdk/math'
import { FISH_MODELS } from '../shared/fishAssets'
import { RIDER_SITTING_ANIMATION } from './riderPose'
import { BOOST_TEXTURE, SHIELD_CELL_TEXTURE, textureReady } from './startupTextures'

const BUBBLE_DIAMETER = 1.14
const SHIELD_BUBBLE_MODEL = 'assets/Models/shield-geodesic-blue-v1.glb'
const SHIELD_GRADIENT_SPEED = 0.5 / 12 // Two rainbows per texture width, one color cycle every 12 seconds.

export class FishPowerEffects {
  private shielded = false
  private boosted = false
  private bubble?: Entity
  private originalModifiers: Parameters<typeof GltfNodeModifiers.createOrReplace>[1] | null = null

  constructor(private body: Entity) {}

  static preload(): void {
    const owner = engine.addEntity()
    Transform.create(owner)
    AssetLoad.create(owner, { assets: [FISH_MODELS.clownfish.model, RIDER_SITTING_ANIMATION, SHIELD_BUBBLE_MODEL] })
  }

  update(shield: boolean, boost: boolean): void {
    shield = shield && textureReady(SHIELD_CELL_TEXTURE)
    if (shield !== this.shielded) {
      this.shielded = shield
      if (shield && this.bubble === undefined) this.bubble = this.createBubble()
      if (this.bubble !== undefined) {
        VisibilityComponent.createOrReplace(this.bubble, { visible: shield, propagateToChildren: true })
        Tween.getMutable(this.bubble).playing = shield
      }
    }

    if (shield && this.bubble !== undefined) this.syncBubble(this.bubble)

    boost = boost && textureReady(BOOST_TEXTURE)
    if (boost === this.boosted) return
    this.boosted = boost
    if (boost) {
      const original = GltfNodeModifiers.getOrNull(this.body)
      this.originalModifiers = original ? JSON.parse(JSON.stringify(original)) : null
      GltfNodeModifiers.createOrReplace(this.body, { modifiers: [{ path: '',
        material: { material: { $case: 'pbr', pbr: {
          texture: Material.Texture.Common({ src: BOOST_TEXTURE }),
          albedoColor: { r: 1, g: 0.28, b: 0.25, a: 1 },
          metallic: 0, roughness: 0.85, transparencyMode: MaterialTransparencyMode.MTM_OPAQUE
        } } }
      }] })
    } else this.restoreMaterial()
  }

  dispose(): void {
    if (this.bubble !== undefined) engine.removeEntity(this.bubble)
    if (this.boosted) this.restoreMaterial()
  }

  private createBubble(): Entity {
    const bubble = engine.addEntity()
    // One closed mesh joins all 52 cells along shared edges.
    // Scale the texture's alpha so the rider stays visible through the rainbow cells.
    // Inherit the fish's centre and uniform scale through growth and rider reattachment.
    Transform.create(bubble, { parent: this.body, scale: Vector3.create(BUBBLE_DIAMETER, BUBBLE_DIAMETER, BUBBLE_DIAMETER) })
    GltfContainer.create(bubble, {
      src: SHIELD_BUBBLE_MODEL,
      visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0
    })
    const texture = Material.Texture.Common({ src: SHIELD_CELL_TEXTURE, wrapMode: TextureWrapMode.TWM_REPEAT })
    GltfNodeModifiers.create(bubble, { modifiers: [{ path: '', castShadows: false,
      material: { material: { $case: 'pbr', pbr: {
        texture, emissiveTexture: texture,
        albedoColor: { r: 1, g: 1, b: 1, a: 0.65 },
        emissiveColor: Color3.White(), emissiveIntensity: 1.1,
        metallic: 0, roughness: 1, specularIntensity: .1,
        transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND
      } } }
    }] })
    // Native texture animation avoids material rewrites from the scene each frame.
    // Clients without texture tween support retain the static rainbow gradient.
    Tween.setTextureMoveContinuous(bubble, Vector2.create(1, 0), SHIELD_GRADIENT_SPEED)
    return bubble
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
    this.originalModifiers = null
  }
}
