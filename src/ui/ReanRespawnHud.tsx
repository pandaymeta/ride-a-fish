/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { isMobile } from '@dcl/sdk/platform'
import { useInteraction } from './interaction'
import { actions } from '../client/state'
import { GUIDE_BUTTON, GUIDE_FRAME, GUIDE_NAMEPLATE } from '../client/startupTextures'

export interface State {
  visible: boolean; speech: string; reviveLabel: string; unavailableLabel: string; reviveCost: string; respawnLabel: string; hint: string
  canRevive: boolean; canRespawn: boolean
  speechTop: '5%' | '10%'
  hintColor: { r: number; g: number; b: number; a: number }
  frame: string; nameplate: string; button: string
}
export const state: State = {
  visible: false, speech: '', speechTop: '5%', reviveLabel: '', unavailableLabel: '', reviveCost: '', hint: '', canRevive: false, canRespawn: false,
  respawnLabel: '<b>[F] Respawn fish back\nto size 1</b>',
  frame: GUIDE_FRAME, nameplate: GUIDE_NAMEPLATE, button: GUIDE_BUTTON, hintColor: { r: .46, g: .30, b: .19, a: 1 }
}

/** @ui-action */
function revive() { if (state.canRevive) actions.chooseRevival(true) }
/** @ui-action */
function respawn() { if (state.canRespawn) actions.chooseRevival(false) }

/** @ui-component */
export function ReanRespawnHud() {
  const mobile = isMobile()
  const panel = useInteraction({
    base: { uiTransform: { width: mobile ? '64%' : '41%', minWidth: mobile ? 0 : 305, maxWidth: mobile ? 760 : '94%', height: '100%',
      flexDirection: 'column', alignItems: 'center', pointerFilter: 'block' } },
    active: { uiTransform: { display: 'none' } }
  }, state.visible !== true)
  const paid = useInteraction({
    base: { uiTransform: { width: '43%', minWidth: 112, height: 76, positionType: 'absolute', position: { right: '6%', bottom: 24 },
      alignItems: 'center', justifyContent: 'center', pointerFilter: 'block' },
      uiBackground: { texture: { src: state.button }, textureMode: 'stretch', color: { r: 1, g: 1, b: 1, a: 1 } } },
    hover: { uiBackground: { color: { r: 1, g: .95, b: .8, a: 1 } } },
    press: { uiBackground: { color: { r: .88, g: .79, b: .63, a: 1 } } },
    active: { uiTransform: { display: 'none' } }
  }, state.canRevive !== true)
  const paidUnavailable = useInteraction({
    base: { uiTransform: { width: '43%', minWidth: 112, height: 76, positionType: 'absolute', position: { right: '6%', bottom: 24 },
      alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' },
      uiBackground: { texture: { src: state.button }, textureMode: 'stretch', color: { r: .5, g: .5, b: .5, a: .45 } } },
    active: { uiTransform: { display: 'none' } }
  }, state.canRevive === true)
  const free = useInteraction({
    base: { uiTransform: { width: '43%', minWidth: 112, height: 76, positionType: 'absolute', position: { left: '6%', bottom: 24 },
      alignItems: 'center', justifyContent: 'center' },
      uiBackground: { texture: { src: state.button }, textureMode: 'stretch', color: { r: 1, g: 1, b: 1, a: 1 } } },
    hover: { uiBackground: { color: { r: 1, g: .95, b: .8, a: 1 } } },
    press: { uiBackground: { color: { r: .88, g: .79, b: .63, a: 1 } } },
    active: { uiTransform: { pointerFilter: 'none' }, uiBackground: { color: { r: .5, g: .5, b: .5, a: .45 } } }
  }, state.canRespawn !== true)
  return <UiEntity uiTransform={{ width: '100%', height: mobile ? 244 : '19%', minHeight: 200, positionType: 'absolute', position: { left: 0, bottom: '10%' },
    flexDirection: 'column', alignItems: 'center', pointerFilter: 'none' }}>
    <UiEntity {...panel} uiBackground={{ texture: { src: state.frame }, textureMode: 'stretch' }}>
      <UiEntity uiTransform={{ width: '25%', minWidth: 110, height: '34%', positionType: 'absolute', position: { top: '-17%' },
        alignSelf: 'center', alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}
        uiBackground={{ texture: { src: state.nameplate }, textureMode: 'stretch' }}>
        <Label value="<b>REAN</b>" font="sans-serif" fontSize={26} color={{ r: .3, g: .14, b: .06, a: 1 }} textAlign="middle-center"
          uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }} />
      </UiEntity>
      <Label value={state.speech} font="sans-serif" fontSize={23} color={{ r: .46, g: .30, b: .19, a: 1 }} textAlign="middle-center" textWrap="wrap"
        uiTransform={{ width: '84%', height: '45%', positionType: 'absolute', position: { top: state.speechTop }, alignSelf: 'center', pointerFilter: 'none' }} />
      <Label value={state.hint ? '<b>' + state.hint + '</b>' : ''} font="sans-serif" fontSize={13} color={state.hintColor} textAlign="middle-center" textWrap="nowrap"
        uiTransform={{ width: '84%', height: 14, positionType: 'absolute', position: { bottom: 5 }, alignSelf: 'center', pointerFilter: 'none' }} />
      <UiEntity {...free} onMouseDown={() => respawn()}>
        <Label value={state.respawnLabel} font="sans-serif" fontSize={23} color={{ r: .46, g: .30, b: .19, a: 1 }} textAlign="middle-center" textWrap="wrap"
          uiTransform={{ width: '92%', height: '100%', pointerFilter: 'none' }} />
      </UiEntity>
      <UiEntity {...paid} onMouseDown={() => revive()}>
        <Label value={state.reviveLabel} font="sans-serif" fontSize={23} color={{ r: .46, g: .30, b: .19, a: 1 }} textAlign="middle-center" textWrap="nowrap"
          uiTransform={{ width: '94%', height: 24, positionType: 'absolute', position: { top: 12 }, pointerFilter: 'none' }} />
        <Label value={state.reviveCost} font="sans-serif" fontSize={23} color={{ r: .78, g: .04, b: .025, a: 1 }} textAlign="middle-center" textWrap="nowrap"
          uiTransform={{ width: '94%', height: 24, positionType: 'absolute', position: { bottom: 12 }, pointerFilter: 'none' }} />
      </UiEntity>
      <UiEntity {...paidUnavailable}>
        <Label value={mobile ? state.unavailableLabel : '<s>' + state.unavailableLabel + '</s>'} font="sans-serif" fontSize={23} color={{ r: .42, g: .40, b: .37, a: .72 }} textAlign="middle-center" textWrap="nowrap"
          uiTransform={{ width: '94%', height: 24, positionType: 'absolute', position: { top: 12 }, pointerFilter: 'none' }} />
        <Label value={state.reviveCost} font="sans-serif" fontSize={23} color={{ r: .78, g: .04, b: .025, a: 1 }} textAlign="middle-center" textWrap="nowrap"
          uiTransform={{ width: '94%', height: 24, positionType: 'absolute', position: { bottom: 12 }, pointerFilter: 'none' }} />
      </UiEntity>
    </UiEntity>
  </UiEntity>
}
