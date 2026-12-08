import { Animator, AssetLoad, Billboard, BillboardMode, engine, Entity, Font, GltfContainer,
  GltfNodeModifiers, TextShape, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { SPECIES } from '../shared/config'

import { RARITY_COLORS } from '../shared/fishRarity'
import { fishNumberTextColor } from './fishNumbers'

type FishRarity = typeof SPECIES[number]['rarity']

const BADGE_MODELS: Record<FishRarity, string> = {
  Common: 'assets/Models/rarity-pill-common-v1.glb',
  Uncommon: 'assets/Models/rarity-pill-uncommon-v1.glb',
  Rare: 'assets/Models/rarity-pill-rare-v1.glb',
  Epic: 'assets/Models/rarity-pill-epic-v1.glb',
  Secret: 'assets/Models/rarity-pill-secret-v1.glb'
}

const NUMBER_FRAME_MODEL = 'assets/Models/npc-number-pill-v1.glb'

// The native player plate converts its sRGB tint to linear before drawing.
// World-space unlit materials take linear values directly.
function linearColor(value: number): number {
  return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4)
}

// One tiny rounded mesh replaces three primitive renderers. Only nearby labels
// own renderers, so fish outside the label range cost no badge materials.
export class NpcRarityBadge {
  private static preloaded = false
  private root: Entity
  private text?: Entity
  private background?: Entity
  private numberBackground?: Entity
  private number?: Entity
  private numberValue = ''
  private numberDigits = 0
  private numberColor = { r: -1, g: -1, b: -1, a: -1 }
  private alpha = -1
  private visible = false

  static preload(): void {
    if (this.preloaded) return
    this.preloaded = true
    const owner = engine.addEntity()
    Transform.create(owner)
    AssetLoad.create(owner, { assets: [...Object.values(BADGE_MODELS), NUMBER_FRAME_MODEL] })
  }

  constructor(parent: Entity, private rarity: FishRarity) {
    this.root = engine.addEntity()
    Transform.create(this.root, { parent })
    Billboard.create(this.root, { billboardMode: BillboardMode.BM_ALL })
    VisibilityComponent.create(this.root, { visible: false, propagateToChildren: true })
  }

  hide(): void {
    if (!this.visible) return
    this.visible = false
    VisibilityComponent.createOrReplace(this.root, { visible: false, propagateToChildren: true })
    this.removeVisuals()
  }

  update(number: Entity, size: number, parentScale: number, fishHeight: number): void {
    if (!(VisibilityComponent.getOrNull(number)?.visible ?? false)) {
      this.hide()
      return
    }
    this.ensureVisuals()
    const t = Transform.getMutable(this.root)
    t.position.y = fishHeight / 2 + (0.25 + size * 0.3) / parentScale
    const scale = size * 0.8 / parentScale
    t.scale = Vector3.create(scale, scale, scale)
    // updateFishNumber provides the current viewer-relative comparison color.
    const numberText = TextShape.get(number)
    const numberColor = numberText.textColor ?? Color4.White()
    const alpha = numberColor.a
    this.updateNumber(number, numberText.text, numberColor)
    if (Math.abs(alpha - this.alpha) > 0.025) {
      this.alpha = alpha
      const color = RARITY_COLORS[this.rarity]
      TextShape.getMutable(this.text!).textColor = Color4.create(color.r, color.g, color.b, alpha)
      GltfNodeModifiers.createOrReplace(this.background!, { modifiers: [{ path: '', castShadows: false,
        material: { material: { $case: 'unlit', unlit: {
          diffuseColor: Color4.create(0.015, 0.02, 0.025, alpha * 0.95), alphaTest: 0, castShadows: false
        } } }
      }] })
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
    Transform.create(this.background, { parent: this.root })
    GltfContainer.create(this.background, { src: BADGE_MODELS[this.rarity],
      visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    this.numberBackground = engine.addEntity()
    Transform.create(this.numberBackground, { parent: this.root, position: Vector3.create(0, 0.85, 0) })
    this.numberDigits = 0
    GltfContainer.create(this.numberBackground, { src: NUMBER_FRAME_MODEL,
      visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    this.numberValue = ''
    this.numberColor = { r: -1, g: -1, b: -1, a: -1 }
    this.text = engine.addEntity()
    Transform.create(this.text, { parent: this.root, position: Vector3.create(0, 0, -0.035) })
    const color = RARITY_COLORS[this.rarity]
    TextShape.create(this.text, { text: '<b>' + this.rarity + '</b>', fontSize: 6,
      font: Font.F_SANS_SERIF, fontAutoSize: false, width: 5, height: 2, textWrapping: false,
      textColor: Color4.create(color.r, color.g, color.b, 1) })
    this.alpha = -1
  }

  private updateNumber(number: Entity, value: string, color: Color4): void {
    if (this.number !== number) {
      this.number = number
      // Match the rarity row exactly: bold sans serif at font size 6.
      const text = TextShape.getMutable(number)
      text.font = Font.F_SANS_SERIF
      text.fontSize = 6
      text.outlineWidth = 0
      text.width = 9
      Billboard.deleteFrom(number)
    }
    // Both rows share one billboard and one camera-distance scale, keeping the
    // colored number pill directly above the unchanged dark rarity pill.
    const transform = Transform.getMutable(number)
    transform.parent = this.root
    transform.position = Vector3.create(0, 0.85, -0.035)
    transform.scale = Vector3.One()
    if (value !== this.numberValue) {
      this.numberValue = value
      const length = Array.from(value.replace(/<[^>]*>/g, '')).length
      const digits = Math.max(1, Math.min(12, length))
      if (digits !== this.numberDigits) {
        this.numberDigits = digits
        // Frozen width poses move the end caps without stretching their radius.
        // A single digit is 0.95 wide; each extra character adds only 0.4.
        Animator.createOrReplace(this.numberBackground!, { states: [{
          clip: 'Width' + digits, playing: true, loop: false,
          speed: 0, weight: 1, shouldReset: true
        }] })
      }
    }
    const previous = this.numberColor
    if (previous.r !== color.r || previous.g !== color.g || previous.b !== color.b
      || Math.abs(previous.a - color.a) > 0.025) {
      this.numberColor = { ...color }
      const tint = color.r > color.g
        ? Color4.create(color.r, color.g, color.b, color.a * 0.95)
        : Color4.create(linearColor(color.r), linearColor(color.g), linearColor(color.b), color.a)
      GltfNodeModifiers.createOrReplace(this.numberBackground!, { modifiers: [{ path: '', castShadows: false,
        material: { material: { $case: 'unlit', unlit: {
          diffuseColor: tint, alphaTest: 0, castShadows: false
        } } }
      }] })
    }
    const textColor = fishNumberTextColor(color)
    TextShape.getMutable(number).textColor = Color4.create(textColor.r, textColor.g, textColor.b, color.a)
  }

  private removeVisuals(): void {
    if (this.background !== undefined) engine.removeEntity(this.background)
    if (this.text !== undefined) engine.removeEntity(this.text)
    if (this.numberBackground !== undefined) engine.removeEntity(this.numberBackground)
    this.background = undefined
    this.text = undefined
    this.numberBackground = undefined
    this.alpha = -1
  }
}
