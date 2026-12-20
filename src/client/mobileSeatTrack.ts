type Point = { x: number; y: number; z: number }

// Both Explorers can report the avatar a few frames behind its moving seat.
// Match the short path actually swept by its floor; never enlarge the seat.
const HISTORY_SECONDS = .24
const SAMPLES = 32
export class MobileSeatTrack {
  private readonly samples = new Float64Array(SAMPLES * 4)
  private next = 0
  private count = 0
  private time = 0

  advance(dt: number): void { this.time += Math.max(0, dt) }
  reset(): void { this.count = 0 }

  record(p: Point): void {
    const i = this.next * 4
    this.samples[i] = p.x; this.samples[i + 1] = p.y
    this.samples[i + 2] = p.z; this.samples[i + 3] = this.time
    this.next = (this.next + 1) % SAMPLES
    this.count = Math.min(this.count + 1, SAMPLES)
  }

  contains(p: Point, radius: number, height: number): boolean {
    const a = this.samples
    // Compare against the last rendered floor, before this frame's movement.
    // Otherwise a 100 ms update consumes almost half the avatar lag budget.
    // Bound that allowance so stale seats still expire after a stall.
    const latest = a[((this.next + SAMPLES - 1) % SAMPLES) * 4 + 3]
    const cutoff = Math.max(latest, this.time - .1) - HISTORY_SECONDS
    let newer = -1
    for (let n = 0; n < this.count; n++) {
      const i = (this.next + SAMPLES - 1 - n) % SAMPLES * 4
      if (a[i + 3] < cutoff) break
      const x = p.x - a[i], y = p.y - a[i + 1], z = p.z - a[i + 2]
      if (x*x + z*z <= radius*radius && Math.abs(y) <= height) return true
      if (newer !== -1) {
        const dx = a[newer] - a[i], dy = a[newer + 1] - a[i + 1], dz = a[newer + 2] - a[i + 2]
        const verticalWeight = radius*radius / (height*height)
        const length = dx*dx + verticalWeight*dy*dy + dz*dz
        if (length > .000001) {
          const u = Math.max(0, Math.min(1, (x*dx + verticalWeight*y*dy + z*dz) / length))
          const ex = x - dx*u, ez = z - dz*u
          if (ex*ex + ez*ez <= radius*radius && Math.abs(y - dy*u) <= height) return true
        }
      }
      newer = i
    }
    return false
  }
}
