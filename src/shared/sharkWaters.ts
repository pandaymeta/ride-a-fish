import { clamp } from './config'
import { constrainToLagoon, LAGOON_CENTER_X, LAGOON_CENTER_Z, LAGOON_RADIUS } from './lagoon'
import { OCEAN_AREAS } from './oceanAreas'

// Enough room for the current hammerhead's head, fins and tail, not just its centre.
export const SHARK_WATER_MARGIN = 5

export function sharkRoamRadius(): number {
  return Math.min(LAGOON_RADIUS, OCEAN_AREAS[1].outerRadius)
}

export function sharkInnerRadius(margin = 0): number {
  return OCEAN_AREAS[0].outerRadius + Math.max(0, margin)
}

export function withinSharkBoundary(point: { x: number; z: number }, margin = 0): boolean {
  const radius = Math.max(0, sharkRoamRadius() - margin)
  const inner = sharkInnerRadius(margin)
  const dx = point.x - LAGOON_CENTER_X, dz = point.z - LAGOON_CENTER_Z
  const squared = dx * dx + dz * dz
  return squared > inner * inner && squared <= radius * radius
}

export function constrainSharkToWater(point: { x: number; z: number }, margin = SHARK_WATER_MARGIN): void {
  const clearance = Math.max(SHARK_WATER_MARGIN, margin)
  constrainToLagoon(point, clearance, clearance, sharkRoamRadius())
  const dx = point.x - LAGOON_CENTER_X, dz = point.z - LAGOON_CENTER_Z
  const squared = dx * dx + dz * dz, inner = sharkInnerRadius(clearance)
  if (squared >= inner * inner) return
  if (squared < .000001) {
    point.x = LAGOON_CENTER_X + inner; point.z = LAGOON_CENTER_Z
  } else {
    const scale = inner / Math.sqrt(squared)
    point.x = LAGOON_CENTER_X + dx * scale; point.z = LAGOON_CENTER_Z + dz * scale
  }
}

interface Point { x: number; z: number }

// One analytic circle test and a short arc waypoint avoid cutting through Safe Zone.
// Keep the selected side until the direct segment is clear, avoiding navigation searches.
export function routeWithinSharkWaters(from: Point, target: Point, side = 0): Point {
  const x = from.x - LAGOON_CENTER_X, z = from.z - LAGOON_CENTER_Z
  const dx = target.x - from.x, dz = target.z - from.z, length = dx * dx + dz * dz
  if (length < .000001) return target
  const t = Math.max(0, Math.min(1, -(x * dx + z * dz) / length))
  const nearX = x + dx * t, nearZ = z + dz * t
  const inner = sharkInnerRadius(SHARK_WATER_MARGIN)
  if (nearX * nearX + nearZ * nearZ >= inner * inner) return target
  const start = Math.atan2(z, x)
  const end = Math.atan2(target.z - LAGOON_CENTER_Z, target.x - LAGOON_CENTER_X)
  const delta = Math.atan2(Math.sin(end - start), Math.cos(end - start))
  const direction = side || (delta >= 0 ? 1 : -1)
  const angle = start + direction * .2
  const radius = Math.min(sharkRoamRadius() - SHARK_WATER_MARGIN, inner + 2)
  return { x: LAGOON_CENTER_X + Math.cos(angle) * radius, z: LAGOON_CENTER_Z + Math.sin(angle) * radius }
}

export const MYTHIC_TURN_RATE = 3.2
const LOOK_AHEAD = 11

// Steer along the two edges of the Danger Zone before hitting them. Keep
// the current turn direction when the escape route points straight at a wall.
export function openHeading(fish: { x: number; z: number; yaw: number }, desired: number): number {
  const x = fish.x - LAGOON_CENTER_X, z = fish.z - LAGOON_CENTER_Z
  const radius = Math.hypot(x, z)
  const outward = Math.atan2(x, z)
  const radial = Math.cos(desired - outward)
  const inner = sharkInnerRadius(SHARK_WATER_MARGIN)
  const outer = sharkRoamRadius() - SHARK_WATER_MARGIN
  const allowed = clamp(radial, Math.max(-1, (inner + 2 - radius) / LOOK_AHEAD),
    Math.min(1, (outer - 2 - radius) / LOOK_AHEAD))
  if (allowed === radial) return desired
  const side = Math.sin(desired - outward)
  const turn = Math.abs(side) < .3 ? Math.sin(fish.yaw - outward) : side
  return outward + (turn < 0 ? -1 : 1) * Math.acos(allowed)
}
