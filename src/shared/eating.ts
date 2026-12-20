import { eatRadius } from './config'
import { fishBodyScale } from './fishGeometry'
import { withinSharkBoundary } from './sharkWaters'
import { ContactFish, mythicBodyContact, sharkBodyContact } from './fishContactGeometry'
import { isShark } from './shark'

export function foodEatRadius(mass: number): number { return eatRadius(mass) + 0.25 }
export function fishEatRadius(eaterMass: number, preyMass: number): number {
  return eatRadius(eaterMass) + eatRadius(preyMass) * 0.4
}
export function distanceSquared(x: number, z: number, otherX: number, otherZ: number): number {
  const dx = x - otherX, dz = z - otherZ
  return dx * dx + dz * dz
}

export function fishInEatingContact(eater: ContactFish, prey: ContactFish): boolean {
  if (isShark(eater)) return sharkBodyContact(eater, prey)
  const reach = fishEatRadius(eater.mass, prey.mass)
  return distanceSquared(eater.x, eater.z, prey.x, prey.z) <= reach * reach
}

// The long Marlin and double-scale Hammerhead can touch a mount before
// their pivots enter the standard pickup radius. Use the same body shapes
// as their attacks for those contacts, without widening ordinary catches.
export function roamingCatchContact(rider: ContactFish, prey: ContactFish, tick: number): boolean {
  if (fishInEatingContact(rider, prey)) return true
  if (!withinSharkBoundary(rider)) return false
  // The trailing fin can graze a pursuing rider without a body overlap.
  if (!isShark(prey)) return mythicBodyContact(prey, rider, tick, false)
  const reach = .7 * fishBodyScale(prey) + .9 * fishBodyScale(rider)
  return distanceSquared(rider.x, rider.z, prey.x, prey.z) <= reach * reach && sharkBodyContact(prey, rider)
}
