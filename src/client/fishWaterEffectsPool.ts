import { engine, Entity, getWorldPosition } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { getPlatform } from '@dcl/sdk/platform'
import { FishWaterEffects } from './fishWaterEffects'

export interface WaterEffectCandidate {
  id: number; root: Entity; bodyHeight: number; fast: boolean; boosting: boolean; mass?: number; allowed: boolean
  local: boolean; shark: boolean; mythic: boolean; jumpHeight: number; onSplash?: (landing: boolean) => void
  distance: number
}

interface Slot { id?: number; effect: FishWaterEffects }

// The local rider keeps both effects. Mobile uses one nearby pair for the shark
// or nearest rider, while desktop can show three nearby pairs.
export class FishWaterEffectsPool {
  private readonly slots: Slot[]
  private readonly selected: WaterEffectCandidate[] = []
  private platform = getPlatform()

  constructor() {
    const full = this.platform !== null && this.platform !== 'mobile'
    this.slots = Array.from({ length: full ? 4 : 2 }, () => ({ effect: new FishWaterEffects() }))
  }

  update(dt: number, candidates: readonly WaterEffectCandidate[], camera?: Vector3): void {
    if (this.platform === null) {
      this.platform = getPlatform()
      if (this.platform !== null && this.platform !== 'mobile') {
        // Keep the active local/near slots and their wake history as the budget expands.
        while (this.slots.length < 4) this.slots.push({ effect: new FishWaterEffects() })
      }
    }
    this.selected.length = 0
    let local: WaterEffectCandidate | undefined
    for (const candidate of candidates) {
      if (!candidate.allowed) continue
      if (candidate.local) local = candidate
      else candidate.distance = camera ? Vector3.distanceSquared(camera, getWorldPosition(engine, candidate.root)) : Infinity
    }
    this.bind(this.slots[0], local?.id, local?.root)
    // An in-range shark gets the first place.
    for (let place = 1; place < this.slots.length; place++) {
      let best: WaterEffectCandidate | undefined
      for (const candidate of candidates) {
        if (candidate.local || !candidate.allowed || this.selected.includes(candidate)) continue
        const retained = this.slots.some(slot => slot.id === candidate.id)
        if (candidate.distance >= (retained ? 70 * 70 : 60 * 60)) continue
        if (!best || (candidate.shark && !best.shark)
          || (candidate.shark === best.shark && candidate.distance < best.distance)) best = candidate
      }
      if (!best) break
      this.selected.push(best)
    }
    // Keep existing slot assignments when the nearest swimmers change order.
    for (let i = 1; i < this.slots.length; i++) {
      const slot = this.slots[i]
      if (!this.selected.some(candidate => candidate.id === slot.id)) this.bind(slot)
    }
    for (const candidate of this.selected) {
      if (this.slots.some(slot => slot.id === candidate.id)) continue
      const free = this.slots.find((slot, i) => i > 0 && slot.id === undefined)!
      this.bind(free, candidate.id, candidate.root)
    }
    if (local) this.run(this.slots[0], local, dt, camera)
    for (const candidate of this.selected) {
      const slot = this.slots.find(slot => slot.id === candidate.id)!
      this.run(slot, candidate, dt, camera)
    }
  }

  release(id: number): void {
    const slot = this.slots.find(slot => slot.id === id)
    if (slot) this.bind(slot)
  }

  dispose(): void { for (const slot of this.slots) slot.effect.dispose() }

  private bind(slot: Slot, id?: number, root?: Entity): void {
    if (slot.id === id) return
    slot.id = id
    slot.effect.assign(root)
  }

  private run(slot: Slot, candidate: WaterEffectCandidate, dt: number, camera?: Vector3): void {
    slot.effect.update(dt, candidate.bodyHeight, candidate.fast, candidate.allowed, camera,
      candidate.jumpHeight, candidate.onSplash, candidate.boosting, candidate.mass ?? 1, candidate.mythic)
  }
}
