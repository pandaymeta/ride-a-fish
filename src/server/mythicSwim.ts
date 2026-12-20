import { SPEED, clamp } from '../shared/config'
import { distanceSquared } from '../shared/eating'
import type { FishState } from '../shared/messages'
import { BOOST_MAX_MULTIPLIER } from '../shared/powerups'
import { SHARK_RULES } from '../shared/shark'
import { constrainSharkToWater, SHARK_WATER_MARGIN, MYTHIC_TURN_RATE, openHeading, withinSharkBoundary } from '../shared/sharkWaters'

export const MYTHIC_ESCAPE_SPEED = SPEED * BOOST_MAX_MULTIPLIER
const CRUISE_SPEED = SPEED * .45

export function swimMythic(dt: number, now: number, fish: FishState,
  mounts: Iterable<FishState & { tracking: boolean }>): void {
  let nearest: FishState | undefined
  // Use the same detection and release distances as the Hammerhead.
  let rangeSquared = (fish.motion === 2 ? SHARK_RULES.loseRange : SHARK_RULES.detectionRange) ** 2
  for (const rider of mounts) {
    if (rider.boardState !== 2 || !rider.tracking) continue
    const d = distanceSquared(fish.x, fish.z, rider.x, rider.z)
    if (d > rangeSquared || !withinSharkBoundary(rider)) continue
    nearest = rider
    rangeSquared = d
  }
  // Every rider is a threat, regardless of size. A finite turning circle lets
  // a rider intercept the fish by anticipating its path around the lagoon.
  fish.motion = nearest ? 2 : 0
  const desired = nearest ? Math.atan2(fish.x - nearest.x, fish.z - nearest.z)
    : fish.yaw + Math.sin(now * .6 + fish.id) * dt * .45
  const heading = openHeading(fish, desired)
  const turn = heading - fish.yaw
  fish.yaw += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -MYTHIC_TURN_RATE * dt, MYTHIC_TURN_RATE * dt)
  const travel = (nearest ? MYTHIC_ESCAPE_SPEED : CRUISE_SPEED) * dt
  const x = fish.x, z = fish.z
  fish.x = x + Math.sin(fish.yaw) * travel
  fish.z = z + Math.cos(fish.yaw) * travel
  // A fresh spawn may face the edge with too little room for the normal
  // turning circle. Take the open route immediately to avoid stalling.
  if (!withinSharkBoundary(fish, SHARK_WATER_MARGIN)) {
    fish.yaw = heading
    fish.x = x + Math.sin(heading) * travel
    fish.z = z + Math.cos(heading) * travel
  }
  constrainSharkToWater(fish)
}
