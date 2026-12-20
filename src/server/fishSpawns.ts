import { areaAtPoint } from '../shared/areaBalance'
import { SPECIES } from '../shared/config'
import { distanceSquared } from '../shared/eating'
import { spawnPool, type RotatingTier } from '../shared/fishRotation'
import { MYTHIC_SLOT } from '../shared/mythic'
import type { NpcAnchor } from '../shared/npcs'
import { DANGER_ZONE } from '../shared/oceanZones'
import { SHARK_SPECIES } from '../shared/shark'

export const WILD_FISH_LIMIT = 54

export function selectStockedAnchors(anchors: readonly NpcAnchor[]): NpcAnchor[] {
  const fixed = new Set(anchors.filter(anchor => anchor.slot === MYTHIC_SLOT || anchor.species === SHARK_SPECIES
    || areaAtPoint(anchor) !== DANGER_ZONE))
  const candidates = anchors.filter(anchor => !fixed.has(anchor))
  const danger: NpcAnchor[] = []

  // Keep both special slots reserved, including while the Mythic event is closed.
  // At server start, retain the most widely spaced ordinary Danger Zone anchors.
  while (fixed.size + danger.length < WILD_FISH_LIMIT && candidates.length > 0) {
    let bestIndex = 0
    let bestGap = -1
    for (let index = 0; index < candidates.length; index++) {
      const point = candidates[index]
      let gap = Infinity
      for (const selected of danger) gap = Math.min(gap, distanceSquared(point.x, point.z, selected.x, selected.z))
      if (gap > bestGap) {
        bestGap = gap
        bestIndex = index
      }
    }
    danger.push(candidates[bestIndex])
    candidates.splice(bestIndex, 1)
  }
  // Retain the original order and slot IDs for client entities and respawns.
  return anchors.filter(anchor => fixed.has(anchor) || danger.includes(anchor))
}

function draw(tier: RotatingTier, second: number, percent: number): number {
  for (const entry of spawnPool(tier, second)) if (percent < entry.limit) return entry.species
  throw new Error('Invalid species roll')
}

// Safe anchors retain their original rarity: nine Common, six Uncommon, one Rare.
export function rollSafeSpecies(original: number, second: number, random = Math.random): number {
  const tier = SPECIES[original].rarity
  if (tier !== 'Common' && tier !== 'Uncommon' && tier !== 'Rare') return original
  return draw(tier, second, random() * 100)
}

// Reuse the fractional part within each interval for the species draw.
// This preserves the original tier odds and uses one RNG call per spawn.
export function rollDangerSpecies(second: number, random = Math.random): number {
  const roll = random() * 100
  if (roll < 10) return draw('Common', second, roll * 10)
  if (roll < 50) return draw('Uncommon', second, (roll - 10) * 100 / 40)
  if (roll < 86) return draw('Rare', second, (roll - 50) * 100 / 36)
  if (roll < 96) return draw('Epic', second, (roll - 86) * 10)
  return draw('Legendary', second, (roll - 96) * 25)
}
