import { Animator, AssetLoad, Billboard, BillboardMode, engine, Entity, Font, GltfContainer,
  GltfNodeModifiers, Material, MaterialTransparencyMode, MeshRenderer, TextAlignMode, TextShape, TextureFilterMode,
  TextureWrapMode, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { SPECIES } from '../shared/config'
import { formatNpcSize, RARITY_COLORS } from '../shared/fishRarity'
import { MYTHIC_RARITY_RAINBOW_TEXTURE, mythicRainbowFrame, mythicRainbowUvs } from './mythicRainbow'
import { createMobileSizeFrame, fishNumberColor, fishNumberSize, fishNumberTextColor, fitMobileSizeFrame,
  MOBILE_SIZE_FONT, NPC_NUMBER_DISTANCE, tintSizeFrame } from './fishNumbers'

type FishRarity = typeof SPECIES[number]['rarity']

const BADGE_MODELS: Record<Exclude<FishRarity, 'Mythic'>, string> = {
  Common: 'assets/Models/rarity-pill-common-v1.glb',
  Uncommon: 'assets/Models/rarity-pill-uncommon-v1.glb',
  Rare: 'assets/Models/rarity-pill-rare-v1.glb',
  Epic: 'assets/Models/rarity-pill-epic-v1.glb',
  Legendary: 'assets/Models/rarity-pill-uncommon-v1.glb',
  Secret: 'assets/Models/rarity-pill-secret-v1.glb'
}

const BADGE_TEXT_COLORS: Record<FishRarity, Color3> = {
  ...RARITY_COLORS,
  Uncommon: Color3.create(.3, 1, .43),
  Rare: Color3.create(.35, .77, 1),
  Epic: Color3.create(.83, .49, 1),
  Legendary: Color3.create(1, .81, .25),
  Mythic: Color3.Black(),
  Secret: Color3.create(1, .39, .56)
}

const MYTHIC_BADGE_TEXTURE = Material.Texture.Common({ src: MYTHIC_RARITY_RAINBOW_TEXTURE,
  filterMode: TextureFilterMode.TFM_BILINEAR, wrapMode: TextureWrapMode.TWM_CLAMP })
const MYTHIC_BADGE_TILE_WIDTH = 128
const ROAMING_BADGE_DISTANCE = 100
const BADGE_FADE_DISTANCE = 7
const NUMBER_FRAME_MODEL = 'assets/Models/npc-number-pill-v1.glb'
// Release the visuals a little beyond the visibility cutoff to avoid churn near the edge.
const RELEASE_MARGIN = 4

// Keep the size and rarity in the same camera-facing stack.
export class NpcRarityBadge {
  private static preloaded = false
  private root: Entity
  private text?: Entity
  private background?: Entity
  private numberBackground?: Entity
  private number?: Entity
  private readonly textColor: Color3
  private rainbowFrame = -1
  private mass = NaN
  private numberDigits = 0
  private numberColor = { r: -1, g: -1, b: -1, a: -1 }
  private alpha = -1
  private visible = false
  private mobile = false

  static preload(): void {
    if (this.preloaded) return
    this.preloaded = true
    const owner = engine.addEntity()
    Transform.create(owner)
    AssetLoad.create(owner, { assets: [...new Set(Object.values(BADGE_MODELS)), NUMBER_FRAME_MODEL] })
  }

  constructor(parent: Entity, private readonly rarity: FishRarity, private readonly extendedRange = false) {
    this.textColor = BADGE_TEXT_COLORS[rarity]
    this.root = engine.addEntity()
    Transform.create(this.root, { parent })
    Billboard.create(this.root, { billboardMode: BillboardMode.BM_ALL })
    VisibilityComponent.create(this.root, { visible: false, propagateToChildren: true })
  }

  hide(release = true): void {
    if (this.visible) {
      this.visible = false
      VisibilityComponent.createOrReplace(this.root, { visible: false, propagateToChildren: true })
    }
    if (release && this.background !== undefined) this.removeVisuals()
  }

  update(mass: number, myMass: number, cameraDistance: number, distance: number, parentScale: number, fishHeight: number): void {
    const range = this.extendedRange ? ROAMING_BADGE_DISTANCE : NPC_NUMBER_DISTANCE
    const alpha = this.extendedRange ? 1 : Math.min(1, (range - distance) / BADGE_FADE_DISTANCE)
    if (distance > range || alpha <= 0) {
      this.hide(distance >= range + RELEASE_MARGIN)
      return
    }
    const mobile = isMobile()
    if (mobile !== this.mobile) {
      this.removeVisuals()
      this.mobile = mobile
    }
    this.ensureVisuals()
    const size = fishNumberSize(cameraDistance)
    const y = fishHeight / 2 + (0.25 + size * 0.3) / parentScale
    const scale = size * 0.8 / parentScale
    const pose = Transform.get(this.root)
    if (Math.abs(pose.position.y - y) > .0001 || Math.abs(pose.scale.x - scale) > .0001) {
      const t = Transform.getMutable(this.root)
      t.position.y = y
      t.scale = Vector3.create(scale, scale, scale)
    }
    this.updateNumber(mass, fishNumberColor(mass, myMass), alpha)
    if (this.rarity === 'Mythic') this.updateRainbow()
    if (Math.abs(alpha - this.alpha) > 0.025) {
      this.alpha = alpha
      const color = this.textColor
      TextShape.getMutable(this.text!).textColor = Color4.create(color.r, color.g, color.b, alpha)
      if (this.rarity === 'Mythic') {
        Material.setPbrMaterial(this.background!, {
          texture: MYTHIC_BADGE_TEXTURE, emissiveTexture: MYTHIC_BADGE_TEXTURE,
          albedoColor: Color4.create(1, 1, 1, alpha),
          emissiveColor: Color3.White(), emissiveIntensity: .72, directIntensity: 0,
          metallic: 0, roughness: 1, specularIntensity: 0, castShadows: false,
          // Write the rounded pill to depth before the transparent ocean pass.
          transparencyMode: MaterialTransparencyMode.MTM_ALPHA_TEST, alphaTest: .5
        })
      } else {
        GltfNodeModifiers.createOrReplace(this.background!, { modifiers: [{ path: '', castShadows: false,
          material: { material: { $case: 'unlit', unlit: {
            diffuseColor: Color4.create(0.015, 0.02, 0.025, alpha), alphaTest: 0, castShadows: false
          } } }
        }] })
      }
    }
    if (!this.visible) {
      this.visible = true
      VisibilityComponent.createOrReplace(this.root, { visible: true, propagateToChildren: true })
    }
  }

  dispose(): void {
    this.removeVisuals()
    engine.removeEntity(this.root)
  }

  private ensureVisuals(): void {
    if (this.background !== undefined) return
    this.background = engine.addEntity()
    if (this.rarity === 'Mythic') {
      // Match the previous pill's world-space width and height.
      Transform.create(this.background, { parent: this.root, scale: Vector3.create(3.26, .7, 1) })
    } else {
      Transform.create(this.background, { parent: this.root })
      GltfContainer.create(this.background, { src: BADGE_MODELS[this.rarity],
        visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    }
    // Extra separation leaves room for the mobile renderer's taller text.
    const numberY = this.mobile ? 1.2 : .85
    if (this.mobile) this.numberBackground = createMobileSizeFrame(this.root, numberY)
    else {
      this.numberBackground = engine.addEntity()
      Transform.create(this.numberBackground, { parent: this.root, position: Vector3.create(0, numberY, 0) })
      GltfContainer.create(this.numberBackground, { src: NUMBER_FRAME_MODEL,
        visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    }
    this.numberDigits = 0
    this.mass = NaN
    this.numberColor = { r: -1, g: -1, b: -1, a: -1 }
    this.text = engine.addEntity()
    Transform.create(this.text, { parent: this.root, position: Vector3.create(0, 0, -0.035) })
    const color = this.textColor
    const fontSize = this.mobile ? MOBILE_SIZE_FONT : 6
    const textAlign = this.mobile ? TextAlignMode.TAM_MIDDLE_CENTER : undefined
    TextShape.create(this.text, { text: '<b>' + this.rarity + '</b>', fontSize, textAlign,
      font: Font.F_SANS_SERIF, fontAutoSize: false, outlineWidth: 0, width: 5, height: 2, textWrapping: false,
      textColor: Color4.create(color.r, color.g, color.b, 1) })
    this.number = engine.addEntity()
    Transform.create(this.number, { parent: this.root, position: Vector3.create(0, numberY, -0.035) })
    TextShape.create(this.number, { text: '', font: Font.F_SANS_SERIF, fontSize, textAlign,
      outlineWidth: 0, width: 9, height: 2, fontAutoSize: false, textWrapping: false })
    this.alpha = -1
  }

  private updateRainbow(): void {
    const frame = mythicRainbowFrame()
    if (frame === this.rainbowFrame) return
    this.rainbowFrame = frame
    const uvs = mythicRainbowUvs(frame, MYTHIC_BADGE_TILE_WIDTH)
    MeshRenderer.setPlane(this.background!, [...uvs, ...uvs])
  }

  private updateNumber(mass: number, color: Color3, alpha: number): void {
    if (this.mass !== mass) {
      this.mass = mass
      const value = formatNpcSize(this.rarity, mass)
      TextShape.getMutable(this.number!).text = '<b>' + value + '</b>'
      const digits = this.mobile ? value.length : Math.min(12, value.length)
      if (digits !== this.numberDigits) {
        this.numberDigits = digits
        // Frozen width poses move the end caps without stretching their radius.
        // A single digit is 0.95 wide; each extra character adds only 0.4.
        if (this.mobile) fitMobileSizeFrame(this.numberBackground!, digits)
        else Animator.createOrReplace(this.numberBackground!, { states: [{
          clip: 'Width' + digits, playing: true, loop: false,
          speed: 0, weight: 1, shouldReset: true
        }] })
      }
    }
    const previous = this.numberColor
    if (previous.r !== color.r || previous.g !== color.g || previous.b !== color.b
      || Math.abs(previous.a - alpha) > 0.025) {
      this.numberColor = { r: color.r, g: color.g, b: color.b, a: alpha }
      tintSizeFrame(this.numberBackground!, color, alpha)
      const textColor = fishNumberTextColor(color)
      TextShape.getMutable(this.number!).textColor = Color4.create(textColor.r, textColor.g, textColor.b, alpha)
    }
  }

  private removeVisuals(): void {
    if (this.background !== undefined) engine.removeEntity(this.background)
    if (this.text !== undefined) engine.removeEntity(this.text)
    if (this.numberBackground !== undefined) engine.removeEntity(this.numberBackground)
    if (this.number !== undefined) engine.removeEntity(this.number)
    this.number = undefined
    this.background = undefined
    this.text = undefined
    this.numberBackground = undefined
    this.rainbowFrame = -1
    this.alpha = -1
  }
}
