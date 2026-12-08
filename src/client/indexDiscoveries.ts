/** Local notification state for server-confirmed, first-time species discoveries. */
export class IndexDiscoveries {
  private initialized = false
  private open = false
  private readonly known = new Set<number>()
  private readonly unread = new Set<number>()
  private readonly visibleNew = new Set<number>()

  constructor(private readonly species: readonly number[]) {}

  get unreadCount(): number { return this.unread.size }
  isNew(species: number): boolean { return this.visibleNew.has(species) }

  setOpen(open: boolean): boolean {
    if (this.open === open) return false
    this.open = open
    this.visibleNew.clear()
    if (open) {
      for (const species of this.unread) this.visibleNew.add(species)
      this.unread.clear()
    }
    return true
  }

  applyCounts(counts: readonly number[]): boolean {
    let changed = false
    for (const species of this.species) {
      if (!(counts[species] > 0) || this.known.has(species)) continue
      this.known.add(species)
      // Saved discoveries hydrate silently, matching the discovery popup.
      if (this.initialized) {
        if (this.open) this.visibleNew.add(species)
        else this.unread.add(species)
        changed = true
      }
    }
    this.initialized = true
    return changed
  }
}
