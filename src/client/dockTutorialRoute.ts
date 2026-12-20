import { BOARDING_SPOTS } from '../shared/boarding'
import { DOCK_RANGE, nearestDockLanding } from '../shared/dockSurfaces'
import { constrainOutsideLobbyIsland, LOBBY_ISLAND } from '../shared/lobbyIsland'
import { insideSandCollision, segmentCrossesSand } from '../shared/sandCollision'
import type { TutorialPoint } from '../shared/tutorialTargets'

const SHORE_WAYPOINTS = 12
const TRAIL_CLEARANCE = .5
export const DOCK_APPROACH_STOP = .7

export function dockRouteStartClearance(from: TutorialPoint, riderRadius: number): number {
  const clearance = riderRadius + TRAIL_CLEARANCE
  // A rider hugging the shoreline may need to move away from it first.
  return insideSandCollision(from.x, from.z, clearance) ? riderRadius - .15 : clearance
}

export function findDockTutorialRoute(from: TutorialPoint, riderRadius: number): TutorialPoint[] {
  const clearance = riderRadius + TRAIL_CLEARANCE
  const startClearance = dockRouteStartClearance(from, riderRadius)
  const approaches = BOARDING_SPOTS.filter(spot =>
    !insideSandCollision(spot.x, spot.z, clearance) && nearestDockLanding(spot, DOCK_RANGE - DOCK_APPROACH_STOP))
  if (!approaches.length) return []

  // A point on the deck itself can be on dry land. Guide the rider to water
  // within range of an actual landing.
  let direct: TutorialPoint | undefined, directDistance = Infinity
  for (const spot of approaches) {
    const distance = Math.hypot(from.x - spot.x, from.z - spot.z)
    if (distance >= directDistance || segmentCrossesSand(from, spot, startClearance)) continue
    direct = spot
    directDistance = distance
  }
  if (direct) return [direct]

  const island = LOBBY_ISLAND
  const shoreline = Array.from({ length: SHORE_WAYPOINTS }, (_, i) => {
    const angle = i * Math.PI * 2 / SHORE_WAYPOINTS
    const point = {
      x: island.x + Math.cos(angle) * island.shoreRadiusX * .1,
      z: island.z + Math.sin(angle) * island.shoreRadiusZ * .1
    }
    constrainOutsideLobbyIsland(point, clearance + 3)
    return point
  })
  const points = [...shoreline, ...approaches]
  const distances = points.map((point, i) => i >= SHORE_WAYPOINTS || segmentCrossesSand(from, point, startClearance)
    ? Infinity : Math.hypot(point.x - from.x, point.z - from.z))
  const previous = points.map(() => -1)
  const settled = points.map(() => false)

  // Compare both sides of the island. Every link uses the same shoreline
  // collision check as the fish.
  for (;;) {
    let next = -1, bestDistance = Infinity
    for (let i = 0; i < points.length; i++) {
      if (!settled[i] && distances[i] < bestDistance) { next = i; bestDistance = distances[i] }
    }
    if (next === -1) return []
    if (next >= SHORE_WAYPOINTS) {
      const path: TutorialPoint[] = []
      for (let i = next; i !== -1; i = previous[i]) path.push(points[i])
      return path.reverse()
    }

    settled[next] = true
    const start = points[next]
    points.forEach((end, i) => {
      if (settled[i]) return
      const distance = bestDistance + Math.hypot(end.x - start.x, end.z - start.z)
      if (distance >= distances[i] || segmentCrossesSand(start, end, clearance)) return
      distances[i] = distance
      previous[i] = next
    })
  }
}
