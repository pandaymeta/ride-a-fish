import type { Color3 } from '@dcl/sdk/math'
import type { SPECIES } from './config'

type FishRarity = typeof SPECIES[number]['rarity']

// Keep world rarity labels and discovery notices on the same palette.
export const RARITY_COLORS: Record<FishRarity, Color3> = {
  Common: { r: .86, g: .9, b: .95 },
  Uncommon: { r: .4, g: .95, b: .52 },
  Rare: { r: .3, g: .65, b: 1 },
  Epic: { r: .79, g: .43, b: 1 },
  Secret: { r: 1, g: .35, b: .48 }
}
