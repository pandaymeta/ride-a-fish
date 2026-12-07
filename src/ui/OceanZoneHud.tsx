/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { GUIDE_NAMEPLATE, textureReady } from '../client/startupTextures'
import { useInteraction } from './interaction'

export interface State {
  visible: boolean; title: string
  color: { r: number; g: number; b: number; a: number }
}
export const state: State = { visible: false, title: '<b>SAFE ZONE</b>',
  color: { r: .10, g: .39, b: .18, a: 1 } }

/** @ui-component */
export function OceanZoneHud() {
  const panel = useInteraction({
    base: { uiTransform: { width: 390, height: 64, positionType: 'absolute', position: { left: '50%', top: 22 },
      margin: { left: -195 }, alignItems: 'center', flexDirection: 'column', pointerFilter: 'none' },
      uiBackground: textureReady(GUIDE_NAMEPLATE) ? { texture: { src: GUIDE_NAMEPLATE }, textureMode: 'stretch' }
        : { color: { r: .99, g: .86, b: .69, a: 1 } } },
    active: { uiTransform: { display: 'none' } }
  }, state.visible !== true)
  return <UiEntity {...panel}>
    <Label value={state.title} font="serif" fontSize={36} color={{ r: .08, g: .045, b: .02, a: 1 }} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 50.92, top: 4 }, pointerFilter: 'none' }} />
    <Label value={state.title} font="serif" fontSize={36} color={{ r: .08, g: .045, b: .02, a: 1 }} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 51.236, top: 3.236 }, pointerFilter: 'none' }} />
    <Label value={state.title} font="serif" fontSize={36} color={{ r: .08, g: .045, b: .02, a: 1 }} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 52, top: 2.92 }, pointerFilter: 'none' }} />
    <Label value={state.title} font="serif" fontSize={36} color={{ r: .08, g: .045, b: .02, a: 1 }} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 52.764, top: 3.236 }, pointerFilter: 'none' }} />
    <Label value={state.title} font="serif" fontSize={36} color={{ r: .08, g: .045, b: .02, a: 1 }} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 53.08, top: 4 }, pointerFilter: 'none' }} />
    <Label value={state.title} font="serif" fontSize={36} color={{ r: .08, g: .045, b: .02, a: 1 }} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 52.764, top: 4.764 }, pointerFilter: 'none' }} />
    <Label value={state.title} font="serif" fontSize={36} color={{ r: .08, g: .045, b: .02, a: 1 }} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 52, top: 5.08 }, pointerFilter: 'none' }} />
    <Label value={state.title} font="serif" fontSize={36} color={{ r: .08, g: .045, b: .02, a: 1 }} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 51.236, top: 4.764 }, pointerFilter: 'none' }} />
    <Label value={state.title} font="serif" fontSize={36} color={state.color} textAlign="middle-center" textWrap="nowrap"
      uiTransform={{ width: 286, height: 56, positionType: 'absolute', position: { left: 52, top: 4 }, pointerFilter: 'none' }} />
  </UiEntity>
}
