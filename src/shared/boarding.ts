import { engine, getWorldPosition, Transform } from '@dcl/sdk/ecs'
import { PLAYER_SKINS, SEA_Y } from './config'
import { fishBodyScale } from './fishGeometry'
import type { FishState } from './messages'

export const BOARDING_SPOT_NAMES = Array.from({ length: 20 }, (_, i) => 'Dock Boarding ' + (i + 1))
export const BOARDING_RANGE = 8
export const BOARDING_CLEARANCE = 2.8
export const BOARDING_TIMEOUT = 10
export const BOARDING_ARROW = 'assets/asset-packs/arrow/arrow.glb'
// Keep the reach formerly marked by the dock ring, especially for large mounts.
const MOUNT_APPROACH_RATIO = 1.205 / 1.115
const MIN_APPROACH_RADIUS = .85
const MOUNT_FOOTPRINT_RADIUS = .67
const APPROACH_MARGIN = .18
export interface BoardingSpot { x: number; y: number; z: number; yaw: number }
export const BOARDING_SPOTS: BoardingSpot[] = []

export function loadBoardingSpots(): void {
  BOARDING_SPOTS.length = 0
  for (const name of BOARDING_SPOT_NAMES) {
    const entity = engine.getEntityOrNullByName(name)
    if (entity === null) throw new Error('Missing editor-authored boarding spot: ' + name)
    const p = getWorldPosition(engine, entity), q = Transform.get(entity).rotation
    BOARDING_SPOTS.push({ ...p, yaw: Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) })
  }
}

// Measure the extra approach range from the model, which is shifted from the rider’s seat.
export function withinBoardingRange(player: { x: number; y: number; z: number },
  fish: Pick<FishState, 'x' | 'z' | 'yaw' | 'mass' | 'skin' | 'owner' | 'species'>, tolerance = 0): boolean {
  if (!(player.y >= SEA_Y + 0.45 - tolerance && player.y <= SEA_Y + 4 + tolerance)) return false
  const x = player.x - fish.x, z = player.z - fish.z
  const berthRange = BOARDING_RANGE + tolerance
  if (x * x + z * z <= berthRange * berthRange) return true
  const scale = fishBodyScale(fish)
  const seatOffset = PLAYER_SKINS[fish.skin].seat.z * scale
  const bodyX = x + Math.sin(fish.yaw) * seatOffset
  const bodyZ = z + Math.cos(fish.yaw) * seatOffset
  const approachRange = Math.max(MIN_APPROACH_RADIUS, scale * MOUNT_FOOTPRINT_RADIUS + APPROACH_MARGIN) * MOUNT_APPROACH_RATIO + tolerance
  return bodyX * bodyX + bodyZ * bodyZ <= approachRange * approachRange
}

// Shared parked fish occupy the same pose. Render one per berth, preferring
// the local player's fish, so their size/skin cannot be obscured by a neighbor.
// All swimming and returning fish remain visible and fully synchronized.
export function visibleDockFish(fish: FishState[], owner: string): FishState[] {
  const parked = new Map<number, FishState>()
  for (const f of fish) if (f.owner && f.boardState < 2 && f.boardSlot >= 0) {
    if (!parked.has(f.boardSlot) || f.owner === owner) parked.set(f.boardSlot, f)
  }
  return fish.filter(f => !f.owner || f.boardState >= 2 || f.boardSlot < 0 || parked.get(f.boardSlot) === f)
}
