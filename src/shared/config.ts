import { LAGOON_BOUNDS } from './lagoon'
import { FISH_JUMP_HEIGHT } from './fishJump'
import { FISH_MODELS, kofteFish } from './fishAssets'
import { insideLobbyIsland, lobbySurfaceY } from './lobbyIsland'
import { SHARK_RULES } from './shark'
import { formatGameNumber } from './formatNumber'
import { AREA_FOOD_COUNTS } from './areaBalance'

export const WORLD_NAME = 'entenium.dcl.eth'
// Stephy's chase event. Set to an empty string to disable the crown.
export const CHASE_TARGET_ADDRESS = '0xddf0e06b3b52eb6d081c5e76be6d9879fe8d6a1b'
export { SPEED } from './swimSpeed'
export const ENTRY_SHIELD = 10
export const FOOD_COUNT = AREA_FOOD_COUNTS.reduce((sum, count) => sum + count, 0)
// Visible waterline shared by the fish and water effects.
export const SEA_Y = 7.05
export const OCEAN_FLOOR_Y = 0.35
export const STAGE = { minX: 71, maxX: 121, minZ: 74.125, maxZ: 117.875, top: 10.1 }
export const ARENA_MAX_PLAYER_Y = SEA_Y + 3.5 + FISH_JUMP_HEIGHT

export function setStageHeight(top: number): void {
  STAGE.top = top
}
export const LOBBY = { x: 96, y: STAGE.top + 0.15, z: 101.5 }
export const LOBBY_LOOK_AT = { x: 96, y: SEA_Y, z: 80 }
export const SEA = LAGOON_BOUNDS
export const ENTRY_POINTS = [
  { x: 57.6, z: 128 }, { x: 134.4, z: 128 }, { x: 57.6, z: 48 }, { x: 134.4, z: 48 }
]

