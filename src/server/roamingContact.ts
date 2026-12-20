import { SPEED } from '../shared/config'
import { distanceSquared, roamingCatchContact } from '../shared/eating'
import { BOOST_MAX_MULTIPLIER } from '../shared/powerups'
import { ARENA_TICK_SECONDS } from '../shared/fishJump'
import type { FishState } from '../shared/messages'
import { withinSharkBoundary } from '../shared/sharkWaters'
import type { SharkContact } from './sharkContact'

const ticks = (seconds: number) => Math.round(seconds / ARENA_TICK_SECONDS)
const NORMAL_HISTORY = ticks(.5)
const MAX_HISTORY = ticks(4)
const ACK_LIFETIME = ticks(.75)
const DRAW_DELAY = ticks(.35)
const RIDER_LOOKBACK = ticks(.15)
const POSITION_GRACE = ticks(.25)
type Pose = Pick<FishState, 'x' | 'z' | 'yaw' | 'shield'> & { tick: number }
interface Touch {
  tick: number; received: number; expires: number
  target: Pick<Pose, 'x' | 'z' | 'yaw'>
  position?: Pick<Pose, 'x' | 'z'>
}

// Only the two wild swimmers keep a longer path. A rider reports a time,
// never a target position, size or reward.
export class RoamingContact {
  private readonly poses: Pose[] = []
  private readonly touches = new Map<number, Touch[]>()

  record(tick: number, fish: FishState): void {
    const { x, z, yaw, shield } = fish
    this.poses[tick % (MAX_HISTORY + 1)] = { tick, x, z, yaw, shield }
    for (const [id, pending] of this.touches) {
      for (let i = pending.length - 1; i >= 0; --i) if (pending[i].expires <= tick) pending.splice(i, 1)
      if (!pending.length) this.touches.delete(id)
    }
  }

  report(now: number, rider: number, tick: number, seen?: { tick: number; received: number },
    position?: Pick<Pose, 'x' | 'z'>): void {
    if (!Number.isFinite(tick) || tick < 0 || tick > now || now - tick > MAX_HISTORY) return
    // Only a recent movement packet acknowledging a delayed world frame
    // can extend the usual half-second window. Never rewind a fresh client.
    const recent = seen && now - seen.received <= ACK_LIFETIME
    if (now - tick > NORMAL_HISTORY
      && (!recent || tick < seen.tick - DRAW_DELAY || tick > seen.tick + NORMAL_HISTORY)) return
    const lo = Math.floor(tick), hi = Math.ceil(tick)
    const a = this.poses[lo % (MAX_HISTORY + 1)], b = this.poses[hi % (MAX_HISTORY + 1)]
    if (a?.tick !== lo || b?.tick !== hi || a.shield > 0 || b.shield > 0) return
    const pending = this.touches.get(rider) ?? []
    if (pending.length && tick <= pending[pending.length - 1].tick) return

    // Resolve the exact historical pose before the ring buffer advances.
    const t = tick - lo
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
    const target = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + turn * t }
    if (pending.length >= 3) pending.shift()
    pending.push({ tick, received: now, expires: now + (recent ? POSITION_GRACE : ticks(.1)), target, position })
    this.touches.set(rider, pending)
  }

  matches(now: number, rider: FishState, prey: FishState, history: SharkContact): boolean {
    const pending = this.touches.get(rider.id)
    if (!pending || !withinSharkBoundary(rider)) return false
    for (const touch of pending) {
      if (now > touch.expires) continue
      const target = { ...prey, ...touch.target }
      if (roamingCatchContact(rider, target, now)) return true
      // A position update may also arrive just before the touch. Check only
      // nearby server samples once, never the rider's entire previous route.
      if (now !== touch.received + 1) continue
      // The validated mount sample is good for this tick only, within the
      // same rider tolerance as shark bites. Never move the rider for combat.
      const point = touch.position
      if (point && distanceSquared(point.x, point.z, rider.x, rider.z) <= 1.35 ** 2
        && roamingCatchContact({ ...rider, x: point.x, z: point.z }, target, now)) return true
      const path = history.riderPath(rider.id)
      if (!path) continue
      for (let i = path.length - 2; i >= 0; --i) {
        const p = path[i], at = Math.round(p.at / ARENA_TICK_SECONDS)
        if (at < touch.received - RIDER_LOOKBACK || at < touch.tick) break
        if (p.mass <= prey.mass || !withinSharkBoundary(p)) continue
        // A reseat or teleport must not connect two separate paths.
        const travel = SPEED * BOOST_MAX_MULTIPLIER * (now - at) * ARENA_TICK_SECONDS + 1.35
        if (distanceSquared(p.x, p.z, rider.x, rider.z) > travel * travel) continue
        if (roamingCatchContact({ ...rider, ...p }, target, at)) return true
      }
    }
    return false
  }
}
