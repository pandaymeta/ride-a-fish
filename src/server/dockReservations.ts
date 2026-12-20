import { BOARDING_CLEARANCE, BOARDING_SPOTS } from '../shared/boarding'
import { Arena } from './arena'

// Berths are locations, not admission slots. Every ready player gets a fish:
// use an empty berth first, then share the least occupied berth.
export class DockReservations {
  private leases: number[] = []
  private swimmers: number[] = []
  private cachedTick = -1
  private cachedPopulation = -1

  constructor(private arena: Arena, private parkedMass: (owner: string) => number = () => 1,
    private canReserve: (owner: string) => boolean = () => true,
    private equippedMount: (owner: string) => number = () => 0) {}

  join(owner: string): void {
    if (!this.canReserve(owner) || this.arena.getMount(owner)) return
    this.refresh()
    const slot = this.chooseSlot()
    if (slot === undefined || !this.arena.reserve(owner, slot, this.parkedMass(owner), this.equippedMount(owner))) return
    // Reuse the occupancy cache during a burst of arrivals in the same tick.
    this.leases[slot]++
    this.cachedPopulation = this.arena.fish.size
  }

  remove(_owner: string): void { this.cachedTick = -1 }

  update(): void { this.refresh() }

  parkingSlot(owner: string): number | undefined {
    const fish = this.arena.getMount(owner)
    if (!fish) return
    this.refresh()
    const slot = this.chooseSlot(fish)
    // beginDocking will change this fish's lease immediately after this call.
    this.cachedTick = -1
    return slot
  }

  private refresh(): void {
    if (this.cachedTick === this.arena.tick && this.cachedPopulation === this.arena.fish.size) return
    this.leases = BOARDING_SPOTS.map(() => 0)
    this.swimmers = BOARDING_SPOTS.map(() => 0)
    const clearanceSquared = BOARDING_CLEARANCE ** 2
    for (const fish of this.arena.fish.values()) {
      if (!fish.owner) continue
      const spot = BOARDING_SPOTS[fish.boardSlot]
      if (spot && fish.boardState === 2 && (fish.x - spot.x) ** 2 + (fish.z - spot.z) ** 2 >= clearanceSquared) {
        fish.boardSlot = -1
      }
      if (BOARDING_SPOTS[fish.boardSlot]) this.leases[fish.boardSlot]++
      if (fish.boardState === 2) BOARDING_SPOTS.forEach((p, slot) => {
        if ((fish.x - p.x) ** 2 + (fish.z - p.z) ** 2 < clearanceSquared) this.swimmers[slot]++
      })
    }
    this.cachedTick = this.arena.tick
    this.cachedPopulation = this.arena.fish.size
  }

  private chooseSlot(returning?: { x: number; z: number; boardSlot: number; boardState: number }): number | undefined {
    let result: number | undefined, bestLoad = Infinity, bestDistance = Infinity
    BOARDING_SPOTS.forEach((spot, slot) => {
      const distance = returning ? (returning.x - spot.x) ** 2 + (returning.z - spot.z) ** 2 : slot
      const ownLease = returning?.boardSlot === slot ? 1 : 0
      const ownSwimmer = returning?.boardState === 2 && distance < BOARDING_CLEARANCE ** 2 ? 1 : 0
      const load = this.leases[slot] - ownLease + this.swimmers[slot] - ownSwimmer
      if (load < bestLoad || (load === bestLoad && distance < bestDistance)) {
        result = slot; bestLoad = load; bestDistance = distance
      }
    })
    return result
  }
}
