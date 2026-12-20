import { engine, Transform } from '@dcl/sdk/ecs'
import { COLLECTIBLE_SPECIES } from './config'

// Build once. The editor entity suffix counts copies of that species, while the
// slot stays stable for snapshots, tutorial targets and respawns.
export const NPC_SLOTS: { name: string; species: number }[] = []
for (const fish of COLLECTIBLE_SPECIES) {
  fish.slots.forEach((slot, copy) => {
    if (NPC_SLOTS[slot]) throw new Error('Duplicate NPC slot ' + slot)
    NPC_SLOTS[slot] = { name: 'NPC ' + fish.name + ' ' + String(copy + 1).padStart(2, '0'), species: fish.index }
  })
}

export interface NpcAnchor { slot: number; species: number; x: number; z: number; yaw: number }

// Placement belongs to the editor. The simulation reads it instead of pinning transforms in code.
export function readNpcAnchors(): NpcAnchor[] {
  return NPC_SLOTS.map((slot, index) => {
    const entity = engine.getEntityOrNullByName(slot.name)
    const transform = entity === null ? null : Transform.getOrNull(entity)
    if (!transform) throw new Error('Missing editor-authored fish: ' + slot.name)
    const q = transform.rotation
    return { slot: index, species: slot.species, x: transform.position.x, z: transform.position.z,
      yaw: Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) }
  })
}
