import { playGameSound } from './gameSounds'
import { formatGameNumber } from '../shared/formatNumber'
import { engine } from '@dcl/sdk/ecs'
import type { PlayerProfile } from '../shared/messages'
import { COLLECTIBLE_SPECIES, collectedSpeciesCount, SPECIES } from '../shared/config'
import { state as hud } from '../ui/RideHud'
import { state as book } from '../ui/FishIndexBook'
import { actions } from './state'
import { pickupCanvas } from './pickupProjection'
import { INDEX_SILHOUETTES } from './startupTextures'
import { IndexMenuControls } from './indexMenuControls'
import { IndexDiscoveries } from './indexDiscoveries'

const LAYOUT = {
  "width": 1672,
  "height": 941,
  "offsetX": -836,
  "offsetY": -470.5,
  "nameX": 216,
  "nameY": 125,
  "nameW": 546,
  "nameH": 72,
  "nameFont": 43,
  "portraitX": 290,
  "portraitY": 221,
  "portraitSize": 360,
  "rarityX": 246,
  "rarityY": 520,
  "rarityW": 180,
  "rarityH": 54,
  "rarityFont": 29,
  "titleX": 960,
  "titleY": 64,
  "titleW": 510,
  "titleH": 87,
  "titleFont": 70,
  "discoveryX": 998,
  "discoveryY": 146,
  "discoveryW": 450,
  "discoveryH": 46,
  "discoveryFont": 34,
  "closeX": 1560,
  "closeY": 76,
  "closeWidth": 116,
  "closeHeight": 90,
  "closeFont": 44,
  "statIconX": 211,
  "statIconSize": 60,
  "statTextX": 298,
  "statTextW": 421,
  "statH": 55,
  "statFont": 32,
  "statY0": 605,
  "statY1": 670,
  "statY2": 734,
  "statY3": 797,
  "statDividerY": 852,
  "statDividerX": 196,
  "statDividerW": 553,
  "tileW": 114,
  "tileImageSize": 108,
  "tileImageLeft": 0,
  "selectedStroke": 3,
  "col0": 887,
  "row0": 214,
  "rowH0": 114,
  "rowImageTop0": 0,
  "col1": 1019,
  "row1": 344,
  "rowH1": 114,
  "rowImageTop1": 0,
  "col2": 1151,
  "row2": 474,
  "rowH2": 114,
  "rowImageTop2": 0,
  "col3": 1283,
  "row3": 604,
  "rowH3": 114,
  "rowImageTop3": 0,
  "col4": 1415,
  "row4": 734,
  "rowH4": 114,
  "rowImageTop4": 0,
  "newBadgeFont": 20,
  "tileRadius": 16
}
const ENTRIES = [
  { species: 0, image: '07', bestTime: '9:00 AM UTC' },
  { species: 1, image: '17', bestTime: '1:00 PM UTC' },
  { species: 2, image: '06', bestTime: '5:00 PM UTC' },
  { species: 4, image: '20', bestTime: '9:00 PM UTC' }
]
const FUTURE_RARITIES = ['Epic', 'Legendary', 'Mythic', 'Exotic', 'Common', 'Uncommon', 'Rare']
let profile: PlayerProfile | undefined
let selected = -1
let started = false
let layoutKey = ''

const FULL_UVS = [0, 0, 0, 1, 1, 1, 1, 0]
const OUTLINE = { r: .4, g: .24, b: .11, a: 1 }
const NO_OUTLINE = { ...OUTLINE, a: 0 }
const portraits = ENTRIES.map(entry => ({ src: 'assets/Images/ui/book/fish-' + entry.image + '-uniform.png', uvs: FULL_UVS }))
const silhouettes = Array.from({ length: 25 }, (_, slot) => {
  const x = slot % 8 / 8, y = Math.floor(slot / 8) / 4
  return { src: INDEX_SILHOUETTES, uvs: [x, 1-y-.25, x, 1-y, x+.125, 1-y, x+.125, 1-y-.25] }
})
let counts: number[] = [], largest: number[] = []
let collectionDirty = true, detailsDirty = true, outlined = -1, lastFound = -1
const menuControls = new IndexMenuControls()
const discoveries = new IndexDiscoveries(ENTRIES.map(entry => entry.species))

function updateDiscoveryBadge(): void {
  const count = discoveries.unreadCount
  hud.indexNewCount = String(count)
  hud.indexNewDisplay = count > 0 ? 'flex' : 'none'
}

function syncDiscoveryVisibility(): void {
  if (!discoveries.setOpen(hud.indexDisplay === 'flex')) return
  playGameSound('book')
  collectionDirty = true
  updateDiscoveryBadge()
}

function sprite(slot: number): { src: string; uvs: number[] } {
  const entry = ENTRIES[slot]
  return entry && (profile?.counts[entry.species] ?? 0) > 0 ? portraits[slot] : silhouettes[slot]
}

