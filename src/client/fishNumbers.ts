import { formatGameNumber } from '../shared/formatNumber'
import { AvatarAttach, AvatarAnchorPointType, AvatarNametag, Billboard, BillboardMode,
  engine, Entity, Font, PlayerIdentityData, TextShape, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { getPlatform } from '@dcl/sdk/platform'
import { FishState } from '../shared/messages'

const LARGER = Color3.create(1, 0.22, 0.2)
const SMALLER_OR_EQUAL = Color3.create(0.3, 1, 0.45)
const DANGER_NUMBER_TEXT = Color3.White()
const SAFE_NUMBER_TEXT = Color3.Black()
export const NPC_NUMBER_DISTANCE = 60
const PLAYER_NUMBER_DISTANCE = 100
export const FADE_DISTANCE = 15
export const NUMBER_UPDATE_INTERVAL = 0.1

export function fishNumberColor(mass: number, myMass: number): Color3 {
  return mass > myMass ? LARGER : SMALLER_OR_EQUAL
}

export function fishNumberTextColor(frameColor: Color3): Color3 {
  return frameColor.r > frameColor.g ? DANGER_NUMBER_TEXT : SAFE_NUMBER_TEXT
}

export function createFishNumber(label: Entity): void {
  // A stronger black edge makes the bold serif digits readable over moving water.
  TextShape.create(label, { text: '', fontSize: 10, font: Font.F_SERIF, width: 10, height: 2,
    fontAutoSize: false, textWrapping: false, outlineWidth: 0.2, outlineColor: Color3.Black() })
  Billboard.create(label, { billboardMode: BillboardMode.BM_ALL })
}

// Keep a readable angular size as the camera zooms or the target moves away.
// A hard range limit and a short fade prevent the whole arena becoming covered in labels.
export function fishNumberSize(cameraDistance: number): number {
  return Math.max(0.1, Math.min(2.75, cameraDistance * 0.0275))
}

export function updateFishNumber(label: Entity, mass: number, myMass: number,
  cameraDistance: number, playerDistance: number, maxDistance: number, parentScale = 1): number {
  const visible = playerDistance < maxDistance
  if (VisibilityComponent.getOrNull(label)?.visible !== visible) {
    VisibilityComponent.createOrReplace(label, { visible })
  }
  const size = fishNumberSize(cameraDistance)
  if (!visible) return size
  const alpha = Math.min(1, (maxDistance - playerDistance) / FADE_DISTANCE)
  const color = fishNumberColor(mass, myMass)
  const value = '<b>' + formatGameNumber(mass) + '</b>'
  const current = TextShape.get(label)
  if (current.text !== value || current.textColor?.r !== color.r ||
      current.textColor?.g !== color.g || current.textColor?.b !== color.b ||
      Math.abs((current.textColor?.a ?? 1) - alpha) > 0.025) {
    const text = TextShape.getMutable(label)
    text.text = value
    text.textColor = Color4.create(color.r, color.g, color.b, alpha)
  }
  const scale = size / parentScale
  if (Math.abs(Transform.get(label).scale.x - scale) > 0.005) {
    Transform.getMutable(label).scale = Vector3.create(scale, scale, scale)
  }
  return size
}

interface PlayerNumber { anchor: Entity; label: Entity }

// Desktop uses the native nameplate layout: one camera-scaled stack above the
// display name. Other renderers retain a number on the avatar's nametag anchor.
export class PlayerFishNumbers {
  private labels = new Map<string, PlayerNumber>()
  private elapsed = 0

  update(dt: number, fish: FishState[], myMass: number): void {
    this.elapsed += dt
    if (this.elapsed < NUMBER_UPDATE_INTERVAL) return
    this.elapsed = 0
    const platform = getPlatform()
    if (platform === null) return
    const nativePlate = platform === 'desktop'
    const camera = Transform.getOrNull(engine.CameraEntity)?.position
    const local = Transform.getOrNull(engine.PlayerEntity)?.position
    if (!local || (!nativePlate && !camera)) return
    const byOwner = new Map(fish.filter(state => !!state.owner && state.boardState === 2)
      .map(state => [state.owner.toLowerCase(), state]))
    const localAddress = PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address.toLowerCase()
    const players: { entity: Entity; address: string }[] = []
    if (localAddress) players.push({ entity: engine.PlayerEntity, address: localAddress })
    // Collect before component mutations, resolving current entity IDs every pass.
    for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
      const address = identity.address.toLowerCase()
      if (address !== localAddress) players.push({ entity, address })
    }
    const present = new Set<string>()
    for (const { entity, address } of players) {
      const state = byOwner.get(address)
      const position = Transform.getOrNull(entity)?.position
      const distance = address === localAddress ? 0
        : position ? Vector3.distance(local, position) : PLAYER_NUMBER_DISTANCE
      const show = !!state && !!position && distance < PLAYER_NUMBER_DISTANCE
      if (!nativePlate || !show) {
        if (AvatarNametag.has(entity)) AvatarNametag.deleteFrom(entity)
      }
      if (!show || !state || !position) continue
      if (nativePlate) {
        const label = formatGameNumber(state.mass)
        const color = fishNumberColor(state.mass, myMass)
        const textColor = fishNumberTextColor(color)
        const current = AvatarNametag.getOrNull(entity)
        if (current?.label !== label || current.labelColor?.r !== textColor.r ||
            current.labelColor?.g !== textColor.g || current.labelColor?.b !== textColor.b ||
            current.backgroundColor?.r !== color.r || current.backgroundColor?.g !== color.g ||
            current.backgroundColor?.b !== color.b || current.borderColor?.r !== color.r ||
            current.borderColor?.g !== color.g || current.borderColor?.b !== color.b) {
          AvatarNametag.createOrReplace(entity, {
            label, labelColor: textColor, backgroundColor: color, borderColor: color
          })
        }
        continue
      }
      present.add(address)
      let view = this.labels.get(address)
      if (!view) {
        const anchor = engine.addEntity()
        Transform.create(anchor, {})
        AvatarAttach.create(anchor, { avatarId: address, anchorPointId: AvatarAnchorPointType.AAPT_NAME_TAG })
        const label = engine.addEntity()
        Transform.create(label, { parent: anchor })
        createFishNumber(label)
        view = { anchor, label }
        this.labels.set(address, view)
      }
      const cameraDistance = Vector3.distance(camera!,
        Vector3.create(position.x, position.y + 1.5, position.z))
      const size = updateFishNumber(view.label, state.mass, myMass, cameraDistance, distance, PLAYER_NUMBER_DISTANCE)
      // Compact spacing above the nametag anchor; no standing-height offset.
      const y = 0.12 + size * 0.35
      if (Math.abs(Transform.get(view.label).position.y - y) > 0.0001) Transform.getMutable(view.label).position.y = y
    }
    for (const [address, view] of this.labels) {
      if (present.has(address)) continue
      engine.removeEntity(view.label)
      engine.removeEntity(view.anchor)
      this.labels.delete(address)
    }
  }
}
