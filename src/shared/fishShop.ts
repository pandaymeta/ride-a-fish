import { onPlatform, SEA_Y } from './config'
import { nearestDockLanding } from './dockSurfaces'

export const SHOP_TARGET_NAME = 'Fish Shop Interaction'
export const SHOP_MODEL_NAME = 'Fish Shop'
export const SHOP_ENTER_RANGE = 2.5
export const SHOP_EXIT_RANGE = 3
type Point = { x: number; y: number; z: number }

export function atPort(p: Point): boolean {
  if (p.y < SEA_Y + .2 || p.y > SEA_Y + 5) return false
  if (onPlatform(p)) return true
  const deck = nearestDockLanding(p, .85)
  return !!deck && Math.abs(deck.y - p.y) <= 1
}

// The counter is above the player's feet. Use horizontal reach on the same level.
export function nearShop(p: Point, target: Point, range: number): boolean {
  return Math.abs(p.y - target.y) <= 2.25 && Math.hypot(p.x - target.x, p.z - target.z) <= range
}