function resize(): void {
  const canvas = pickupCanvas()
  const key = canvas.safeWidth + ':' + canvas.safeHeight
  if (key === layoutKey) return
  layoutKey = key
  const scale = Math.min(.8, (canvas.safeWidth - 100) / 1672, (canvas.safeHeight - 72) / 941)
  const values: Record<string, number> = {}
  for (const [key, value] of Object.entries(LAYOUT)) values[key] = value * scale
  // Keep the close tab easy to tap when the book shrinks on a narrow screen.
  values.closeWidth = Math.max(48, values.closeWidth)
  values.closeHeight = Math.max(48, values.closeHeight)
  values.closeFont = Math.max(24, values.closeFont)
  Object.assign(book, values)
}

export function setupIndex(): void {
  actions.selectIndexFish = slot => {
    if (!Number.isInteger(slot) || slot < 0 || slot >= 25 || slot === selected) return
    if (hud.indexDisplay === 'flex') playGameSound('book')
    selected = slot; detailsDirty = true; refresh()
  }
  actions.closeIndex = () => { hud.indexDisplay = 'none'; syncDiscoveryVisibility() }
  if (!started) {
    started = true
    let clock = 0, wasOpen = false
    engine.addSystem(dt => {
      const open = hud.indexDisplay === 'flex'
      syncDiscoveryVisibility()
      menuControls.update(open)
      if (open) {
        if (!wasOpen || collectionDirty || detailsDirty) refresh()
        if (!wasOpen) resize()
        clock += dt
        if (clock >= .25) { clock = 0; resize() }
      }
      wasOpen = open
    }, undefined, 'fish-index-menu')
  }
}

export function updateIndexProfile(next: PlayerProfile): void {
  syncDiscoveryVisibility()
  if (discoveries.applyCounts(next.counts)) {
    collectionDirty = true
    updateDiscoveryBadge()
  }
  const changedCounts = next.counts.length !== counts.length || next.counts.some((value, i) => value !== counts[i])
  const changedLargest = next.largest.length !== largest.length || next.largest.some((value, i) => value !== largest[i])
  profile = next
  if (changedCounts) {
    counts = next.counts.slice(); collectionDirty = true
    const found = collectedSpeciesCount(counts)
    if (found !== lastFound) {
      lastFound = found
      hud.indexProgress = found + '/' + COLLECTIBLE_SPECIES.length
      hud.indexFooter = found + ' / ' + COLLECTIBLE_SPECIES.length + ' COLLECTED'
    }
  }
  if (changedLargest) largest = next.largest.slice()
  if (changedCounts || changedLargest) detailsDirty = true
  refresh()
}

function refresh(): void {
  syncDiscoveryVisibility()
  // Profiles still update while closed, but the book does no hidden formatting work.
  if (hud.indexDisplay !== 'flex' || (!collectionDirty && !detailsDirty)) return
  if (selected < 0) {
    selected = ENTRIES.findIndex(entry => (profile?.counts[entry.species] ?? 0) > 0)
    if (selected < 0) selected = 0
  }
  if (collectionDirty) {
    book.discovered = '<b>' + collectedSpeciesCount(counts) + ' / ' + COLLECTIBLE_SPECIES.length + ' Discovered</b>'
    for (let i = 0; i < 25; i++) {
      const tile = sprite(i)
      Object.assign(book, { ['tile' + i + 'Image']: tile.src, ['tile' + i + 'Uvs']: tile.uvs,
        ['tile' + i + 'Outline']: i === selected ? OUTLINE : NO_OUTLINE,
        ['tile' + i + 'NewDisplay']: ENTRIES[i] && discoveries.isNew(ENTRIES[i].species) ? 'flex' : 'none' })
    }
  }
  if (outlined !== selected) {
    if (outlined >= 0) Object.assign(book, { ['tile' + outlined + 'Outline']: NO_OUTLINE })
    Object.assign(book, { ['tile' + selected + 'Outline']: OUTLINE })
    outlined = selected
  }
  const entry = ENTRIES[selected]
  const fish = entry ? SPECIES[entry.species] : undefined
  const caught = entry ? profile?.counts[entry.species] ?? 0 : 0
  book.selectedName = '<b>' + (caught > 0 ? fish!.name.toUpperCase() : 'UNDISCOVERED') + '</b>'
  const portrait = sprite(selected)
  book.portrait = portrait.src; book.portraitUvs = portrait.uvs
  book.rarity = '<b>' + (fish?.rarity ?? FUTURE_RARITIES[(selected - 4) % FUTURE_RARITIES.length]) + '</b>'
  book.caught = '<b>Caught:  ' + formatGameNumber(caught) + '</b>'
  book.largest = '<b>Largest:  ' + (entry && caught ? formatGameNumber(profile?.largest[entry.species] ?? 0) : '--') + '</b>'
  book.cashValue = '<b>Coin value:  ' + (fish ? formatGameNumber(fish.mass) : '--') + '</b>'
  book.bestTime = '<b>Best Time:  ' + (entry?.bestTime ?? '--') + '</b>'
  collectionDirty = false; detailsDirty = false
}
