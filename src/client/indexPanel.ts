import { playGameSound } from './gameSounds'
import { formatGameNumber } from '../shared/formatNumber'
import { formatNpcSize, npcCatchCoins, NPC_SIZE_RANGES, RARITY_COLORS, RARITY_TEXT_COLORS } from '../shared/fishRarity'
import { engine, Transform } from '@dcl/sdk/ecs'
import { isMobile } from '@dcl/sdk/platform'
import { peakWindow } from '../shared/fishRotation'
import { MYTHIC_INTERVAL } from '../shared/mythic'
import { isShark } from '../shared/shark'
import type { ArenaSnapshot, PlayerProfile } from '../shared/messages'
import { COLLECTIBLE_SPECIES, collectedSpeciesCount } from '../shared/config'
import { state as hud } from '../ui/RideHud'
import { state as book } from '../ui/FishIndexBook'
import { actions } from './state'
import { pickupCanvas } from './pickupProjection'
import { PORTRAITS } from './fishPortraits'
import { INDEX_SILHOUETTES } from './startupTextures'
import { IndexMenuControls } from './indexMenuControls'
import { IndexDiscoveries } from './indexDiscoveries'
import { bookNameSize, bookScale, LAYOUT } from './bookLayout'

// Keep the 25 catchable species in rarity order without moving saved IDs or atlas cells.
const RARITY_ORDER = Object.keys(NPC_SIZE_RANGES)
const ENTRIES = [...COLLECTIBLE_SPECIES].sort((a, b) =>
  RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) || a.bookSlot - b.bookSlot)
let openedAt = 0
let sharkAtOpen = ''
export let indexRevision = 0

function localTime(second: number): string {
  // Convert the event timestamp so daylight saving uses the offset on the event date.
  const date = new Date(second * 1000)
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return hours + ':' + minutes + (date.getTimezoneOffset() === 0 ? ' UTC' : ' local')
}

// At :15 and :45 the book helps locate the existing shark for five minutes.
// This never spawns or moves a shark and requires no additional network traffic.
function sharkHint(second: number, frame?: ArenaSnapshot): string {
  const elapsed = second % 1800
  if (elapsed < 900 || elapsed >= 1200) {
    return 'Track at ' + localTime(second - elapsed + (elapsed < 900 ? 900 : 2700))
  }
  if (!frame) return 'Tracking active'
  const shark = frame.fish.find(isShark)
  if (!shark) return 'Shark returning'
  const player = Transform.getOrNull(engine.PlayerEntity)?.position
  if (!player) return 'Tracking active'
  const dx = shark.x - player.x, dz = shark.z - player.z
  const distance = Math.round(Math.hypot(dx, dz))
  if (distance < 2) return 'Shark nearby'
  const direction = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round(Math.atan2(dx, dz) * 4 / Math.PI) + 8) % 8]
  return 'Shark ' + direction + ' · ' + distance + ' m'
}

function clockLabel(): string {
  const fish = ENTRIES[selected]
  if (fish.rarity === 'Mythic') return 'Hunt every ' + MYTHIC_INTERVAL / 60 + ' min'
  if (fish.rarity === 'Secret') return sharkAtOpen
  const peak = peakWindow(fish.index, openedAt)
  if (!peak) return 'Any time'
  const date = new Date(peak.start * 1000)
  const hour = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `Peak: ${hour % 12 || 12}:${minutes} ${hour < 12 ? 'AM' : 'PM'} Local Time`
}

let selected = 0
let started = false
let layoutKey = ''

const OUTLINE = { r: .4, g: .24, b: .11, a: 1 }
const NO_OUTLINE = { ...OUTLINE, a: 0 }
const silhouettes = Array.from({ length: PORTRAITS.length }, (_, slot) => {
  const x = slot % 8 / 8, y = Math.floor(slot / 8) / 4
  return { src: INDEX_SILHOUETTES, uvs: [x, 1-y-.25, x, 1-y, x+.125, 1-y, x+.125, 1-y-.25] }
})
let counts: number[] = [], largest: number[] = []
const menuControls = new IndexMenuControls()
const discoveries = new IndexDiscoveries()

function updateDiscoveryBadge(): void {
  const count = discoveries.unreadCount
  hud.indexNewCount = String(count)
  hud.indexNewDisplay = count > 0 ? 'flex' : 'none'
}

export function markIndexDiscovery(species: number): void {
  discoveries.record(species)
  updateDiscoveryBadge()
}

function sprite(slot: number): { src: string; uvs: number[] } {
  const fish = ENTRIES[slot]
  return counts[fish.index] > 0 ? PORTRAITS[fish.bookSlot] : silhouettes[fish.bookSlot]
}

function coinRangeFont(): number {
  // Fit the full reward range for Mythic and Secret fish on one line.
  const rarity = ENTRIES[selected].rarity
  return book.statFont * (rarity === 'Mythic' || rarity === 'Secret' ? .875 : 1)
}

