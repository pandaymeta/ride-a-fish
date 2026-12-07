import { engine, InputAction, TouchScreenControls } from '@dcl/sdk/ecs'

const ACTIONS = [InputAction.IA_POINTER, InputAction.IA_PRIMARY, InputAction.IA_SECONDARY,
  InputAction.IA_JUMP, InputAction.IA_ACTION_3, InputAction.IA_ACTION_4,
  InputAction.IA_ACTION_5, InputAction.IA_ACTION_6]

export class IndexMenuControls {
  private open = false
  private previous: NonNullable<Parameters<typeof TouchScreenControls.createOrReplace>[1]> | null = null

  update(open: boolean): void {
    if (open === this.open) return
    this.open = open
    if (open) {
      const current = TouchScreenControls.getOrNull(engine.RootEntity)
      this.previous = current ? JSON.parse(JSON.stringify(current)) : null
      const hidden = current ? JSON.parse(JSON.stringify(current)) : { touchInputs: [] }
      hidden.touchInputs ??= []
      hidden.hideJoystick = true; hidden.hideCrosshair = false
      for (const action of ACTIONS) {
        const button = hidden.touchInputs.find((entry: { inputAction: InputAction }) => entry.inputAction === action)
        if (button) button.hide = true
        else hidden.touchInputs.push({ inputAction: action, hide: true })
      }
      TouchScreenControls.createOrReplace(engine.RootEntity, hidden)
    } else {
      if (this.previous) TouchScreenControls.createOrReplace(engine.RootEntity, this.previous)
      else TouchScreenControls.deleteFrom(engine.RootEntity)
      this.previous = null
    }
  }
}
