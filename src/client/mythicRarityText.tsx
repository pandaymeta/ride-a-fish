/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { engine, EngineInfo } from '@dcl/sdk/ecs'
import { RARITY_TEXT_COLORS } from '../shared/fishRarity'
import { state as hud } from '../ui/RideHud'
import { MYTHIC_RARITY_TEXT_TEXTURE, mythicRainbowUvs } from './mythicRainbow'
import { textureReady } from './startupTextures'

const LOOP_SECONDS = 8
const FRAMES_PER_SECOND = 8

export function MythicRarityText({ fontSize, panel }: { fontSize: number; panel: 'shop' | 'index' }) {
  const [frame, setFrame] = ReactEcs.useState(0)
  ReactEcs.useEffect(() => {
    let elapsed = 0
    let current = 0
    function update(dt: number) {
      const indexOpen = hud.indexDisplay === 'flex'
      const open = panel === 'index' ? indexOpen : hud.shopOpen && !indexOpen
      // The HUD can close before React removes this label.
      if (!open || EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden || !textureReady(MYTHIC_RARITY_TEXT_TEXTURE)) return
      elapsed = (elapsed + dt) % LOOP_SECONDS
      const next = Math.floor(elapsed * FRAMES_PER_SECOND)
      if (next === current) return
      current = next
      setFrame(next)
    }
    engine.addSystem(update)
    return () => { engine.removeSystem(update) }
  }, [panel])

  if (!textureReady(MYTHIC_RARITY_TEXT_TEXTURE)) {
    return <Label value="<b>Mythic</b>" font="sans-serif" fontSize={fontSize} color={RARITY_TEXT_COLORS.Mythic}
      textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }} />
  }
  return <UiEntity uiTransform={{ width: fontSize * 4.5, height: fontSize * 1.125, pointerFilter: 'none' }}
    uiBackground={{ texture: { src: MYTHIC_RARITY_TEXT_TEXTURE }, textureMode: 'stretch', uvs: mythicRainbowUvs(frame, 128, 16) }} />
}
