import { clamp, PLAYER_SKINS } from './config'
import { fishBodyScale, fishWaterHeight } from './fishGeometry'
import { ARENA_TICK_SECONDS, fishJumpHeight } from './fishJump'
import type { FishState } from './messages'

// Half-width, bottom, top, back and front of each rideable fish's main body in
// model metres, in PLAYER_SKINS order. +Z points toward the nose.
const RIDER_BODY_DIMENSIONS = [
  [.180, -.300, .250, -.290, .500],
  [.163, -.290, .300, -.270, .500],
  [.142, -.230, .205, -.260, .500],
  [.149, -.220, .250, -.115, .478],
  [.184, -.280, .191, -.302, .480],
  [.099, -.229, .094, -.342, .210],
  [.139, -.224, .216, -.232, .460]
] as const

const CONTACT_MARGIN = .02
const MAX_STEP = 1.5
const MAX_RISE = .65

export interface RiderDistancePose {
  x: number; y: number; z: number
  forwardX: number; forwardZ: number
  halfLength: number; radius: number; halfHeight: number
}

export function riderDistancePose(fish: FishState, tick: number): RiderDistancePose {
  const scale = fishBodyScale(fish)
  const jump = fish.jumpTick ? fishJumpHeight((tick - fish.jumpTick) * ARENA_TICK_SECONDS) : 0
  const [width, bottom, top, back, front] = RIDER_BODY_DIMENSIONS[fish.skin]
  const centerZ = ((back + front) / 2 - PLAYER_SKINS[fish.skin].seat.z) * scale
  const forwardX = Math.sin(fish.yaw), forwardZ = Math.cos(fish.yaw)
  return {
    x: fish.x + forwardX * centerZ,
    y: fishWaterHeight(fish, scale) + jump + (bottom + top) * scale / 2,
    z: fish.z + forwardZ * centerZ,
    forwardX, forwardZ,
    halfLength: Math.max(0, (front - back) / 2 - width) * scale,
    radius: width * scale,
    halfHeight: (top - bottom) * scale / 2
  }
}

function distanceToLineSquared(x: number, z: number, body: RiderDistancePose): number {
  const along = clamp(x * body.forwardX + z * body.forwardZ, -body.halfLength, body.halfLength)
  return (x - along * body.forwardX) ** 2 + (z - along * body.forwardZ) ** 2
}

function withinRiderDistance(a: RiderDistancePose, b: RiderDistancePose, x: number, y: number, z: number, radius: number): boolean {
  const reach = a.halfLength + b.halfLength + radius
  if (x * x + z * z > reach * reach || Math.abs(y) > a.halfHeight + b.halfHeight + CONTACT_MARGIN) return false

  // Crossing centerlines have zero distance. Otherwise the nearest points
  // include an endpoint of one line; compare its squared distance to the other.
  const cross = a.forwardX * b.forwardZ - a.forwardZ * b.forwardX
  if (Math.abs(cross) > .000001
    && Math.abs(x * b.forwardZ - z * b.forwardX) <= a.halfLength * Math.abs(cross)
    && Math.abs(x * a.forwardZ - z * a.forwardX) <= b.halfLength * Math.abs(cross)) return true

  const ax = a.halfLength * a.forwardX, az = a.halfLength * a.forwardZ
  const bx = b.halfLength * b.forwardX, bz = b.halfLength * b.forwardZ
  const radiusSquared = radius * radius
  return distanceToLineSquared(x + bx, z + bz, a) <= radiusSquared
    || distanceToLineSquared(x - bx, z - bz, a) <= radiusSquared
    || distanceToLineSquared(ax - x, az - z, b) <= radiusSquared
    || distanceToLineSquared(-ax - x, -az - z, b) <= radiusSquared
}

function continuousStep(current: RiderDistancePose, previous: RiderDistancePose): boolean {
  return (current.x - previous.x) ** 2 + (current.z - previous.z) ** 2 <= MAX_STEP ** 2
    && Math.abs(current.y - previous.y) <= MAX_RISE
    && current.forwardX * previous.forwardX + current.forwardZ * previous.forwardZ >= Math.SQRT1_2
}

export function riderBodiesWithinDistance(a: RiderDistancePose, b: RiderDistancePose,
  previousA?: RiderDistancePose, previousB?: RiderDistancePose): boolean {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z
  const radius = a.radius + b.radius + CONTACT_MARGIN
  if (withinRiderDistance(a, b, x, y, z, radius)) return true

  const reach = a.halfLength + b.halfLength + radius + 2 * MAX_STEP
  if (x * x + z * z > reach * reach || !previousA || !previousB
    || !continuousStep(a, previousA) || !continuousStep(b, previousB)) return false

  // A boosted rider can cross between updates. Check the closest approach on the
  // straight path between the two observed positions, with the current headings.
  const startX = previousB.x - previousA.x, startZ = previousB.z - previousA.z
  const travelX = x - startX, travelZ = z - startZ
  const travelSquared = travelX * travelX + travelZ * travelZ
  if (travelSquared < .000001) return false
  const t = clamp(-(startX * travelX + startZ * travelZ) / travelSquared, 0, 1)
  if (t >= 1) return false
  const startY = previousB.y - previousA.y
  return withinRiderDistance(a, b, startX + travelX * t, startY + (y - startY) * t, startZ + travelZ * t, radius)
}
