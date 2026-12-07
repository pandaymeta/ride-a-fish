import { formatGameNumber } from './formatNumber'

// Entry requirements are fish size, never coins. Radii are outer edges in metres.
export const OCEAN_AREAS = [
  { name: 'Safe Zone', requiredSize: 0, outerRadius: 62.69560761314979, color: { r: .3, g: .9, b: .45, a: 1 } },
  { name: 'Danger Zone', requiredSize: 100, outerRadius: 160, color: { r: 1, g: .3, b: .18, a: 1 } }
]
export const GRANT_STOCKED_AREAS = 2

export function unlockedAreaIndex(size: number): number {
  let index = 0
  for (let i = 1; i < OCEAN_AREAS.length; i++) if (Number.isFinite(size) && size >= OCEAN_AREAS[i].requiredSize) index = i
  return index
}

export function unlockedOceanRadius(size: number): number { return OCEAN_AREAS[unlockedAreaIndex(size)].outerRadius }
export function stockedOceanRadius(): number { return OCEAN_AREAS[GRANT_STOCKED_AREAS - 1].outerRadius }
export function oceanAreaIndex(distance: number): number {
  return oceanAreaIndexSquared(distance * distance)
}
export function oceanAreaIndexSquared(squaredDistance: number): number {
  const index = OCEAN_AREAS.findIndex(area => squaredDistance <= area.outerRadius * area.outerRadius)
  return index < 0 ? OCEAN_AREAS.length - 1 : index
}
export function formatSize(size: number): string { return formatGameNumber(size) }

// Clamp a rider's centre on the server too; touching a locked gate never ends a ride.
export function constrainToUnlockedOcean(point: { x: number; z: number }, size: number,
  centerX: number, centerZ: number, margin = 0): void {
  const dx = point.x - centerX, dz = point.z - centerZ
  const radius = Math.max(0, unlockedOceanRadius(size) - margin)
  const distance = Math.hypot(dx, dz)
  if (distance <= radius) return
  point.x = centerX + dx / distance * radius
  point.z = centerZ + dz / distance * radius
}
