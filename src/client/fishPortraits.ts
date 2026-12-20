import { SPECIES } from '../shared/config'

// The same three sheets serve the book, discovery cards and rotating pickup icons.
// Each 340px cell has a 280px viewport with a transparent guard for rotated corners.
export const FISH_ATLASES = [
  'assets/Images/ui/book/fish-atlas-1.png',
  'assets/Images/ui/book/fish-atlas-2.png',
  'assets/Images/ui/book/fish-atlas-3.png'
]
const CORNERS = [0, 0, 0, 1, 1, 1, 1, 0]
export const PORTRAITS = Array.from({ length: SPECIES.length }, (_, slot) => {
  const cell = slot % 9
  const left = (32 + cell % 3 * 340) / 1024
  const bottom = 1 - (312 + Math.floor(cell / 3) * 340) / 1024
  const src = FISH_ATLASES[Math.floor(slot / 9)]
  return { src, left, bottom, uvs: CORNERS.map((v, i) => (i % 2 ? bottom : left) + v * (280 / 1024)) }
})

export function portraitUvs(slot: number, rotated: readonly number[]): number[] {
  const tile = PORTRAITS[slot]
  return rotated.map((v, i) => (i % 2 ? tile.bottom : tile.left) + v * (280 / 1024))
}
