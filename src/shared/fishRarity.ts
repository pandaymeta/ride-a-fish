import type { Color3 } from '@dcl/sdk/math'
import type { SPECIES } from './config'
import { formatGameNumber } from './formatNumber'
import { SHARK_RULES } from './shark'

type FishRarity = typeof SPECIES[number]['rarity']

// Inclusive sizes in both zones. The smallest Secret respawn doubles a size-1 mount.
export const NPC_SIZE_RANGES: Record<FishRarity, readonly [number, number]> = {
  Common: [2, 10],
  Uncommon: [11, 50],
  Rare: [51, 300],
  Epic: [301, 1_000],
  Legendary: [1_001, 10_000],
  Mythic: [10_001, 100_000],
  Secret: [SHARK_RULES.respawnMultiplier, SHARK_RULES.maxValue]
}

const MYTHIC_COIN_MULTIPLIER = 10

export function npcCatchCoins(rarity: FishRarity, mass: number): number {
  return rarity === 'Mythic' ? mass * MYTHIC_COIN_MULTIPLIER : mass
}

// Show exact sizes when a single point decides a catch, including a respawned shark.
export function formatNpcSize(_rarity: FishRarity, mass: number): string {
  return formatGameNumber(mass)
}

// Keep world rarity labels and discovery notices on the same palette.
export const RARITY_COLORS: Record<FishRarity, Color3> = {
  Common: { r: .86, g: .9, b: .95 },
  Uncommon: { r: .4, g: .95, b: .52 },
  Rare: { r: .3, g: .65, b: 1 },
  Epic: { r: .79, g: .43, b: 1 },
  Legendary: { r: 1, g: .76, b: .2 },
  Mythic: { r: 1, g: .42, b: .91 },
  Secret: { r: 1, g: .35, b: .48 }
}

// Darker shades keep labels readable on the shop and Index parchment.
export const RARITY_TEXT_COLORS = {
  Common: { r: .28, g: .29, b: .32, a: 1 },
  Uncommon: { r: .10, g: .31, b: .165, a: 1 },
  Rare: { r: .11, g: .28, b: .49, a: 1 },
  Epic: { r: .39, g: .208, b: .522, a: 1 },
  Legendary: { r: .41, g: .25, b: .06, a: 1 },
  Mythic: { r: .51, g: .15, b: .365, a: 1 },
  Secret: { r: .49, g: .15, b: .22, a: 1 }
} satisfies Record<FishRarity, Color3 & { a: number }>
