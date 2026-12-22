import { PLAYER_SKINS } from './config'
import { fishBodyScale, fishWaterHeight, RIDER_BODY_DIMENSIONS } from './fishGeometry'
import { ARENA_TICK_SECONDS, fishJumpHeight } from './fishJump'
import type { FishState } from './messages'

const CONTACT_MARGIN = .02
const MAX_STEP = 1.5
const MAX_RISE = .65

export interface RiderHitbox {
  x: number; y: number; z: number
  forwardX: number; forwardZ: number
  halfWidth: number; halfLength: number; halfHeight: number
  horizontalRadius: number
}

export function riderHitbox(fish: FishState, tick: number): RiderHitbox {
  const scale = fishBodyScale(fish)
  const jump = fish.jumpTick ? fishJumpHeight((tick - fish.jumpTick) * ARENA_TICK_SECONDS) : 0
  const [width, bottom, top, back, front] = RIDER_BODY_DIMENSIONS[fish.skin]
  const centerZ = ((back + front) / 2 - PLAYER_SKINS[fish.skin].seat.z) * scale
  const forwardX = Math.sin(fish.yaw), forwardZ = Math.cos(fish.yaw)
  const halfWidth = width * scale, halfLength = (front - back) * scale / 2
  return {
    x: fish.x + forwardX * centerZ,
    y: fishWaterHeight(fish, scale) + jump + (bottom + top) * scale / 2,
    z: fish.z + forwardZ * centerZ,
    forwardX, forwardZ,
    halfWidth, halfLength,
    halfHeight: (top - bottom) * scale / 2,
    horizontalRadius: Math.hypot(halfWidth, halfLength)
  }
}

interface ContactInterval { enter: number; exit: number }

function clipAxis(interval: ContactInterval, start: number, end: number, reach: number): boolean {
  const travel = end - start
  if (Math.abs(travel) < .000001) return Math.abs(end) <= reach
  const a = (-reach - start) / travel, b = (reach - start) / travel
  interval.enter = Math.max(interval.enter, Math.min(a, b))
  interval.exit = Math.min(interval.exit, Math.max(a, b))
  return interval.enter <= interval.exit
}

// The two yaw-aligned boxes can touch only while their projections overlap
// on the vertical axis and on both horizontal axes of each fish.
function boxesTouch(a: RiderHitbox, b: RiderHitbox, startA = a, startB = b): boolean {
  const interval = { enter: 0, exit: 1 }
  if (!clipAxis(interval, startB.y - startA.y, b.y - a.y, a.halfHeight + b.halfHeight + CONTACT_MARGIN)) return false
  const x = b.x - a.x, z = b.z - a.z
  const startX = startB.x - startA.x, startZ = startB.z - startA.z
  const parallel = Math.abs(a.forwardX * b.forwardX + a.forwardZ * b.forwardZ)
  const perpendicular = Math.abs(a.forwardX * b.forwardZ - a.forwardZ * b.forwardX)
  return clipAxis(interval, startX * a.forwardX + startZ * a.forwardZ, x * a.forwardX + z * a.forwardZ,
    a.halfLength + parallel * b.halfLength + perpendicular * b.halfWidth + CONTACT_MARGIN)
    && clipAxis(interval, startX * a.forwardZ - startZ * a.forwardX, x * a.forwardZ - z * a.forwardX,
      a.halfWidth + parallel * b.halfWidth + perpendicular * b.halfLength + CONTACT_MARGIN)
    && clipAxis(interval, startX * b.forwardX + startZ * b.forwardZ, x * b.forwardX + z * b.forwardZ,
      b.halfLength + parallel * a.halfLength + perpendicular * a.halfWidth + CONTACT_MARGIN)
    && clipAxis(interval, startX * b.forwardZ - startZ * b.forwardX, x * b.forwardZ - z * b.forwardX,
      b.halfWidth + parallel * a.halfWidth + perpendicular * a.halfLength + CONTACT_MARGIN)
}

function continuousStep(current: RiderHitbox, previous: RiderHitbox): boolean {
  return (current.x - previous.x) ** 2 + (current.z - previous.z) ** 2 <= MAX_STEP ** 2
    && Math.abs(current.y - previous.y) <= MAX_RISE
    // A sweep uses the current heading. Skip it across an abrupt turn.
    && current.forwardX * previous.forwardX + current.forwardZ * previous.forwardZ >= Math.SQRT1_2
}

export function riderHitboxesTouch(a: RiderHitbox, b: RiderHitbox, previousA?: RiderHitbox, previousB?: RiderHitbox): boolean {
  const distanceSquared = (b.x - a.x) ** 2 + (b.z - a.z) ** 2
  const reach = a.horizontalRadius + b.horizontalRadius + Math.SQRT2 * CONTACT_MARGIN
  if (distanceSquared <= reach ** 2 && boxesTouch(a, b)) return true

  if (distanceSquared > (reach + 2 * MAX_STEP) ** 2 || !previousA || !previousB
    || !continuousStep(a, previousA) || !continuousStep(b, previousB)) return false

  // A fast pass can cross between updates, even when neither end pose overlaps.
  return boxesTouch(a, b, previousA, previousB)
}
