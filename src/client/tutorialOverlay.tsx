/** @jsx ReactEcs.createElement */
import ReactEcs, { ReactEcsRenderer, ScreenInsetArea, UiEntity } from '@dcl/sdk/react-ecs'
import { engine } from '@dcl/sdk/ecs'
import { TutorialHud } from '../ui/TutorialHud'
import { state as hud } from '../ui/RideHud'

// Suspend the dialogue renderer while the Index is open; its current page stays in memory.
export function setupTutorialOverlay(): void {
  ReactEcsRenderer.addUiRenderer(engine.addEntity(), () => hud.indexDisplay === 'flex' ? null : (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { left: 0, top: 0 }, pointerFilter: 'none' }}>
      <ScreenInsetArea><TutorialHud /></ScreenInsetArea>
    </UiEntity>
  ), { virtualWidth: 1920, virtualHeight: 1080, zIndex: 175 })
}
