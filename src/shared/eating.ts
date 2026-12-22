import { clamp, eatRadius, fishScale, PLAYER_SKINS, SPECIES } from './config'
import { fishBodyScale, RIDER_BODY_DIMENSIONS } from './fishGeometry'
import { withinSharkBoundary } from './sharkWaters'
import { ContactFish, mythicBodyContact, sharkBodyContact } from './fishContactGeometry'
import { isShark } from './shark'
import type { FishState } from './messages'

const PREY_RADIUS_FACTOR = 0.4
// The static NPC models share a normalized length. Fit their body from
// behind the gills to the head, tapering off before the tail fin.
const NPC_BODY_BACK = -0.27
const NPC_BODY_FRONT = 0.48
const NPC_BODY_HALF_WIDTH = 0.19
// Wild Mythics use roaming contact geometry, outside this stationary-fish check.
const MAX_STATIC_NPC_MODEL_SCALE = Math.max(...SPECIES.filter(fish => fish.rarity !== 'Mythic').map(fish => fish.modelScale))

export function foodEatRadius(mass: number): number { return eatRadius(mass) + 0.25 }
export function fishEatRadius(eaterMass: number, preyMass: number): number {
  return eatRadius(eaterMass) + eatRadius(preyMass) * PREY_RADIUS_FACTOR
}
export function distanceSquared(x: number, z: number, otherX: number, otherZ: number): number {
  const dx = x - otherX, dz = z - otherZ
  return dx * dx + dz * dz
}

interface StaticNpcCatch {
  x: number; z: number; yaw: number; forwardX: number; forwardZ: number
  start: number; end: number; halfWidth: number; maxReach: number
}

// Measure from the rider's body centerline. The end caps reach the fitted
// front and rear of the fitted body, while the sides stay within its width.
export function staticNpcCatch(rider: FishState): StaticNpcCatch {
  const scale = fishBodyScale(rider)
  const [width, , , back, front] = RIDER_BODY_DIMENSIONS[rider.skin]
  const seatZ = PLAYER_SKINS[rider.skin].seat.z
  const halfWidth = width * scale
  const start = (back - seatZ) * scale + halfWidth
  const end = (front - seatZ) * scale - halfWidth
  // Only smaller prey reach this check. Put the cheap rejection before
  // measuring their individual reach or projecting onto the centerline.
  const maxPreyExtent = NPC_BODY_FRONT * MAX_STATIC_NPC_MODEL_SCALE * fishScale(rider.mass)
  const maxReach = Math.max(Math.abs(start), Math.abs(end)) + halfWidth + maxPreyExtent
  return { x: rider.x, z: rider.z, yaw: rider.yaw, forwardX: Math.sin(rider.yaw), forwardZ: Math.cos(rider.yaw),
    start, end, halfWidth, maxReach }
}

function distanceToCenterlineSquared(along: number, across: number, start: number, end: number): number {
  const beyondEnd = along - clamp(along, start, end)
  return across * across + beyondEnd * beyondEnd
}

export function staticNpcInCatchRange(body: StaticNpcCatch, prey: FishState, padding = 0): boolean {
  const x = prey.x - body.x, z = prey.z - body.z
  const maxReach = body.maxReach + padding
  if (x * x + z * z > maxReach * maxReach) return false
  const along = x * body.forwardX + z * body.forwardZ
  const across = x * body.forwardZ - z * body.forwardX
  const scale = fishBodyScale(prey)
  const start = (NPC_BODY_BACK + NPC_BODY_HALF_WIDTH) * scale
  const end = (NPC_BODY_FRONT - NPC_BODY_HALF_WIDTH) * scale
  const reach = body.halfWidth + NPC_BODY_HALF_WIDTH * scale + padding
  const reachSquared = reach * reach
  const turn = prey.yaw - body.yaw
  const parallel = Math.cos(turn), perpendicular = Math.sin(turn)

  // If the centerlines cross, their closest points can be inside both
  // segments. Otherwise the minimum distance uses one of the four ends.
  if (Math.abs(perpendicular) > 1e-6) {
    const crossing = -across / perpendicular
    const crossingAlong = along + crossing * parallel
    if (crossing >= start && crossing <= end && crossingAlong >= body.start && crossingAlong <= body.end) return true
  }
  if (distanceToCenterlineSquared(along + start * parallel, across + start * perpendicular, body.start, body.end) <= reachSquared
    || distanceToCenterlineSquared(along + end * parallel, across + end * perpendicular, body.start, body.end) <= reachSquared) return true

  // Express the rider's two ends in the NPC's frame for the other two checks.
  const riderAlong = -along * parallel - across * perpendicular
  const riderAcross = along * perpendicular - across * parallel
  return distanceToCenterlineSquared(riderAlong + body.start * parallel, riderAcross - body.start * perpendicular, start, end) <= reachSquared
    || distanceToCenterlineSquared(riderAlong + body.end * parallel, riderAcross - body.end * perpendicular, start, end) <= reachSquared
}

export function fishInEatingContact(eater: ContactFish, prey: ContactFish): boolean {
  if (isShark(eater)) return sharkBodyContact(eater, prey)
  const reach = fishEatRadius(eater.mass, prey.mass)
  return distanceSquared(eater.x, eater.z, prey.x, prey.z) <= reach * reach
}

// The long Marlin and double-scale Hammerhead can touch a mount before
// their pivots enter the standard pickup radius. Use the same body shapes
// as their attacks for those contacts, without widening ordinary catches.
export function roamingCatchContact(rider: ContactFish, prey: ContactFish, tick: number): boolean {
  if (fishInEatingContact(rider, prey)) return true
  if (!withinSharkBoundary(rider)) return false
  // The trailing fin can graze a pursuing rider without a body overlap.
  if (!isShark(prey)) return mythicBodyContact(prey, rider, tick, false)
  const reach = .7 * fishBodyScale(prey) + .9 * fishBodyScale(rider)
  return distanceSquared(rider.x, rider.z, prey.x, prey.z) <= reach * reach && sharkBodyContact(prey, rider)
}
