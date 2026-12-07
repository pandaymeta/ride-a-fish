import { OCEAN_AREAS } from './oceanAreas'

export const OUTSIDE_ZONE = -1
export const SAFE_ZONE = 0
export const DANGER_ZONE = 1
export type OceanZone = typeof OUTSIDE_ZONE | typeof SAFE_ZONE | typeof DANGER_ZONE
export interface ZonePoint { x: number; z: number }
export interface ZoneTransition { previous: OceanZone | undefined; current: OceanZone }

// Horizontal circles match the movement gates, including while jumping or diving.
export function oceanZoneAt(point: ZonePoint, centerX: number, centerZ: number): OceanZone {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) return OUTSIDE_ZONE
  const dx = point.x - centerX, dz = point.z - centerZ, squared = dx * dx + dz * dz
  const safe = OCEAN_AREAS[SAFE_ZONE].outerRadius, outer = OCEAN_AREAS[DANGER_ZONE].outerRadius
  if (squared <= safe * safe) return SAFE_ZONE
  return squared <= outer * outer ? DANGER_ZONE : OUTSIDE_ZONE
}

/** One cached check per moving player; emits only transitions, with no physics volumes. */
export class OceanZoneTrigger {
  private x = NaN
  private z = NaN
  private currentZone?: OceanZone
  constructor(private readonly centerX: number, private readonly centerZ: number) {}
  get zone(): OceanZone | undefined { return this.currentZone }

  update(point: ZonePoint): ZoneTransition | undefined {
    if (point.x === this.x && point.z === this.z) return
    this.x = point.x; this.z = point.z
    const current = oceanZoneAt(point, this.centerX, this.centerZ)
    if (current === this.currentZone) return
    const previous = this.currentZone
    this.currentZone = current
    return { previous, current }
  }
}