// Save IDs are array indices. Keep 0–4 stable, including the retired slot at 3.
// Slot 3 stays reserved for the ride. NPC slots define the population, independently of the catchable species list.
export const SPECIES = [
  // Slots 44 and 45 add a Common and an Uncommon near the island. Slots 46–61 use the Danger Zone pool.
  { id: 'lime-fish', name: 'Blue Tang', rarity: 'Common', bookSlot: 0, slots: [0, 1, 2, 34, 41, 42, 43, 44,
      46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61],
    ...FISH_MODELS.common, hint: 'Grow larger than a Blue Tang to collect it.' },
  { id: 'pufferfish', name: 'Reef Angelfish', rarity: 'Uncommon', bookSlot: 3, slots: [5, 6, 30, 45],
    ...FISH_MODELS.uncommon, hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'bigeye-tuna', name: 'Red Reef Fish', rarity: 'Rare', bookSlot: 9, slots: [7, 38],
    ...FISH_MODELS.rare, hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'clownfish', name: 'Clownfish', rarity: 'Common', bookSlot: 24, slots: [],
    ...FISH_MODELS.clownfish, hint: 'Your starter fish is at the dock.' },
  { id: 'blacktip-reef-shark', name: 'Hammerhead Shark', rarity: 'Secret', bookSlot: 23, slots: [8],
    ...FISH_MODELS.shark, hint: 'Outgrow the roaming shark to collect it (starts at ' + formatGameNumber(SHARK_RULES.startValue) + ').' },
  { id: 'maze-discus', name: 'Maze Discus', rarity: 'Common', bookSlot: 1, slots: [9, 17, 19],
    ...kofteFish('18', 0.8769513, 0.12), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'cocoa-discus', name: 'Cocoa Discus', rarity: 'Common', bookSlot: 2, slots: [10, 18, 23],
    ...kofteFish('24', 0.8281217, 0.12), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'sunset-discus', name: 'Sunset Discus', rarity: 'Uncommon', bookSlot: 4, slots: [11, 32],
    ...kofteFish('25', 0.8144506, 0.15), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'lagoon-parrotfish', name: 'Lagoon Parrotfish', rarity: 'Uncommon', bookSlot: 5, slots: [13, 39],
    ...kofteFish('08', 0.8242146, 0.12), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'starry-clownfish', name: 'Starry Clownfish', rarity: 'Uncommon', bookSlot: 6, slots: [14, 40],
    ...kofteFish('10', 0.726559, 0.14), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'freckled-snapper', name: 'Freckled Snapper', rarity: 'Common', bookSlot: 7, slots: [15],
    ...kofteFish('12', 0.7968736, 0.13), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'lime-tang', name: 'Lime Tang', rarity: 'Uncommon', bookSlot: 8, slots: [16, 37],
    ...kofteFish('19', 0.9687486, 0.11), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'ember-catfish', name: 'Ember Catfish', rarity: 'Rare', bookSlot: 10, slots: [21],
    ...kofteFish('04', 0.6503881, 0.19), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'royal-bannerfish', name: 'Royal Bannerfish', rarity: 'Rare', bookSlot: 11, slots: [28],
    ...kofteFish('15', 0.6406226, 0.16), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'domino-triggerfish', name: 'Domino Triggerfish', rarity: 'Rare', bookSlot: 12, slots: [35],
    ...kofteFish('16', 0.8046848, 0.14), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'scarlet-parrotfish', name: 'Scarlet Parrotfish', rarity: 'Rare', bookSlot: 13, slots: [36],
    ...kofteFish('21', 0.6796853, 0.13), hint: 'Find it in the Safe and Danger Zones.' },
  { id: 'amethyst-puffer', name: 'Amethyst Puffer', rarity: 'Epic', bookSlot: 14, slots: [22],
    ...kofteFish('14', 0.9257773, 0.13), hint: 'Find it in the Danger Zone.' },
  { id: 'golden-cowfish', name: 'Golden Cowfish', rarity: 'Epic', bookSlot: 15, slots: [29],
    ...kofteFish('22', 0.6816363, 0.09), hint: 'Find it in the Danger Zone.' },
  { id: 'orchid-angelfish', name: 'Orchid Angelfish', rarity: 'Epic', bookSlot: 16, slots: [33],
    ...kofteFish('09', 0.9374973, 0.10), hint: 'Find it in the Danger Zone.' },
  { id: 'aurora-koi', name: 'Aurora Koi', rarity: 'Epic', bookSlot: 17, slots: [27],
    ...kofteFish('23', 0.8574191, 0.08), hint: 'Find it in the Danger Zone.' },
  { id: 'prism-wrasse', name: 'Prism Wrasse', rarity: 'Epic', bookSlot: 18, slots: [31],
    ...kofteFish('13', 0.6230024, 0.12), hint: 'Find it in the Danger Zone.' },
  { id: 'storm-mackerel', name: 'Storm Mackerel', rarity: 'Legendary', bookSlot: 19, slots: [20],
    ...kofteFish('02', 0.7441369, 0.11), hint: 'Find it in the Danger Zone.' },
  { id: 'abyssal-angler', name: 'Abyssal Angler', rarity: 'Legendary', bookSlot: 20, slots: [24],
    ...kofteFish('11', 0.6289029, 0.18), hint: 'Find it in the Danger Zone.' },
  { id: 'thunder-tuna', name: 'Thunder Tuna', rarity: 'Legendary', bookSlot: 21, slots: [26],
    ...kofteFish('03', 0.6914037, 0.13), hint: 'Find it in the Danger Zone.' },
  { id: 'crown-marlin', name: 'Crown Marlin', rarity: 'Mythic', bookSlot: 22, slots: [25],
    ...kofteFish('01', 0.5024355, 0.27), modelScale: 2.7, hint: 'Hunt in the Danger Zone for 15 minutes on the hour and half hour.' },
  { id: 'orange-clownfish', name: 'Orange Clownfish', rarity: 'Common', bookSlot: 25, slots: [3, 4, 12],
    ...FISH_MODELS.orangeClownfish, hint: 'Find it in the Safe and Danger Zones.' }
] as const
// Append only. Mount slots are persisted independently of catch IDs and book ordering.
// y and z are the animated back profile in model metres (+Z toward the nose).
// Hip clearance stays in avatar metres: straddle a thin fin, sit on a broad back.
function mount(id: typeof SPECIES[number]['id'], price: number, seat: { y: number; z: number; hipClearance: number }) {
  return { ...SPECIES.find(fish => fish.id === id)!, price, seat }
}
export const PLAYER_SKINS = [
  mount('clownfish', 0, { y: FISH_MODELS.clownfish.height / 2, z: 0, hipClearance: .05 }),
  mount('sunset-discus', 10_000, { y: .406, z: .08, hipClearance: .05 }),
  mount('royal-bannerfish', 100_000, { y: .283, z: .12, hipClearance: .05 }),
  mount('aurora-koi', 1_000_000, { y: .332, z: .10, hipClearance: .05 }),
  mount('abyssal-angler', 10_000_000, { y: .198, z: .12, hipClearance: .145 }),
  // Lower leading edge of the dorsal fin, averaged over the Marlin's swim cycle.
  mount('crown-marlin', 100_000_000, { y: .066, z: .029, hipClearance: .145 }),
  // Sit on the forward slope of the Cowfish's center horn, below its tip.
  mount('golden-cowfish', 1_000_000, { y: .312, z: .190, hipClearance: .125 })
] as const

export const COLLECTIBLE_SPECIES = SPECIES.map((fish, index) => ({ ...fish, index })).filter(fish => fish.id !== 'clownfish')
export function collectedSpeciesCount(counts: readonly number[]): number {
  return COLLECTIBLE_SPECIES.filter(fish => (counts[fish.index] ?? 0) > 0).length
}

export function onPlatform(position: { x: number; y: number; z: number }): boolean {
  return insideLobbyIsland(position.x, position.z) && Math.abs(position.y - lobbySurfaceY(position.x, position.z)) <= 1.5
}

// Match Roblox PlayerManager: every 10x size adds 1.5x of the starting dimensions.
export function fishGrowthMultiplier(mass: number): number {
  return 1 + 1.5 * Math.log10(Math.max(1, mass))
}

export function fishScale(mass: number): number {
  // Keep the authored size-1 model calibration; growth itself has no visual cap.
  return 0.45 * fishGrowthMultiplier(mass)
}

export function eatRadius(mass: number): number {
  return 0.85 * fishScale(mass)
}

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value))
}
