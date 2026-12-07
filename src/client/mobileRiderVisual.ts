import {
  AvatarEmoteCommand, AvatarModifierArea, AvatarModifierType, AvatarShape, CameraMode, CameraType,
  engine, Entity, PlayerIdentityData, Transform
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { getPlayer } from '@dcl/sdk/src/players'
import { RIDER_SITTING_ANIMATION } from './riderPose'

// The mobile renderer uses address-shaped IDs for modifier-area exclusions.
const RIDER_VISUAL_ID = '0x00000000000000000000000000000000000000f1'
const HIDE_AREA_SIZE = Vector3.create(2, 4, 2)
const LOAD_GRACE_SECONDS = 1.5

export class MobileRiderVisual {
  private rider?: Entity
  private fishRoot?: Entity
  private hideArea?: Entity
  private loadingTime = 0
  private refreshExclusionsIn = 0

  update(dt: number, player: NonNullable<ReturnType<typeof getPlayer>>, preparing: boolean,
    riding: boolean, fishRoot: Entity | undefined, seatHeight: number): void {
    if (!isMobile() || (!preparing && !riding) || fishRoot === undefined) {
      this.clear()
      return
    }
    if (this.fishRoot !== fishRoot) this.clear()

    if (this.rider === undefined) {
      const avatar = player.avatar
      if (!avatar?.bodyShapeUrn || !player.wearables.length) return
      this.rider = engine.addEntity()
      this.fishRoot = fishRoot
      Transform.create(this.rider, {
        parent: fishRoot, position: Vector3.create(0, seatHeight, 0),
        scale: Vector3.create(0.001, 0.001, 0.001)
      })
      AvatarShape.create(this.rider, {
        id: RIDER_VISUAL_ID, name: '', bodyShape: avatar.bodyShapeUrn,
        skinColor: avatar.skinColor, eyeColor: avatar.eyesColor, hairColor: avatar.hairColor,
        wearables: player.wearables, emotes: []
      })
      // Keep the full-body sitting clip on the scene avatar. Its pose is independent
      // of the real player's transient ground contact during a fish jump.
      AvatarEmoteCommand.addValue(this.rider, { emoteUrn: RIDER_SITTING_ANIMATION, loop: true, timestamp: 0 })
    }

    this.loadingTime += dt
    const show = riding && this.loadingTime >= LOAD_GRACE_SECONDS
      && CameraMode.getOrNull(engine.CameraEntity)?.mode !== CameraType.CT_FIRST_PERSON
    const scale = show ? 1 : 0.001
    const pose = Transform.get(this.rider)
    // The fish and avatar share the same renderer transform. Only growth or a
    // change of visibility needs a separate rider transform update.
    if (Math.abs(pose.position.y - seatHeight) > 0.001 || pose.scale.x !== scale) {
      const transform = Transform.getMutable(this.rider)
      transform.position.y = seatHeight
      transform.scale = Vector3.create(scale, scale, scale)
    }
    if (!show) {
      this.revealNativeAvatar()
      return
    }

    if (this.hideArea === undefined) {
      this.hideArea = engine.addEntity()
      Transform.create(this.hideArea, { parent: engine.PlayerEntity, scale: HIDE_AREA_SIZE })
      AvatarModifierArea.create(this.hideArea, {
        area: HIDE_AREA_SIZE, modifiers: [AvatarModifierType.AMT_HIDE_AVATARS],
        excludeIds: this.excludedAvatars()
      })
      this.refreshExclusionsIn = 0.25
    } else if ((this.refreshExclusionsIn -= dt) <= 0) {
      this.refreshExclusionsIn = 0.25
      const excluded = this.excludedAvatars()
      const current = AvatarModifierArea.get(this.hideArea).excludeIds
      if (current.length !== excluded.length || current.some((id, index) => id !== excluded[index])) {
        AvatarModifierArea.getMutable(this.hideArea).excludeIds = excluded
      }
    }
  }

  private excludedAvatars(): string[] {
    const excluded = [RIDER_VISUAL_ID]
    for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
      if (entity !== engine.PlayerEntity && identity.address) excluded.push(identity.address)
    }
    return excluded
  }

  private revealNativeAvatar(): void {
    if (this.hideArea === undefined) return
    engine.removeEntity(this.hideArea)
    this.hideArea = undefined
  }

  clear(): void {
    this.revealNativeAvatar()
    if (this.rider === undefined) return
    engine.removeEntity(this.rider)
    this.rider = undefined
    this.fishRoot = undefined
    this.loadingTime = 0
  }
}
