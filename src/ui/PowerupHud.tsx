/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'

export interface State {
  display: 'flex' | 'none'
  popup: string; popupDisplay: 'flex' | 'none'; popupOpacity: number; popupWidth: number; popupLeft: number
  shieldDisplay: 'flex' | 'none'; speedDisplay: 'flex' | 'none'
  shieldFillWidth: number; speedFillWidth: number
  popupColor: { r: number; g: number; b: number; a: number }
}
export const state: State = {
  display: 'none', popup: '', popupDisplay: 'none', popupOpacity: 0, popupWidth: 172, popupLeft: -86,
  shieldDisplay: 'none', speedDisplay: 'none',
  shieldFillWidth: 0, speedFillWidth: 0,
  popupColor: { r: .35, g: .85, b: 1, a: 1 }
}

export function PowerupHud() {
  return <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, display: state.display, pointerFilter: 'none' }}>
    <UiEntity uiTransform={{ width: state.popupWidth, height: 50, positionType: 'absolute', position: { bottom: 96, left: '50%' }, margin: { left: state.popupLeft },
      borderRadius: 25, justifyContent: 'center', alignItems: 'center', display: state.popupDisplay, opacity: state.popupOpacity, pointerFilter: 'none' }}
      uiBackground={{ color: { r: .01, g: .018, b: .025, a: .96 } }}>
      <Label value={`<b>${state.popup}</b>`} font="sans-serif" color={state.popupColor} fontSize={30} textAlign="middle-center" textWrap="nowrap"
        uiTransform={{ width: '100%', height: 50, padding: { left: 16, right: 16 }, pointerFilter: 'none' }} />
    </UiEntity>
    <UiEntity uiTransform={{ width: 384, height: 54, positionType: 'absolute', position: { bottom: 32, left: '50%' },
      margin: { left: -192 }, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', pointerFilter: 'none' }}>
      <UiEntity uiTransform={{ width: 176, height: 52, display: state.shieldDisplay, margin: { left: 8, right: 8 }, pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: 120, height: 28, positionType: 'absolute', position: { left: 56, top: 12 },
          borderRadius: 14, pointerFilter: 'none' }} uiBackground={{ color: { r: .32, g: .83, b: 1, a: .96 } }}>
          <UiEntity uiTransform={{ width: 114, height: 22, positionType: 'absolute', position: { left: 3, top: 3 },
            borderRadius: 11, overflow: 'hidden', pointerFilter: 'none' }} uiBackground={{ color: { r: .015, g: .04, b: .065, a: .95 } }}>
            <UiEntity uiTransform={{ width: state.shieldFillWidth, height: 22, positionType: 'absolute', position: { left: 0, top: 0 },
              borderRadius: 11, pointerFilter: 'none' }} uiBackground={{ color: { r: .18, g: .75, b: 1, a: 1 } }} />
          </UiEntity>
        </UiEntity>
        <UiEntity uiTransform={{ width: 48, height: 48, positionType: 'absolute', position: { left: 11, top: 2 }, pointerFilter: 'none' }}
          uiBackground={{ texture: { src: 'assets/Images/azure-shield-icon.png' }, textureMode: 'stretch' }} />
      </UiEntity>
      <UiEntity uiTransform={{ width: 176, height: 52, display: state.speedDisplay, margin: { left: 8, right: 8 }, pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: 120, height: 28, positionType: 'absolute', position: { left: 56, top: 12 },
          borderRadius: 14, pointerFilter: 'none' }} uiBackground={{ color: { r: 1, g: .45, b: .16, a: .96 } }}>
          <UiEntity uiTransform={{ width: 114, height: 22, positionType: 'absolute', position: { left: 3, top: 3 },
            borderRadius: 11, overflow: 'hidden', pointerFilter: 'none' }} uiBackground={{ color: { r: .065, g: .025, b: .015, a: .95 } }}>
            <UiEntity uiTransform={{ width: state.speedFillWidth, height: 22, positionType: 'absolute', position: { left: 0, top: 0 },
              borderRadius: 11, pointerFilter: 'none' }} uiBackground={{ color: { r: 1, g: .24, b: .065, a: 1 } }} />
          </UiEntity>
        </UiEntity>
        <UiEntity uiTransform={{ width: 48, height: 48, positionType: 'absolute', position: { left: 9, top: 2 }, pointerFilter: 'none' }}
          uiBackground={{ texture: { src: 'assets/Images/chili-speedbooster-icon.png' }, textureMode: 'stretch' }} />
      </UiEntity>
    </UiEntity>
  </UiEntity>
}
