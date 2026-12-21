import type { FishState } from '../shared/messages'
import { ARENA_TICK_SECONDS } from '../shared/fishJump'
import { isShark, SHARK_RULES } from '../shared/shark'
import { fishBodyScale } from '../shared/fishGeometry'
import { clamp } from '../shared/config'
import { MYTHIC_ESCAPE_SPEED, MYTHIC_LOSE_RANGE } from '../shared/mythic'
import { constrainSharkToWater, MYTHIC_TURN_RATE, openHeading, withinSharkBoundary } from '../shared/sharkWaters'

interface Point { x: number; z: number }
interface Pose extends Point { tick: number; yaw: number }

const PACKET_SECONDS = 2 * ARENA_TICK_SECONDS
const COAST_SECONDS = 3.5
const MAX_CORRECTION = 1.35

function angleDelta(to: number, from: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

// Use only the server's current decision. The reference helps predict a bend
// during a delivery gap, never starts a new chase or changes who gets eaten.
function focus(fish: FishState, roster?: readonly FishState[]): FishState | undefined {
  if (!fish.motion || !roster) return
  const shark = isShark(fish)
  let closest: FishState | undefined, best = (shark ? SHARK_RULES.loseRange : MYTHIC_LOSE_RANGE) ** 2
  for (const rider of roster) {
    if (!rider.owner || rider.boardState !== 2 || !withinSharkBoundary(rider)) continue
    if (shark && (fish.motion === 2 ? rider.mass <= fish.mass
      : rider.mass >= fish.mass || rider.shield > 0 || (rider.powerShield ?? 0) > 0)) continue
    const d = (rider.x - fish.x) ** 2 + (rider.z - fish.z) ** 2
    if (d <= best) { closest = rider; best = d }
  }
  return closest
}

export class SharkMotion {
  private last?: Pose
  private lateFor?: number
  private standOff = 0
  private target?: FishState
  private age = 0
  private speed = 0
  private maxSpeed = 0
  private shark = false
  private motion = 0
  private readonly estimate: Pose = { tick: 0, x: 0, z: 0, yaw: 0 }
  private readonly output: Pose = { tick: 0, x: 0, z: 0, yaw: 0 }

  push(tick: number, fish: FishState, roster?: readonly FishState[]): void {
    const last = this.last
    if (last && tick <= last.tick) return
    this.last = { tick, x: fish.x, z: fish.z, yaw: fish.yaw }
    // A backlog can arrive over several render frames. Use successive packets
    // for velocity, but don't turn back towards poses we already swam past.
    const behind = (this.estimate.tick - tick) * ARENA_TICK_SECONDS + this.age
    const tolerance = this.lateFor === undefined ? PACKET_SECONDS : .01
    if (last && behind > tolerance && (this.lateFor ?? 0) < .3) {
      this.lateFor ??= 0
      return
    }
    this.lateFor = undefined
    this.shark = isShark(fish)
    this.motion = fish.motion ?? 0
    this.target = focus(fish, roster)
    this.standOff = this.motion === 1 ? SHARK_RULES.standOffScale * fishBodyScale(fish) : 0
    this.age = 0
    Object.assign(this.estimate, this.last)
    if (!last) {
      Object.assign(this.output, this.last)
      return
    }
    const distance = Math.hypot(fish.x - last.x, fish.z - last.z)
    const limit = !this.shark ? MYTHIC_ESCAPE_SPEED
      : this.motion === 2 ? SHARK_RULES.fleeSpeed : SHARK_RULES.chaseSpeed
    this.speed = Math.min(limit, distance / ((tick - last.tick) * ARENA_TICK_SECONDS))
    // Still settle onto the final server pose when a shark stops for a bite.
    this.maxSpeed = Math.max(this.speed, SHARK_RULES.roamSpeed)
  }

  sample(dt: number, local?: Point, localId?: number): Readonly<Pose> {
    const output = this.output, last = this.last, goal = this.estimate
    if (!last) return output
    const elapsed = clamp(dt, 0, .1)
    if (this.lateFor !== undefined) this.lateFor += elapsed
    const rider = this.target && this.target.id === localId && local ? local : this.target
    // Coast on the last confirmed course between frames. During longer gaps
    // steer only a known chase/escape, using the local mount when applicable.
    const limit = this.motion ? (rider ? COAST_SECONDS : PACKET_SECONDS) : ARENA_TICK_SECONDS
    const step = Math.min(elapsed, Math.max(0, limit - this.age))
    this.age += step
    if (this.speed > 0 && step > 0) {
      let travel = this.speed * step
      if (rider && this.age > PACKET_SECONDS) {
        if (this.motion === 1) {
          const distance = Math.hypot(goal.x - rider.x, goal.z - rider.z)
          travel = Math.min(travel, Math.max(0, distance - this.standOff))
        }
        const sign = this.motion === 2 ? 1 : -1
        const desired = Math.atan2(sign * (goal.x - rider.x), sign * (goal.z - rider.z))
        const turn = (this.shark ? SHARK_RULES.turnSpeed : MYTHIC_TURN_RATE) * step
        goal.yaw += clamp(angleDelta(openHeading(goal, desired), goal.yaw), -turn, turn)
      }
      goal.x += Math.sin(goal.yaw) * travel
      goal.z += Math.cos(goal.yaw) * travel
      constrainSharkToWater(goal)
    }

    // Use the newest pose directly, never replay a burst of queued packets.
    // Cap the distance of the actual rendered step even after a long stall.
    const dx = goal.x - output.x, dz = goal.z - output.z
    const distance = Math.hypot(dx, dz)
    const blend = 1 - Math.exp(-elapsed * 26)
    const maxStep = this.maxSpeed * MAX_CORRECTION * elapsed
    const t = distance * blend > maxStep ? maxStep / distance : blend
    output.x += dx * t; output.z += dz * t
    output.yaw += angleDelta(goal.yaw, output.yaw) * (1 - Math.exp(-elapsed * 16))
    constrainSharkToWater(output)
    // During a gap identify the displayed time, not the now-distant frozen
    // position. The server can only accept contact on a recorded pose.
    const shownTick = goal.tick + Math.max(0, this.age - PACKET_SECONDS) / ARENA_TICK_SECONDS
    output.tick += (shownTick - output.tick) * t
    return output
  }
}
