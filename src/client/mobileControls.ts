import { engine, InputAction, TouchScreenControls } from '@dcl/sdk/ecs'

const ACTIONS = [InputAction.IA_JUMP, InputAction.IA_POINTER, InputAction.IA_PRIMARY, InputAction.IA_SECONDARY,
  InputAction.IA_ACTION_3, InputAction.IA_ACTION_4, InputAction.IA_ACTION_5, InputAction.IA_ACTION_6]
const VISIBLE = new Set([InputAction.IA_JUMP, InputAction.IA_POINTER, InputAction.IA_PRIMARY, InputAction.IA_SECONDARY])

/** Native mobile controls; IndexMenuControls temporarily hides and then restores this layout. */
export function setupMobileControls(): void {
  const current = TouchScreenControls.getOrNull(engine.RootEntity)
  TouchScreenControls.createOrReplace(engine.RootEntity, {
    ...current,
    hideJoystick: current?.hideJoystick ?? false,
    hideCrosshair: current?.hideCrosshair ?? false,
    touchInputs: ACTIONS.map(inputAction => ({
      ...current?.touchInputs.find(input => input.inputAction === inputAction),
      inputAction, hide: !VISIBLE.has(inputAction)
    }))
  })
}
