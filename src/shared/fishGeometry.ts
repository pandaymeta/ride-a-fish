import { ARENA_MAX_PLAYER_Y, fishScale, OCEAN_FLOOR_Y, PLAYER_SKINS, SEA_Y, SPECIES } from './config'
import { isShark, SHARK_RULES } from './shark'
import { FISH_JUMP_HEIGHT } from './fishJump'
import type { FishState } from './messages'

// Half-width, bottom, top, back and front of the body in model metres,
// in PLAYER_SKINS order. +Z points toward the nose.
export const RIDER_BODY_DIMENSIONS = [
  [.180, -.300, .250, -.290, .500],
  [.163, -.290, .300, -.270, .500],
  [.142, -.230, .205, -.260, .500],
  [.149, -.220, .250, -.115, .478],
  [.184, -.280, .191, -.302, .480],
  [.099, -.229, .094, -.342, .210],
  [.139, -.224, .216, -.232, .460]
] as const

export function fishBodyScale(fish: Pick<FishState, 'owner' | 'species' | 'mass' | 'skin'>): number {
  const modelScale = fish.owner ? PLAYER_SKINS[fish.skin].modelScale : SPECIES[fish.species].modelScale
  return fishScale(fish.mass) * modelScale * (isShark(fish) ? SHARK_RULES.bodyScale : 1)
}

export function riderShoreRadius(scale: number): number {
  // Allow noses and tails past the ring and shoreline. Use a common half-width
  // rounded up from the widest mount, with room for the rider to lean in turns.
  return Math.max(0.9, scale * 0.2 + 0.1)
}

export function fishWaterHeight(fish: Pick<FishState, 'owner' | 'species' | 'mass' | 'skin'>, scale = fishBodyScale(fish)): number {
  const model = fish.owner ? PLAYER_SKINS[fish.skin] : SPECIES[fish.species]
  const bodyHeight = model.height * scale
  // Account for the midpoint of the water surface's 0.10 m swell on collectible fish.
  const swellOffset = fish.owner || isShark(fish) ? 0 : 0.05
  return Math.max(SEA_Y + swellOffset + bodyHeight * model.waterlineOffset, OCEAN_FLOOR_Y + 0.03 + bodyHeight * 0.5)
}

export const RIDER_HIP_HEIGHT = 0.155

export function riderSeatOffsetY(skin: number, scale: number): number {
  const seat = PLAYER_SKINS[skin].seat
  return seat.y * scale + seat.hipClearance - RIDER_HIP_HEIGHT
}

export function fishSeatY(fish: Pick<FishState, 'owner' | 'species' | 'mass' | 'skin'>): number {
  const scale = fishBodyScale(fish)
  return fishWaterHeight(fish, scale) + riderSeatOffsetY(fish.skin, scale)
}

// Growing fish lift their rider above the old fixed cutoff. Both server observation
// and client pickup/remote-rider tracking use the same size-aware envelope.
export function fishMaxRiderY(fish: Pick<FishState, 'owner' | 'species' | 'mass' | 'skin'>): number {
  return Math.max(ARENA_MAX_PLAYER_Y, fishSeatY(fish) + FISH_JUMP_HEIGHT + 1.5)
}
