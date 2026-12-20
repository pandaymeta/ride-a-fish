import { engine, getWorldPosition, InputAction, inputSystem, pointerEventsSystem, PointerEventType } from '@dcl/sdk/ecs'
import type { Vector3 } from '@dcl/sdk/math'
import { PLAYER_SKINS } from '../shared/config'
import { atPort, nearShop, SHOP_ENTER_RANGE, SHOP_EXIT_RANGE, SHOP_MODEL_NAME, SHOP_TARGET_NAME } from '../shared/fishShop'
import { PlayerProfile, room } from '../shared/messages'
import { state as hud } from '../ui/RideHud'
import { playGameSound } from './gameSounds'

// Shop positions are independent of the permanent mount IDs stored in player saves.
export const SHOP_SKINS = PLAYER_SKINS.map((_, skin) => skin)
  .filter(skin => PLAYER_SKINS[skin].price > 0)
  .sort((a, b) => PLAYER_SKINS[a].price - PLAYER_SKINS[b].price || PLAYER_SKINS[a].bookSlot - PLAYER_SKINS[b].bookSlot)

const ERRORS: Record<string, string> = {
  unavailable: 'Return to the island first.',
  too_far: 'Move closer to the shop.',
  locked: 'Buy this fish first.',
  insufficient: 'Not enough coins.',
  stale: 'Inventory updated. Try again.'
}

// All purchases and swaps wait for the authoritative inventory, never a local deduction.
export class FishShop {
  private readonly target = engine.getEntityOrNullByName(SHOP_TARGET_NAME)
  readonly model = engine.getEntityOrNullByName(SHOP_MODEL_NAME)
  private listening = false
  private counter?: Vector3
  private runId = ''
  private sequence = 0
  private pending?: { request: number; revision: number; deadline: number; skin: number; buy: boolean }
  private errorUntil = 0
  private error = ''
  profile?: PlayerProfile
  selected = SHOP_SKINS[0]
  hover = -1
  confirming = false
  get open(): boolean { return hud.shopOpen }
  get waiting(): boolean { return !!this.pending }
  get canOpen(): boolean { return this.listening && !this.open && !this.waiting && hud.indexDisplay !== 'flex' }
  get message(): string { return Date.now() < this.errorUntil ? this.error : '' }

  constructor() {
    if (this.target === null) console.error('[CLIENT] Missing Fish Shop Interaction target.')
    if (this.model === null) console.error('[CLIENT] Missing Fish Shop model.')
    room.onMessage('mountResult', data => {
      if (data.runId !== this.runId || data.request !== this.pending?.request) return
      if (data.status === 'purchased' || data.status === 'equipped') return // Wait for the matching profile.
      this.pending = undefined
      this.showError(ERRORS[data.status] ?? 'Please try again.')
    })
  }

  update(runId: string, profile?: PlayerProfile, position?: { x: number; y: number; z: number }): void {
    if (runId !== this.runId) {
      this.runId = runId
      this.counter = undefined
      this.pending = undefined
      this.close()
    }
    if (this.pending && Date.now() > this.pending.deadline) {
      this.pending = undefined
      this.showError('Check your fish and try again.')
    } else if (this.pending && profile && profile.mountRevision > this.pending.revision) {
      const { skin, buy } = this.pending
      this.pending = undefined
      if (buy && profile.mountSizes[skin] > 0) playGameSound('shopPurchase')
      else if (!buy && profile.equippedMount === skin) playGameSound('ui')
      else this.showError(ERRORS.stale)
    }
    this.profile = position && profile && !profile.revivalPending && atPort(position) ? profile : undefined
    // A wider release radius prevents small corrections near the boundary from toggling the prompt.
    const range = this.counter ? SHOP_EXIT_RANGE : SHOP_ENTER_RANGE
    const target = this.profile && this.target !== null ? getWorldPosition(engine, this.target) : undefined
    this.counter = position && target && nearShop(position, target, range) ? target : undefined
    if (!this.counter && this.open) this.close()
    const listen = !!this.counter && !this.open && !this.waiting && hud.indexDisplay !== 'flex'
    if (listen === this.listening) return
    this.listening = listen
    for (const entity of [this.target, this.model]) {
      if (entity === null) continue
      if (!listen) pointerEventsSystem.removeOnPointerDown(entity)
      else pointerEventsSystem.onPointerDown({ entity, opts: {
        // The ray can hit the roof or far end of the model while the player is beside the counter.
        button: InputAction.IA_POINTER, maxDistance: 14,
        hoverText: 'Open Shop', showFeedback: true, showHighlight: true,
        // Only the visible model can draw the outline when both targets are hit.
        priority: entity === this.model ? 1 : 0
      } }, () => this.openShop())
    }
  }

  // Keyboard and the touch keycap both emit one primary action.
  interact(): Vector3 | undefined {
    if (!this.canOpen) return
    if (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) {
      this.openShop()
      return
    }
    return this.counter
  }

  openShop(): void {
    if (!this.profile || !this.canOpen) return
    playGameSound('book')
    const { mountSizes, equippedMount } = this.profile
    this.selected = SHOP_SKINS.find(skin => !mountSizes[skin])
      ?? (SHOP_SKINS.includes(equippedMount) ? equippedMount : SHOP_SKINS[0])
    this.hover = -1
    this.errorUntil = 0
    hud.shopOpen = true
  }

  close(): void {
    hud.shopOpen = false
    this.hover = -1
    this.confirming = false
    this.errorUntil = 0
  }

  select(skin: number): void {
    if (this.waiting || !SHOP_SKINS.includes(skin)) return
    this.errorUntil = 0
    this.selected = skin
    this.confirming = false
    playGameSound('ui')
  }

  submit(skin: number): void {
    const p = this.profile
    if (!p || this.waiting || !room.isReady() || !PLAYER_SKINS[skin] || skin === p.equippedMount) return
    const buy = !p.mountSizes[skin]
    // The shop purchases fish. The dock switcher selects fish already owned.
    if (buy !== this.open) return
    if (buy && (skin !== this.selected || p.cash < PLAYER_SKINS[skin].price)) return
    if (buy && !this.confirming) {
      this.confirming = true
      playGameSound('ui')
      return
    }
    this.errorUntil = 0
    this.confirming = false
    const request = ++this.sequence
    this.pending = { request, revision: p.mountRevision, deadline: Date.now() + 5000, skin, buy }
    void room.send('mountAction', { request, skin, buy, revision: p.mountRevision, runId: this.runId })
  }

  private showError(text: string): void {
    this.error = text
    this.errorUntil = Date.now() + 3000
  }
}
