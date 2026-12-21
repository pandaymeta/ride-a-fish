import { BOOST_MAX_MULTIPLIER, SPEED } from './swimSpeed'

// The grant sample has exactly one player-hunting NPC; other species stay collectible-only.
export const SHARK_SPECIES = 4
export const SHARK_RULES = {
  startValue: 100_000, maxValue: 1_000_000, respawnMultiplier: 2, respawnSeconds: 5 * 60,
  swimHeight: 0.6, bodyScale: 2, spawnProtection: 5, detectionRange: 31.25, loseRange: 46.875,
  roamSpeed: 3.75, chaseSpeed: 6.25, fleeSpeed: SPEED * BOOST_MAX_MULTIPLIER,
  wanderRadius: 46.875, fleeDistance: 15.625, thinkInterval: 0.1,
  turnSpeed: 3.8, edgeMargin: 3.1, standOffScale: 0.346154
} as const

export function isShark(fish: { owner: string; species: number }): boolean {
  return !fish.owner && fish.species === SHARK_SPECIES
}
