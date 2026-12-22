import { formatGameNumber } from '../shared/formatNumber'
import { AvatarAttach, AvatarAnchorPointType, AvatarNametag, Billboard, BillboardMode,
  engine, Entity, Font, GltfContainer, GltfNodeModifiers, PlayerIdentityData, TextAlignMode,
  TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { getPlatform } from '@dcl/sdk/platform'
import { FishState } from '../shared/messages'

const LARGER = Color3.create(1, 0.22, 0.2)
const SMALLER_OR_EQUAL = Color3.create(0.3, 1, 0.45)
const DANGER_NUMBER_TEXT = Color3.White()
const SAFE_NUMBER_TEXT = Color3.Black()
export const NPC_NUMBER_DISTANCE = 60
export const PLAYER_NUMBER_DISTANCE = 100
const PLAYER_NUMBER_DISTANCE_SQUARED = PLAYER_NUMBER_DISTANCE ** 2
// Unity fades the native plate from 20 to 40 m from the camera. Switch
// slightly early and use a closer return threshold to avoid flicker.
const NATIVE_PLATE_EXIT = 19
const NATIVE_PLATE_RETURN = 17
const NATIVE_NAMEPLATE_FADE_END = 40
export const UNRESOLVED_AVATAR_ANCHOR_Y = -1024
export const NUMBER_UPDATE_INTERVAL = 0.1
export const MOBILE_SIZE_FONT = 5.5

// The static pill already used for Common rarity has a width of 3.26 and a height of 0.7.
const STATIC_SIZE_PILL = 'assets/Models/rarity-pill-common-v1.glb'
const STATIC_SIZE_PILL_WIDTH = 3.26

export function createMobileSizeFrame(parent: Entity, y: number, z = 0): Entity {
  const frame = engine.addEntity()
  Transform.create(frame, { parent, position: Vector3.create(0, y, z) })
  GltfContainer.create(frame, { src: STATIC_SIZE_PILL, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
  return frame
}

export function fitMobileSizeFrame(frame: Entity, length: number): void {
  // Match the desktop number pill's horizontal padding and growth per character.
  const scaleX = (0.95 + (length - 1) * 0.4) / STATIC_SIZE_PILL_WIDTH
  if (Math.abs(Transform.get(frame).scale.x - scaleX) > .0001) {
    Transform.getMutable(frame).scale.x = scaleX
  }
}

function linearColor(value: number): number {
  return value <= .04045 ? value / 12.92 : Math.pow((value + .055) / 1.055, 2.4)
}

export function tintSizeFrame(frame: Entity, color: Color3, alpha: number): void {
  const tint = color.r > color.g
    ? Color4.create(color.r, color.g, color.b, alpha)
    : Color4.create(linearColor(color.r), linearColor(color.g), linearColor(color.b), alpha)
  GltfNodeModifiers.createOrReplace(frame, { modifiers: [{ path: '', castShadows: false,
    material: { material: { $case: 'unlit', unlit: {
      diffuseColor: tint, alphaTest: 0, castShadows: false
    } } }
  }] })
}

export function fishNumberColor(mass: number, myMass: number): Color3 {
  return mass > myMass ? LARGER : SMALLER_OR_EQUAL
}

export function fishNumberTextColor(frameColor: Color3): Color3 {
  return frameColor.r > frameColor.g ? DANGER_NUMBER_TEXT : SAFE_NUMBER_TEXT
}

export function createFishNumber(label: Entity, framed = false, billboard = label): void {
  // A stronger black edge makes the bold serif digits readable over moving water.
  TextShape.create(label, { text: '', fontSize: framed ? MOBILE_SIZE_FONT : 10,
    font: framed ? Font.F_SANS_SERIF : Font.F_SERIF, width: 10, height: framed ? .7 : 2,
    textAlign: framed ? TextAlignMode.TAM_MIDDLE_CENTER : undefined,
    fontAutoSize: false, textWrapping: false, outlineWidth: framed ? 0 : .2, outlineColor: Color3.Black() })
  Billboard.create(billboard, { billboardMode: BillboardMode.BM_ALL })
}

// Keep a readable angular size as the camera zooms or the target moves away.
export function fishNumberSize(cameraDistance: number): number {
  return Math.max(0.1, Math.min(2.75, cameraDistance * 0.0275))
}

export function playerBadgePlacement(position: Vector3, camera: Vector3, desktop: boolean) {
  const horizontal = Math.hypot(camera.x - position.x, camera.z - position.z)
  const distance = Math.hypot(horizontal, camera.y - position.y - 1.5)
  const size = fishNumberSize(distance) * (desktop ? 1.23 : 1)
  if (!desktop) return { size, centerY: .12 + size * .35 }

  // Explorer's Fancy tag can sit above the head bone because of wearables.
  // Leave room for the full tag until it finishes fading, then lower the pill.
  const nameDistance = Math.hypot(horizontal, camera.y - position.y)
  const nameClearance = Math.max(0, Math.min(1, (NATIVE_NAMEPLATE_FADE_END + 10 - nameDistance) / 10))
  const projectedUp = horizontal / Math.max(distance, .1)
  const headClearance = (.3 + .35 * nameClearance) * projectedUp
  return { size, centerY: headClearance + (1.75 * nameClearance + .45) * size }
}

interface PlayerNumber {
  anchor: Entity
  facing?: Entity
  label: Entity
  frame: Entity
  value: string
  tint?: Color3
}

// Only the size gets a separate plate. Explorer always owns the player's name.
export class PlayerFishNumbers {
  private labels = new Map<string, PlayerNumber>()
  private elapsed = 0

  attachedLabel(address: string): Entity | undefined {
    const badge = this.labels.get(address)
    if (!badge) return
    const anchor = Transform.getOrNull(badge.anchor)
    if (anchor && anchor.position.y > UNRESOLVED_AVATAR_ANCHOR_Y) return badge.label
  }

  update(dt: number, fish: FishState[], myMass: number, showBadges: boolean): void {
    this.elapsed += dt
    if (this.elapsed < NUMBER_UPDATE_INTERVAL) return
    this.elapsed = 0

    const platform = getPlatform()
    if (platform === null) return
    const desktop = platform === 'desktop'
    const camera = Transform.getOrNull(engine.CameraEntity)?.position
    const local = Transform.getOrNull(engine.PlayerEntity)?.position
    const byOwner = new Map(fish.filter(state => state.owner && state.boardState === 2)
      .map(state => [state.owner.toLowerCase(), state]))
    const localAddress = PlayerIdentityData.getOrNull(engine.PlayerEntity)?.address.toLowerCase()
    const players: { entity: Entity; address: string }[] = []
    if (localAddress) players.push({ entity: engine.PlayerEntity, address: localAddress })
    // Resolve the current avatar entities before modifying their components.
    for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
      const address = identity.address.toLowerCase()
      if (entity !== engine.PlayerEntity && address !== localAddress) players.push({ entity, address })
    }
    const present = new Set<string>()
    for (const { entity, address } of players) {
      const state = byOwner.get(address)
      const position = Transform.getOrNull(entity)?.position
      if (!showBadges || !state || !local || !position ||
          Vector3.distanceSquared(local, position) > PLAYER_NUMBER_DISTANCE_SQUARED) {
        if (AvatarNametag.has(entity)) AvatarNametag.deleteFrom(entity)
        continue
      }
      const nativeRange = this.labels.has(address) ? NATIVE_PLATE_RETURN : NATIVE_PLATE_EXIT
      if (desktop && (!camera || Vector3.distanceSquared(camera, position) <= nativeRange ** 2)) {
        const label = formatGameNumber(state.mass)
        const color = fishNumberColor(state.mass, myMass)
        const labelColor = fishNumberTextColor(color)
        const current = AvatarNametag.getOrNull(entity)
        if (current?.label !== label || !current.labelColor || !Color3.equals(labelColor, current.labelColor) ||
            !current.backgroundColor || !Color3.equals(color, current.backgroundColor) ||
            !current.borderColor || !Color3.equals(color, current.borderColor)) {
          AvatarNametag.createOrReplace(entity, { label, labelColor, backgroundColor: color, borderColor: color })
        }
      } else if (camera) {
        if (AvatarNametag.has(entity)) AvatarNametag.deleteFrom(entity)
        this.updateBadge(address, position, camera, state.mass, myMass, desktop)
        present.add(address)
      }
    }

    for (const [address, badge] of this.labels) {
      if (present.has(address)) continue
      engine.removeEntity(badge.frame)
      engine.removeEntity(badge.label)
      if (badge.facing !== undefined) engine.removeEntity(badge.facing)
      engine.removeEntity(badge.anchor)
      this.labels.delete(address)
    }
  }

  private updateBadge(address: string, position: Vector3, camera: Vector3, mass: number, myMass: number, desktop: boolean): void {
    let badge = this.labels.get(address)
    if (!badge) {
      const anchor = engine.addEntity()
      Transform.create(anchor, { position: Vector3.create(0, UNRESOLVED_AVATAR_ANCHOR_Y, 0) })
      // Unity positions the name from the animated head. Its fixed NAME_TAG
      // anchor stays at standing height even while the avatar is sitting.
      AvatarAttach.create(anchor, { avatarId: address, anchorPointId: desktop
        ? AvatarAnchorPointType.AAPT_HEAD : AvatarAnchorPointType.AAPT_NAME_TAG })
      // Apply the lift in the camera-facing plane so head turns cannot swing the badge sideways.
      const facing = desktop ? engine.addEntity() : undefined
      if (facing !== undefined) Transform.create(facing, { parent: anchor })
      const label = engine.addEntity()
      Transform.create(label, { parent: facing ?? anchor })
      createFishNumber(label, true, facing)
      const frame = createMobileSizeFrame(label, 0, .04)
      badge = { anchor, facing, label, frame, value: '' }
      this.labels.set(address, badge)
    }

    const { size, centerY } = playerBadgePlacement(position, camera, desktop)
    const pose = Transform.get(badge.label)
    if (Math.abs(pose.scale.x - size) > .005 || Math.abs(pose.position.y - centerY) > .005) {
      const mutable = Transform.getMutable(badge.label)
      mutable.scale = Vector3.create(size, size, size)
      mutable.position.y = centerY
    }
    const number = formatGameNumber(mass)
    if (badge.value !== number) {
      fitMobileSizeFrame(badge.frame, number.length)
      TextShape.getMutable(badge.label).text = '<b>' + number + '</b>'
      badge.value = number
    }
    const color = fishNumberColor(mass, myMass)
    if (badge.tint !== color) {
      const text = fishNumberTextColor(color)
      TextShape.getMutable(badge.label).textColor = Color4.create(text.r, text.g, text.b, 1)
      tintSizeFrame(badge.frame, color, 1)
      badge.tint = color
    }
  }
}
