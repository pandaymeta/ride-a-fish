/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { useInteraction } from './interaction'

export interface State {
  hidden: boolean
  opacity: number
  name: string
  image: string
  rays: string
  rayUvs: number[]
  iconUvs: number[]
  rarityColor: { r: number; g: number; b: number; a: number }
  iconSize: number
  iconLeft: number
  iconTop: number
  nameFont: number
  nameWidth: number
  nameLeft: number
}
export const state: State = {
  hidden: true, opacity: 1, name: '<b>BLUE TANG</b>',
  image: 'assets/Images/ui/book/fish-atlas-1.png',
  rays: 'assets/Images/ui/fish-discovery-sunray.png',
  rayUvs: [0, 0, 0, 1, 1, 1, 1, 0],
  iconUvs: [0, 0, 0, 1, 1, 1, 1, 0],
  rarityColor: { r: .86, g: .9, b: .95, a: 1 },
  iconSize: 212, iconLeft: 94, iconTop: 50, nameFont: 30, nameWidth: 250, nameLeft: 75
}

/** @ui-component */
export function FishDiscoveryHud() {
  const popup = useInteraction({
    base: { uiTransform: { width: 640, height: 212, positionType: 'absolute',
      position: { left: '50%', top: '24%' }, margin: { left: -320, top: -106 },
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      opacity: state.opacity, pointerFilter: 'none' } },
    active: { uiTransform: { display: 'none' } }
  }, state.hidden === true)
  return <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute',
    position: { left: 0, top: 0 }, pointerFilter: 'none' }}>
    <UiEntity {...popup}>
      <UiEntity uiTransform={{ width: 228, height: 212, positionType: 'relative', pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: 400, height: 320, positionType: 'absolute',
          position: { left: -86, top: -50 }, pointerFilter: 'none' }}>
          <UiEntity uiTransform={{ width: 440, height: 440, positionType: 'absolute',
            position: { left: -20, top: -64 }, opacity: 1, pointerFilter: 'none' }}
            uiBackground={{ texture: { src: state.rays }, textureMode: 'stretch', uvs: state.rayUvs, color: { r: 1, g: .83, b: .16, a: 1 } }} />
          <UiEntity uiTransform={{ width: 440, height: 440, positionType: 'absolute',
            position: { left: -20, top: -64 }, opacity: 1, pointerFilter: 'none' }}
            uiBackground={{ texture: { src: state.rays }, textureMode: 'stretch', uvs: state.rayUvs, color: { r: 1, g: .83, b: .16, a: 1 } }} />
          <UiEntity uiTransform={{ width: 440, height: 440, positionType: 'absolute',
            position: { left: -20, top: -64 }, opacity: 1, pointerFilter: 'none' }}
            uiBackground={{ texture: { src: state.rays }, textureMode: 'stretch', uvs: state.rayUvs, color: { r: 1, g: .83, b: .16, a: 1 } }} />
          <UiEntity uiTransform={{ width: 440, height: 440, positionType: 'absolute',
            position: { left: -20, top: -64 }, opacity: 1, pointerFilter: 'none' }}
            uiBackground={{ texture: { src: state.rays }, textureMode: 'stretch', uvs: state.rayUvs, color: { r: 1, g: .83, b: .16, a: 1 } }} />
          <UiEntity uiTransform={{ width: state.iconSize, height: state.iconSize, positionType: 'absolute',
            position: { left: state.iconLeft, top: state.iconTop }, pointerFilter: 'none' }}
            uiBackground={{ texture: { src: state.image, wrapMode: 'clamp' }, textureMode: 'stretch', uvs: state.iconUvs }} />
        </UiEntity>
      </UiEntity>
      <UiEntity uiTransform={{ width: state.nameWidth, height: 84, margin: { left: 16 },
        flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: 220, height: 32, borderRadius: 16,
          alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}
          uiBackground={{ color: { r: .01, g: .018, b: .025, a: .96 } }}>
          <Label value="<b>NEW SPECIES FOUND!</b>" font="sans-serif" fontSize={16} color={{ r: 1, g: .83, b: .16, a: 1 }}
            textAlign="middle-center" textWrap="nowrap"
            uiTransform={{ width: '100%', height: 32, padding: { left: 10, right: 10 }, pointerFilter: 'none' }} />
        </UiEntity>
        <UiEntity uiTransform={{ width: '100%', height: 50, margin: { top: 2 }, borderRadius: 25,
          alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}
          uiBackground={{ color: { r: .01, g: .018, b: .025, a: .96 } }}>
          <Label value={state.name} font="sans-serif" fontSize={state.nameFont} color={state.rarityColor}
            textAlign="middle-center" textWrap="nowrap"
            uiTransform={{ width: '100%', height: 50, padding: { left: 16, right: 16 }, pointerFilter: 'none' }} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  </UiEntity>
}
