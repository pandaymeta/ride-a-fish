import { LAGOON_CENTER_X, LAGOON_CENTER_Z } from './lagoon'
import { oceanAreaIndexSquared } from './oceanAreas'

export const AREA_FOOD_COUNTS = [20, 76] as const
export const AREA_FOOD_GROWTH = [1, 5] as const
// Safe Zone, Danger Zone. Each count applies separately to boosts and shields.
export const AREA_POWERUPS_PER_KIND = [2, 8] as const

export function areaAtPoint(point: { x: number; z: number }): number {
  const dx = point.x - LAGOON_CENTER_X, dz = point.z - LAGOON_CENTER_Z
  return oceanAreaIndexSquared(dx * dx + dz * dz)
}

export function foodGrowthAt(point: { x: number; z: number }): number {
  return AREA_FOOD_GROWTH[areaAtPoint(point) as 0 | 1] ?? 1
}

export function npcRespawnSeconds(rarity: string, area: number): number {
  if (rarity === 'Common') return 8
  if (rarity === 'Uncommon') return area === 0 ? 12 : 10
  return area === 0 ? 45 : 20
}
