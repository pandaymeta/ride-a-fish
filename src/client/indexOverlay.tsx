/** @jsx ReactEcs.createElement */
import ReactEcs, { ReactEcsRenderer, ScreenInsetArea, UiEntity } from '@dcl/sdk/react-ecs'
import { engine } from '@dcl/sdk/ecs'
import { state as hud } from '../ui/RideHud'
import { FishIndexBook } from '../ui/FishIndexBook'

// This lifecycle wrapper is coded; the book artwork stays editable in FishIndexBook.tsx.
export function setupIndexOverlay(): void {
  ReactEcsRenderer.addUiRenderer(engine.addEntity(), () => hud.indexDisplay === 'flex' ? (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { left: 0, top: 0 }, pointerFilter: 'block' }}
      uiBackground={{ color: { r: 0, g: 0, b: 0, a: 0 } }}>
      <ScreenInsetArea><FishIndexBook /></ScreenInsetArea>
    </UiEntity>
  ) : null, { zIndex: 150 })
}
