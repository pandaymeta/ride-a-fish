export const MYTHIC_RARITY_RAINBOW_TEXTURE = 'assets/Images/ui/mythic-rarity-rainbow.png'
export const MYTHIC_RARITY_TEXT_TEXTURE = 'assets/Images/ui/mythic-rarity-text.png'

const LOOP_MS = 8000
const COLUMNS = 4
const ROWS = 32
const TILE_WIDTH = 256
const TILE_HEIGHT = 32
const FRAMES = COLUMNS * ROWS

export function mythicRainbowFrame(): number {
  return Math.floor((Date.now() % LOOP_MS) * FRAMES / LOOP_MS)
}

export function mythicRainbowUvs(frame: number, tileWidth = TILE_WIDTH, rows = ROWS): number[] {
  // Inset half a texel so bilinear filtering stays inside the rounded tile.
  const column = frame % COLUMNS
  const row = Math.floor(frame / COLUMNS)
  const left = (column + .5 / tileWidth) / COLUMNS
  const right = (column + 1 - .5 / tileWidth) / COLUMNS
  const top = 1 - (row + .5 / TILE_HEIGHT) / rows
  const bottom = 1 - (row + 1 - .5 / TILE_HEIGHT) / rows
  return [left, bottom, left, top, right, top, right, bottom]
}
