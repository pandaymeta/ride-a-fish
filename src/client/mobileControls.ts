import { engine, InputAction, TouchScreenControls, UiCanvasInformation } from '@dcl/sdk/ecs'

// Explorer places ACTION_3–6 in its native + drawer, in this order from the bottom.
// Keep E and F with the main actions so boarding and Rean's choices are always reachable.
export const MOBILE_ACTIONS = [
  InputAction.IA_JUMP, InputAction.IA_POINTER, InputAction.IA_PRIMARY, InputAction.IA_SECONDARY,
  InputAction.IA_ACTION_3, InputAction.IA_ACTION_4, InputAction.IA_ACTION_5, InputAction.IA_ACTION_6
]

let mounted = false
let jumpRequested = false

export function setMobileRideJumpActive(active: boolean): void {
  mounted = active
  if (!active) jumpRequested = false
}

export function requestMobileRideJump(): void {
  if (mounted) jumpRequested = true
}

export function takeMobileRideJump(): boolean {
  const requested = jumpRequested
  jumpRequested = false
  return requested
}

export function mobileRideJumpBounds(): { right: number; bottom: number; size: number } | undefined {
  const canvas = UiCanvasInformation.getOrNull(engine.RootEntity)
  if (!mounted || !canvas?.width || !canvas.height) return
  // Match Explorer's native main button in the mobile safe area. The scene HUD
  // receives this touch first, before the native avatar jump action is pressed.
  const landscape = canvas.width >= canvas.height
  // Both the native controls and the scene report the same HUD safe-area margins.
  const inset = canvas.screenInsetArea ?? canvas.interactableArea
  return {
    right: inset?.right || (landscape ? 108 : 40),
    bottom: inset?.bottom || 45,
    size: 156
  }
}

export function setupMobileControls(): void {
  const current = TouchScreenControls.getOrNull(engine.RootEntity)
  TouchScreenControls.createOrReplace(engine.RootEntity, {
    ...current,
    hideJoystick: current?.hideJoystick ?? false,
    hideCrosshair: current?.hideCrosshair ?? false,
    touchInputs: MOBILE_ACTIONS.map(inputAction => ({
      ...current?.touchInputs.find(input => input.inputAction === inputAction),
      inputAction, hide: false
    }))
  })
}
