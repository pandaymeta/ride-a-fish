import { onPlatform, SEA, SEA_Y, SPEED, STAGE } from '../shared/config'
import { BOOST_MAX_MULTIPLIER } from '../shared/powerups'

type Position = { x: number; y: number; z: number }
type Mount = { x: number; z: number; boardState: number; boost?: number }
type Report = { position: Position; at: number; allowance: number; riding: boolean }
const reportLifetime = 1.5
const movementSlack = 2.5

// Session-only movement input. Shared catches, growth and rewards remain server-owned.
export class PlayerPositions {
  private readonly reports = new Map<string, Report>()

  report(address: string, position: Position, now: number, fish?: Mount): boolean {
    if (![position.x, position.y, position.z].every(Number.isFinite)
      || position.x < SEA.minX - 16 || position.x > SEA.maxX + 16
      || position.z < SEA.minZ - 16 || position.z > SEA.maxZ + 16
      || position.y < -3 || position.y > STAGE.top + 20) return false
    const previous = this.reports.get(address)
    const riding = fish?.boardState === 2
    let allowance = movementSlack
    // Scene respawns can place an active rider back on the island before recoverRide arrives.
    const returnedToIsland = onPlatform(position) && position.y >= SEA_Y + 0.45
    if (riding && fish && !returnedToIsland) {
      const elapsed = Math.max(0, now - (previous?.at ?? now))
      const speed = SPEED * ((fish.boost ?? 0) > 0 ? BOOST_MAX_MULTIPLIER : 1) * 1.15
      const credit = elapsed * speed
      // Slack is a consumable budget, not a fresh teleport allowance on each packet.
      allowance = Math.min(Math.max(movementSlack, credit),
        (previous?.riding ? previous.allowance : movementSlack) + credit)
      const origin = previous?.riding ? previous.position : fish
      const distance = Math.hypot(position.x - origin.x, position.z - origin.z)
      if (distance > allowance) return false
      allowance -= distance
    }
    this.reports.set(address, { position: { x: position.x, y: position.y, z: position.z }, at: now, allowance, riding })
    return true
  }

  get(address: string, now: number): Position | undefined {
    const report = this.reports.get(address)
    return report && now - report.at < reportLifetime ? report.position : undefined
  }

  retain(present: ReadonlyMap<string, unknown>): void {
    for (const address of this.reports.keys()) if (!present.has(address)) this.reports.delete(address)
  }
}
