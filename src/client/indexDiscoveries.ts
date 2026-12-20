/** Local notification state for server-confirmed, first-time species discoveries. */
export class IndexDiscoveries {
  private open = false
  private readonly unread = new Set<number>()
  private readonly visibleNew = new Set<number>()

  get unreadCount(): number { return this.unread.size }
  isNew(species: number): boolean { return this.visibleNew.has(species) }

  // Even catches made while browsing belong to the next opening.
  record(species: number): void { this.unread.add(species) }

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
}
