import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { isMobile } from '@dcl/sdk/platform'

// Use the same reported bounds for layout and for projecting world prompts into it.
// Some older phones only report the device cutout, so keep that fallback.
export function useInteractableHudArea(): boolean {
  if (!isMobile()) return false
  const area = UiCanvasInformation.getOrNull(engine.RootEntity)?.interactableArea
  return !!area && !!(area.left || area.right || area.top || area.bottom)
}
