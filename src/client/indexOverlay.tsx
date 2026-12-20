/** @jsx ReactEcs.createElement */
import ReactEcs, { ReactEcsRenderer, ScreenInsetArea, UiEntity } from '@dcl/sdk/react-ecs'
import { engine } from '@dcl/sdk/ecs'
import { state as hud } from '../ui/RideHud'
import { FishIndexBook } from '../ui/FishIndexBook'
import { indexRevision } from './indexPanel'
import { textureRevision } from './startupTextures'

// This lifecycle wrapper is coded; the book artwork stays editable in FishIndexBook.tsx.
export function setupIndexOverlay(): void {
  let view: ReturnType<typeof FishIndexBook> | undefined
  let revision = -1, textures = -1
  ReactEcsRenderer.addUiRenderer(engine.addEntity(), () => {
    if (hud.indexDisplay !== 'flex') {
      view = undefined
      return null
    }
    // Reuse the grid between edits. Leave the device inset responsive every frame.
    const ready = textureRevision()
    if (!view || revision !== indexRevision || textures !== ready) {
      view = <FishIndexBook />
      revision = indexRevision
      textures = ready
    }
    return <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { left: 0, top: 0 }, pointerFilter: 'none' }}>
      <ScreenInsetArea uiTransform={{ pointerFilter: 'none' }}>{view}</ScreenInsetArea>
    </UiEntity>
  }, { screenInset: 'none', zIndex: 150 })
}
