import { Animator, AssetLoad, engine, Entity, getWorldRotation, GltfContainer, GltfNodeModifiers, Material, MaterialTransparencyMode,
  Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color3, Vector3 } from '@dcl/sdk/math'
import { FISH_MODELS } from '../shared/fishAssets'
import { RIDER_SITTING_ANIMATION } from './riderPose'
import { BOOST_TEXTURE, SHIELD_CELL_TEXTURE, textureReady } from './startupTextures'

const BUBBLE_DIAMETER = 1.14
const SHIELD_BUBBLE_MODEL = 'assets/Models/shield-geodesic-blue-v1.glb'
const SHIELD_PULSE_CLIP = 'ShieldPulse'

export class FishPowerEffects {
  private shielded = false
  private boosted = false
  private bubble?: Entity
  private originalModifiers: Parameters<typeof GltfNodeModifiers.createOrReplace>[1] | null = null

  // Capture the movement root before the visible fish is reparented to a rider anchor.
  private readonly movementRoot: Entity

  constructor(private body: Entity) {
    this.movementRoot = Transform.get(body).parent ?? engine.RootEntity
  }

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
        // Native morph animation runs only while the shield is visible.
        Animator.getMutable(this.bubble).states[0].playing = shield
      }
    }

    if (shield && this.bubble !== undefined) this.syncBubble()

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
    // One shared mesh uses 32 fitted panels and four sparse morph targets.
    // The baked pulse and small blue-violet/pink palette avoid per-panel scene entities.
    Transform.create(bubble, { parent: this.movementRoot, scale: Vector3.create(BUBBLE_DIAMETER, BUBBLE_DIAMETER, BUBBLE_DIAMETER) })
    GltfContainer.create(bubble, {
      src: SHIELD_BUBBLE_MODEL,
      visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0
    })
    const texture = Material.Texture.Common({ src: SHIELD_CELL_TEXTURE })
    GltfNodeModifiers.create(bubble, { modifiers: [{ path: '', castShadows: false,
      material: { material: { $case: 'pbr', pbr: {
        texture, emissiveTexture: texture,
        albedoColor: { r: 1, g: 1, b: 1, a: 1 },
        emissiveColor: Color3.White(), emissiveIntensity: 4,
        metallic: 0, roughness: .6, specularIntensity: .1,
        transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND
      } } }
    }] })
    Animator.create(bubble, { states: [{ clip: SHIELD_PULSE_CLIP, playing: false, loop: true,
      speed: 1, weight: 1, shouldReset: true }] })
    return bubble
  }

  private syncBubble(): void {
    const bubble = this.bubble!
    const current = Transform.get(bubble)
    const rotation = getWorldRotation(engine, this.movementRoot)
    const fishScale = Transform.get(this.body).scale
    const sx = BUBBLE_DIAMETER * fishScale.x
    const sy = BUBBLE_DIAMETER * fishScale.y
    const sz = BUBBLE_DIAMETER * fishScale.z
    // Cancel the root's yaw, pitch and bank, while its position still carries the shield.
    // Conjugation is the inverse of the unit world quaternion; no extra anchor is needed.
    if (Math.abs(current.rotation.x + rotation.x) < .00001
      && Math.abs(current.rotation.y + rotation.y) < .00001
      && Math.abs(current.rotation.z + rotation.z) < .00001
      && Math.abs(current.rotation.w - rotation.w) < .00001
      && Math.abs(current.scale.x - sx) < .0001
      && Math.abs(current.scale.y - sy) < .0001
      && Math.abs(current.scale.z - sz) < .0001) return
    const transform = Transform.getMutable(bubble)
    transform.rotation.x = -rotation.x; transform.rotation.y = -rotation.y
    transform.rotation.z = -rotation.z; transform.rotation.w = rotation.w
    transform.scale.x = sx; transform.scale.y = sy; transform.scale.z = sz
  }

  private restoreMaterial(): void {
    if (this.originalModifiers) GltfNodeModifiers.createOrReplace(this.body, this.originalModifiers)
    else GltfNodeModifiers.deleteFrom(this.body)
    this.originalModifiers = null
  }
}
