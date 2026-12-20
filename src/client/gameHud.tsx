/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, ReactEcsRenderer, ScreenInsetArea, UiEntity } from '@dcl/sdk/react-ecs'
import { getPlatform, isMobile } from '@dcl/sdk/platform'
import { setupUi } from '../ui'
import { RideHud, state as hud } from '../ui/RideHud'
import { PowerupHud, state as powers } from '../ui/PowerupHud'
import { state as zone } from '../ui/OceanZoneHud'
import { waitingForTextures } from './startupTextures'
import { mobileRideJumpBounds, requestMobileRideJump } from './mobileControls'

export function setupGameHud(): void {
  const platform = getPlatform()
  if (platform === 'desktop' || platform === 'web') {
    setupUi()
    return
  }
  // Use the same device bounds as the quest, powers and dock cards. The joystick's
  // extra left inset would push centred messages and the hunt timer to the right.
  ReactEcsRenderer.setUiRenderer(() => {
    const mobile = isMobile()
    const loading = waitingForTextures()
    const jump = mobile && !loading && !hud.shopOpen && hud.indexDisplay !== 'flex' ? mobileRideJumpBounds() : undefined
    // Inactive overlays have no touch targets or animation to keep alive.
    const showZone = zone.visible || zone.mythicDisplay === 'flex' || zone.mythicNoticeDisplay === 'flex'
    const showPowers = powers.display === 'flex'
    return <UiEntity uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }}>
      <ScreenInsetArea uiTransform={{ pointerFilter: 'none' }}>{loading
      ? <UiEntity uiTransform={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}>
          <Label value="Loading Ride A Fish…" fontSize={22} textAlign="middle-center"
            uiTransform={{ width: 260, height: 48, borderRadius: 8, pointerFilter: 'none' }}
            uiBackground={{ color: { r: .08, g: .15, b: .19, a: .9 } }} />
        </UiEntity>
      : <UiEntity uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }}>{showPowers && <PowerupHud />}<RideHud showZone={showZone} /></UiEntity>}
      </ScreenInsetArea>
      {jump && <UiEntity onMouseDown={requestMobileRideJump}
        uiTransform={{ positionType: 'absolute', position: { right: jump.right, bottom: jump.bottom },
          width: jump.size, height: jump.size, pointerFilter: 'block' }} />}
    </UiEntity>
  }, { virtualWidth: 1920, virtualHeight: 1080, screenInset: 'none' })
}
