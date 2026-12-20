import { COLLECTIBLE_SPECIES } from './config'

export const CROWN_MARLIN = COLLECTIBLE_SPECIES.find(fish => fish.id === 'crown-marlin')!
export const MYTHIC_SLOT = CROWN_MARLIN.slots[0]
export const MYTHIC_INTERVAL = 30 * 60
export const MYTHIC_DURATION = 15 * 60
export const MYTHIC_WARNING = 60
export const MYTHIC_RESULT_SECONDS = 8

// A shop Marlin is a player mount. Only the timed, server-owned hunt slot flees.
export function isWildMythic(fish: { owner: string; slot: number }): boolean {
  return !fish.owner && fish.slot === MYTHIC_SLOT
}
