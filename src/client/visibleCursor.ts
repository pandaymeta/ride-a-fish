import { engine, PointerLock, TouchScreenControls } from '@dcl/sdk/ecs'

// One client-side owner keeps the mouse available for HUDs throughout the scene.
export function setupVisibleCursor(): void {
  const unlock = (): void => {
    const current = PointerLock.getOrNull(engine.CameraEntity)
    if (!current) PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: false })
    else if (current.isPointerLocked) PointerLock.getMutable(engine.CameraEntity).isPointerLocked = false
    const touch = TouchScreenControls.getOrNull(engine.RootEntity)
    if (touch?.hideCrosshair) TouchScreenControls.getMutable(engine.RootEntity).hideCrosshair = false
  }
  unlock()
  // Run after ordinary scene systems; idle frames do not rewrite the components.
  engine.addSystem(unlock, -100, 'visible-cursor')
}