function resize(): void {
  const canvas = pickupCanvas(true) // The open book hides the native buttons and uses the device area.
  const mobile = isMobile()
  const key = canvas.safeWidth + ':' + canvas.safeHeight + ':' + mobile
  if (key === layoutKey) return
  layoutKey = key
  const scale = bookScale(canvas)
  const values: Record<string, number> = {}
  for (const [key, value] of Object.entries(LAYOUT)) values[key] = value * scale
  // Keep the close tab easy to tap when the book shrinks on a narrow screen.
  values.nameFont = titleSize(selected, scale)
  values.closeWidth = Math.max(mobile ? 100 : 48, values.closeWidth)
  values.closeHeight = Math.max(mobile ? 78 : 48, values.closeHeight)
  values.closeFont = Math.max(mobile ? 36 : 24, values.closeFont)
  Object.assign(book, values)
  book.cashValueFont = coinRangeFont()
  indexRevision++
}

export function setupIndex(read: () => { profile?: PlayerProfile; frame?: ArenaSnapshot }): void {
  actions.selectIndexFish = slot => {
    if (hud.indexDisplay !== 'flex' || !Number.isInteger(slot) || slot < 0 || slot >= ENTRIES.length || slot === selected) return
    playGameSound('book')
    Object.assign(book, { ['tile' + selected + 'Outline']: NO_OUTLINE, ['tile' + slot + 'Outline']: OUTLINE })
    selected = slot
    refreshDetails()
  }
  actions.closeIndex = () => {
    hud.indexDisplay = 'none'
    if (discoveries.setOpen(false)) playGameSound('book')
  }
  if (!started) {
    started = true
    let resizeClock = 0, waitingForProfile = false
    engine.addSystem(dt => {
      const open = hud.indexDisplay === 'flex'
      menuControls.update(open || hud.shopOpen)
      const changed = discoveries.setOpen(open)
      if (changed) playGameSound('book')
      if (!open) return
      if (changed) {
        const { profile, frame } = read()
        openedAt = frame?.serverSecond ?? Math.floor(Date.now() / 1000)
        sharkAtOpen = sharkHint(openedAt, frame)
        updateDiscoveryBadge()
        waitingForProfile = !profile
        refreshCollection(profile)
      } else if (waitingForProfile) {
        // An early click can precede the initial save. Finish that opening once.
        const { profile } = read()
        if (profile) {
          waitingForProfile = false
          refreshCollection(profile)
        }
      }
      resizeClock += dt
      if (changed || resizeClock >= .25) { resizeClock = 0; resize() }
    }, undefined, 'fish-index-menu')
  }
}

function titleSize(slot: number, scale: number): number {
  const fish = ENTRIES[slot]
  const chars = counts[fish.index] > 0 ? fish.name.length : 12
  return bookNameSize(chars, scale)
}

// Hold one snapshot for the entire visit, including changes of selected fish.
function refreshCollection(profile?: PlayerProfile): void {
  counts = profile?.counts.slice() ?? []
  largest = profile?.largest.slice() ?? []
  const found = collectedSpeciesCount(counts)
  book.discovered = profile ? '<b>' + found + ' / ' + ENTRIES.length + ' Discovered</b>' : '<b>Loading…</b>'
  for (let i = 0; i < ENTRIES.length; i++) {
    const tile = sprite(i)
    Object.assign(book, { ['tile' + i + 'Image']: tile.src, ['tile' + i + 'Uvs']: tile.uvs,
      ['tile' + i + 'Outline']: i === selected ? OUTLINE : NO_OUTLINE,
      ['tile' + i + 'NewDisplay']: discoveries.isNew(ENTRIES[i].index) ? 'flex' : 'none' })
  }
  refreshDetails()
}

function refreshDetails(): void {
  const fish = ENTRIES[selected]
  const caught = counts[fish.index] ?? 0
  book.nameFont = titleSize(selected, book.width / LAYOUT.width)
  book.selectedName = '<b>' + (caught > 0 ? fish.name.toUpperCase() : 'UNDISCOVERED') + '</b>'
  const portrait = sprite(selected)
  book.portrait = portrait.src; book.portraitUvs = portrait.uvs
  book.rarity = '<b>' + fish.rarity + '</b>'
  book.rarityColor = RARITY_TEXT_COLORS[fish.rarity]
  book.rarityDiamondColor = { ...RARITY_COLORS[fish.rarity], a: 1 }
  book.caught = '<b>Caught:  ' + formatGameNumber(caught) + '</b>'
  book.largest = '<b>Largest:  ' + (caught ? formatNpcSize(fish.rarity, largest[fish.index] ?? 0) : '--') + '</b>'
  const [min, max] = NPC_SIZE_RANGES[fish.rarity]
  const coins = formatGameNumber(npcCatchCoins(fish.rarity, min)) + '–' + formatGameNumber(npcCatchCoins(fish.rarity, max))
  book.cashValue = '<b>Coins:  ' + coins + '</b>'
  book.cashValueFont = coinRangeFont()
  book.bestTime = '<b>' + clockLabel() + '</b>'
  indexRevision++
}
