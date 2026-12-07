import { LAGOON_CENTER_X, LAGOON_CENTER_Z } from '../shared/lagoon'
import type { FishState } from '../shared/messages'
import { DANGER_ZONE, OceanZoneTrigger, SAFE_ZONE, type ZonePoint } from '../shared/oceanZones'
import { state } from '../ui/OceanZoneHud'

/** Local display only; server-side cached zones decide whether a player can be eaten. */
export class OceanZoneClient {
  private trigger?: OceanZoneTrigger
  private fishId?: number
  private elapsed = .1

  update(dt: number, mine: FishState | undefined, point: ZonePoint | undefined, visible: boolean): void {
    state.visible = visible && !!mine
    if (!mine) { this.trigger = undefined; this.fishId = undefined; return }
    if (mine.id !== this.fishId) {
      this.fishId = mine.id; this.elapsed = .1
      this.trigger = new OceanZoneTrigger(LAGOON_CENTER_X, LAGOON_CENTER_Z)
    }
    this.elapsed += dt
    if (this.elapsed < .1) return
    this.elapsed %= .1
    const transition = this.trigger!.update(point ?? mine)
    if (!transition) return
    const zone = transition.current
    state.title = zone === SAFE_ZONE ? '<b>SAFE ZONE</b>' : zone === DANGER_ZONE ? '<b>DANGER ZONE</b>' : '<b>OCEAN LIMIT</b>'
    state.color = zone === SAFE_ZONE ? { r: .10, g: .39, b: .18, a: 1 } : { r: .65, g: .12, b: .06, a: 1 }
  }
}
