/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { isMobile } from '@dcl/sdk/platform'
import { actions } from '../client/state'
import { GUIDE_BUTTON, GUIDE_FRAME, GUIDE_NAMEPLATE, textureReady } from '../client/startupTextures'
import { useInteraction } from './interaction'

export interface State { name: string; visible: boolean; message: string; page: string; nextLabel: string }
export const state: State = { name: '<b>CLOWNFISH</b>', visible: false, message: '', page: '1 / 3', nextLabel: '<b>[E] Next</b>' }

/** @ui-action */
function next() { actions.nextFishIntroduction() }
/** @ui-action */
function skip() { actions.skipFishIntroduction() }

/** @ui-component */
export function FishIntroductionHud() {
  const mobile = isMobile()
  const panel = useInteraction({
    base: { uiTransform: { width: mobile ? '64%' : '74%', minWidth: mobile ? 0 : 290, maxWidth: mobile ? 760 : 660, height: mobile ? 236 : 218,
      alignItems: 'center', flexDirection: 'column', pointerFilter: 'block' },
      uiBackground: textureReady(GUIDE_FRAME) ? { texture: { src: GUIDE_FRAME }, textureMode: 'stretch' }
        : { color: { r: .99, g: .86, b: .69, a: 1 } } },
    active: { uiTransform: { display: 'none' } }
  }, state.visible !== true)
  const nextButton = useInteraction({
    base: { uiTransform: { width: '37%', minWidth: 112, height: 48, positionType: 'absolute',
      position: { right: '10%', bottom: 25 }, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' },
      uiBackground: textureReady(GUIDE_BUTTON) ? { texture: { src: GUIDE_BUTTON }, textureMode: 'stretch' }
        : { color: { r: .99, g: .92, b: .8, a: 1 } } },
    hover: { uiBackground: { color: { r: 1, g: .95, b: .8, a: 1 } } },
    press: { uiBackground: { color: { r: .88, g: .79, b: .63, a: 1 } } }
  })
  const skipButton = useInteraction({
    base: { uiTransform: { width: '37%', minWidth: 112, height: 48, positionType: 'absolute',
      position: { left: '10%', bottom: 25 }, justifyContent: 'center', alignItems: 'center', pointerFilter: 'block' },
      uiBackground: textureReady(GUIDE_BUTTON) ? { texture: { src: GUIDE_BUTTON }, textureMode: 'stretch' }
        : { color: { r: .99, g: .92, b: .8, a: 1 } } },
    hover: { uiBackground: { color: { r: 1, g: .95, b: .8, a: 1 } } },
    press: { uiBackground: { color: { r: .88, g: .79, b: .63, a: 1 } } }
  })
  return <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute',
    position: { left: 0, top: 0 }, pointerFilter: 'none' }}>
    <UiEntity uiTransform={{ width: '100%', height: mobile ? 236 : 218, positionType: 'absolute', position: { bottom: '8%', left: 0 },
      flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none' }}>
      <UiEntity {...panel}>
        <UiEntity uiTransform={{ width: '40%', minWidth: 170, height: 54, positionType: 'absolute',
          position: { top: -25 }, alignSelf: 'center', pointerFilter: 'none' }}
          uiBackground={textureReady(GUIDE_NAMEPLATE) ? { texture: { src: GUIDE_NAMEPLATE }, textureMode: 'stretch' }
            : { color: { r: .98, g: .79, b: .57, a: 1 } }}>
          <Label value={state.name} font="sans-serif" fontSize={22} textAlign="middle-center"
            color={{ r: .3, g: .14, b: .06, a: 1 }}
            uiTransform={{ width: '100%', height: 54, pointerFilter: 'none' }} />
        </UiEntity>
        <Label value={'<b>' + state.page + '</b>'} font="sans-serif" fontSize={16} textAlign="middle-center" color={{ r: .46, g: .30, b: .19, a: 1 }}
          uiTransform={{ width: 64, height: 24, positionType: 'absolute', position: { top: 24 }, pointerFilter: 'none' }} />
        <Label value={state.message} font="sans-serif" fontSize={23} textAlign="middle-center" textWrap="wrap"
          color={{ r: .46, g: .30, b: .19, a: 1 }}
          uiTransform={{ width: mobile ? '87%' : '82%', height: mobile ? 105 : 90, positionType: 'absolute', position: { top: 48 }, pointerFilter: 'none' }} />
        <UiEntity {...skipButton} onMouseDown={() => skip()}>
          <Label value="<b>[F] Skip</b>" font="sans-serif" fontSize={23} textAlign="middle-center" color={{ r: .46, g: .30, b: .19, a: 1 }}
            uiTransform={{ width: '100%', height: 48, pointerFilter: 'none' }} />
        </UiEntity>
        <UiEntity {...nextButton} onMouseDown={() => next()}>
          <Label value={state.nextLabel} font="sans-serif" fontSize={23} textAlign="middle-center" color={{ r: .46, g: .30, b: .19, a: 1 }}
            uiTransform={{ width: '100%', height: 48, pointerFilter: 'none' }} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  </UiEntity>
}
