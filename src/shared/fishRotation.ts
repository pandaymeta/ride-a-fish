import { COLLECTIBLE_SPECIES } from './config'

export const WINDOW_SECONDS = 60 * 60
const HOURS_PER_DAY = 24
const DAY_SECONDS = HOURS_PER_DAY * WINDOW_SECONDS
const BONUS_HOUR = HOURS_PER_DAY - 1
const BONUS_EPOCH_DAY = Date.UTC(2026, 11, 18) / (DAY_SECONDS * 1000)

const TIERS = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as const
export type RotatingTier = typeof TIERS[number]
type Pool = readonly { species: number; limit: number }[]

// Listed from 00:00 to 22:00 UTC. Interleave the rarities to space out
// the Epic and Legendary hours. IDs are independent of the Fish Index.
const FEATURED_IDS = [
  'lime-fish', 'pufferfish', 'bigeye-tuna', 'amethyst-puffer', 'storm-mackerel',
  'orange-clownfish', 'sunset-discus', 'ember-catfish', 'golden-cowfish',
  'maze-discus', 'lagoon-parrotfish', 'royal-bannerfish', 'orchid-angelfish', 'abyssal-angler',
  'cocoa-discus', 'starry-clownfish', 'domino-triggerfish', 'aurora-koi',
  'freckled-snapper', 'lime-tang', 'scarlet-parrotfish', 'prism-wrasse', 'thunder-tuna'
] as const

const dailyFish = FEATURED_IDS.map(id => {
  const fish = COLLECTIBLE_SPECIES.find(entry => entry.id === id)
  if (!fish || fish.rarity === 'Mythic' || fish.rarity === 'Secret') {
    throw new Error('Invalid hourly fish: ' + id)
  }
  return fish
})
if (dailyFish.length !== BONUS_HOUR || new Set(dailyFish.map(fish => fish.index)).size !== BONUS_HOUR) {
  throw new Error('Every regular UTC hour must have a distinct featured fish')
}
const hoursBySpecies = new Map(dailyFish.map((fish, hour) => [fish.index, hour]))
// Exclude the neighbors of 23:00 so all peaks stay exactly one hour long.
const bonusFish = dailyFish.slice(1, -1)

function bonusSpecies(day: number): number {
  const offset = (day - BONUS_EPOCH_DAY) % bonusFish.length
  return bonusFish[(offset + bonusFish.length) % bonusFish.length].index
}

export function featuredSpecies(second: number): number {
  const day = Math.floor(second / DAY_SECONDS)
  const hour = Math.floor((second - day * DAY_SECONDS) / WINDOW_SECONDS)
  return hour === BONUS_HOUR ? bonusSpecies(day) : dailyFish[hour].index
}

// Keep a few regular species easy to find. The others are much rarer outside
// their peak. These weights are conditional on a spawn of the same rarity.
const BACKGROUND_WEIGHTS = [80, 18, 1.7, .25, .05]
const LEGENDARY_WEIGHTS = [88, 11.5, .5]
const PEAK_SHARE: Record<RotatingTier, number> = { Common: 90, Uncommon: 90, Rare: 90, Epic: 94, Legendary: 98.5 }

function buildPool(weights: readonly { species: number; weight: number }[], featured?: number, peak = 0): Pool {
  const background = weights.filter(entry => entry.species !== featured)
  const sum = background.reduce((total, entry) => total + entry.weight, 0)
  let limit = peak
  const pool = featured === undefined ? [] : [{ species: featured, limit }]
  for (const entry of background) {
    limit += (100 - peak) * entry.weight / sum
    pool.push({ species: entry.species, limit })
  }
  pool[pool.length - 1].limit = 100
  return pool
}

const pools = new Map<RotatingTier, { background: Pool; byFeature: Map<number, Pool> }>()
for (const tier of TIERS) {
  const scheduled = dailyFish.filter(fish => fish.rarity === tier)
  const additional = COLLECTIBLE_SPECIES.filter(fish => fish.rarity === tier && !hoursBySpecies.has(fish.index))
  const weights = tier === 'Legendary' ? LEGENDARY_WEIGHTS : BACKGROUND_WEIGHTS
  const members = [...scheduled, ...additional].map((fish, i) => ({
    species: fish.index, weight: weights[i] ?? weights[weights.length - 1]
  }))
  pools.set(tier, {
    background: buildPool(members),
    byFeature: new Map(scheduled.map(fish => [fish.index, buildPool(members, fish.index, PEAK_SHARE[tier])]))
  })
}

export function spawnPool(tier: RotatingTier, second: number): Pool {
  const tierPools = pools.get(tier)!
  return tierPools.byFeature.get(featuredSpecies(second)) ?? tierPools.background
}

// The Fish Index reads the same server-clock schedule used for new spawns.
export function peakWindow(species: number, second: number) {
  const hour = hoursBySpecies.get(species)
  if (hour === undefined) return
  const day = Math.floor(second / DAY_SECONDS)
  const today = day * DAY_SECONDS
  let start = today + hour * WINDOW_SECONDS
  if (second >= start + WINDOW_SECONDS) start += DAY_SECONDS
  const bonus = today + BONUS_HOUR * WINDOW_SECONDS
  if (second < bonus + WINDOW_SECONDS && bonus < start && bonusSpecies(day) === species) start = bonus
  return { start, end: start + WINDOW_SECONDS }
}
