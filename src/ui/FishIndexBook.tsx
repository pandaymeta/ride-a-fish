/** @jsx ReactEcs.createElement */
import ReactEcs, { UiEntity, Label } from '@dcl/sdk/react-ecs'
import { actions } from '../client/state'
import { GUIDE_BUTTON, INDEX_BOOK, INDEX_RARITY_DIAMOND, MARLIN_CREST, textureReady } from '../client/startupTextures'
import { FishBookTile } from './FishBookTile'
import { MythicRarityText } from '../client/mythicRarityText'

export interface State {
  marlinCrest: 0 | 1 | 3 | 10
  tileRadius: number
  newBadgeFont: number
  tile0NewDisplay: 'none' | 'flex'
  tile1NewDisplay: 'none' | 'flex'
  tile2NewDisplay: 'none' | 'flex'
  tile3NewDisplay: 'none' | 'flex'
  tile4NewDisplay: 'none' | 'flex'
  tile5NewDisplay: 'none' | 'flex'
  tile6NewDisplay: 'none' | 'flex'
  tile7NewDisplay: 'none' | 'flex'
  tile8NewDisplay: 'none' | 'flex'
  tile9NewDisplay: 'none' | 'flex'
  tile10NewDisplay: 'none' | 'flex'
  tile11NewDisplay: 'none' | 'flex'
  tile12NewDisplay: 'none' | 'flex'
  tile13NewDisplay: 'none' | 'flex'
  tile14NewDisplay: 'none' | 'flex'
  tile15NewDisplay: 'none' | 'flex'
  tile16NewDisplay: 'none' | 'flex'
  tile17NewDisplay: 'none' | 'flex'
  tile18NewDisplay: 'none' | 'flex'
  tile19NewDisplay: 'none' | 'flex'
  tile20NewDisplay: 'none' | 'flex'
  tile21NewDisplay: 'none' | 'flex'
  tile22NewDisplay: 'none' | 'flex'
  tile23NewDisplay: 'none' | 'flex'
  tile24NewDisplay: 'none' | 'flex'
  width: number
  height: number
  offsetX: number
  offsetY: number
  nameX: number
  nameY: number
  nameW: number
  nameH: number
  nameFont: number
  portraitX: number
  portraitY: number
  portraitSize: number
  rarityDiamondX: number
  rarityDiamondY: number
  rarityDiamondW: number
  rarityDiamondH: number
  rarityDiamondBackingUvs: number[]
  rarityDiamondColor: { r: number; g: number; b: number; a: number }
  rarityX: number
  rarityY: number
  rarityW: number
  rarityH: number
  rarityFont: number
  titleX: number
  titleY: number
  titleW: number
  titleH: number
  titleFont: number
  discoveryX: number
  discoveryY: number
  discoveryW: number
  discoveryH: number
  discoveryFont: number
  closeX: number
  closeY: number
  closeWidth: number
  closeHeight: number
  closeFont: number
  statIconX: number
  statIconSize: number
  statTextX: number
  statTextW: number
  statH: number
  statFont: number
  cashValueFont: number
  statY0: number
  statY1: number
  statY2: number
  statY3: number
  statDividerY: number
  statDividerX: number
  statDividerW: number
  tileW: number
  tileImageSize: number
  tileImageLeft: number
  selectedStroke: number
  col0: number
  row0: number
  rowH0: number
  rowImageTop0: number
  col1: number
  row1: number
  rowH1: number
  rowImageTop1: number
  col2: number
  row2: number
  rowH2: number
  rowImageTop2: number
  col3: number
  row3: number
  rowH3: number
  rowImageTop3: number
  col4: number
  row4: number
  rowH4: number
  rowImageTop4: number
  selectedName: string
  portrait: string
  rarity: string
  rarityColor: { r: number; g: number; b: number; a: number }
  discovered: string
  caught: string
  largest: string
  cashValue: string
  bestTime: string
  tile0Image: string
  tile0Outline: { r: number; g: number; b: number; a: number }
  tile1Image: string
  tile1Outline: { r: number; g: number; b: number; a: number }
  tile2Image: string
  tile2Outline: { r: number; g: number; b: number; a: number }
  tile3Image: string
  tile3Outline: { r: number; g: number; b: number; a: number }
  tile4Image: string
  tile4Outline: { r: number; g: number; b: number; a: number }
  tile5Image: string
  tile5Outline: { r: number; g: number; b: number; a: number }
  tile6Image: string
  tile6Outline: { r: number; g: number; b: number; a: number }
  tile7Image: string
  tile7Outline: { r: number; g: number; b: number; a: number }
  tile8Image: string
  tile8Outline: { r: number; g: number; b: number; a: number }
  tile9Image: string
  tile9Outline: { r: number; g: number; b: number; a: number }
  tile10Image: string
  tile10Outline: { r: number; g: number; b: number; a: number }
  tile11Image: string
  tile11Outline: { r: number; g: number; b: number; a: number }
  tile12Image: string
  tile12Outline: { r: number; g: number; b: number; a: number }
  tile13Image: string
  tile13Outline: { r: number; g: number; b: number; a: number }
  tile14Image: string
  tile14Outline: { r: number; g: number; b: number; a: number }
  tile15Image: string
  tile15Outline: { r: number; g: number; b: number; a: number }
  tile16Image: string
  tile16Outline: { r: number; g: number; b: number; a: number }
  tile17Image: string
  tile17Outline: { r: number; g: number; b: number; a: number }
  tile18Image: string
  tile18Outline: { r: number; g: number; b: number; a: number }
  tile19Image: string
  tile19Outline: { r: number; g: number; b: number; a: number }
  tile20Image: string
  tile20Outline: { r: number; g: number; b: number; a: number }
  tile21Image: string
  tile21Outline: { r: number; g: number; b: number; a: number }
  tile22Image: string
  tile22Outline: { r: number; g: number; b: number; a: number }
  tile23Image: string
  tile23Outline: { r: number; g: number; b: number; a: number }
  tile24Image: string
  tile24Outline: { r: number; g: number; b: number; a: number }
  portraitUvs: number[]
  tile0Uvs: number[]
  tile1Uvs: number[]
  tile2Uvs: number[]
  tile3Uvs: number[]
  tile4Uvs: number[]
  tile5Uvs: number[]
  tile6Uvs: number[]
  tile7Uvs: number[]
  tile8Uvs: number[]
  tile9Uvs: number[]
  tile10Uvs: number[]
  tile11Uvs: number[]
  tile12Uvs: number[]
  tile13Uvs: number[]
  tile14Uvs: number[]
  tile15Uvs: number[]
  tile16Uvs: number[]
  tile17Uvs: number[]
  tile18Uvs: number[]
  tile19Uvs: number[]
  tile20Uvs: number[]
  tile21Uvs: number[]
  tile22Uvs: number[]
  tile23Uvs: number[]
  tile24Uvs: number[]
}
export const state: State = {
  "width": 1337.6000000000001,
  "height": 752.8000000000001,
  "offsetX": -668.8000000000001,
  "offsetY": -376.40000000000003,
  "nameX": 172.8,
  "nameY": 100,
  "nameW": 436.8,
  "nameH": 57.6,
  "nameFont": 34.4,
  "portraitX": 232,
  "portraitY": 176.8,
  "portraitSize": 288,
  "rarityDiamondX": 167.2,
  "rarityDiamondY": 420.83611111,
  "rarityDiamondW": 28.7375,
  "rarityDiamondH": 32.67361111,
  // Copy the blank parchment immediately beside the baked diamond.
  "rarityDiamondBackingUvs": [0.150390625, 0.3975694444, 0.150390625, 0.4409722222, 0.171875, 0.4409722222, 0.171875, 0.3975694444],
  "rarityDiamondColor": { "r": 0.86, "g": 0.9, "b": 0.95, "a": 1 },
  "rarityX": 196.8,
  "rarityY": 416,
  "rarityW": 144,
  "rarityH": 43.2,
  "rarityFont": 23.200000000000003,
  "titleX": 768,
  "titleY": 51.2,
  "titleW": 408,
  "titleH": 69.60000000000001,
  "titleFont": 56,
  "discoveryX": 798.4000000000001,
  "discoveryY": 116.80000000000001,
  "discoveryW": 360,
  "discoveryH": 36.800000000000004,
  "discoveryFont": 27.200000000000003,
  "closeX": 1248,
  "closeY": 60.800000000000004,
  "closeWidth": 92.8,
  "closeHeight": 72,
  "closeFont": 35.2,
  "statIconX": 168.8,
  "statIconSize": 48,
  "statTextX": 238.4,
  "statTextW": 336.8,
  "statH": 44,
  "statFont": 25.6,
  "cashValueFont": 25.6,
  "statY0": 484,
  "statY1": 536,
  "statY2": 587.2,
  "statY3": 637.6,
  "statDividerY": 681.6,
  "statDividerX": 156.8,
  "statDividerW": 442.40000000000003,
  "tileW": 91.2,
  "tileImageSize": 86.4,
  "tileImageLeft": 0,
  "selectedStroke": 2.4000000000000004,
  "col0": 709.6,
  "row0": 171.20000000000002,
  "rowH0": 91.2,
  "rowImageTop0": 0,
  "col1": 815.2,
  "row1": 275.2,
  "rowH1": 91.2,
  "rowImageTop1": 0,
  "col2": 920.8000000000001,
  "row2": 379.20000000000005,
  "rowH2": 91.2,
  "rowImageTop2": 0,
  "col3": 1026.4,
  "row3": 483.20000000000005,
  "rowH3": 91.2,
  "rowImageTop3": 0,
  "col4": 1132,
  "row4": 587.2,
  "rowH4": 91.2,
  "rowImageTop4": 0,
  "selectedName": "<b>UNDISCOVERED</b>",
  "portrait": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "rarity": "<b>Common</b>",
  "rarityColor": { "r": 0.28, "g": 0.29, "b": 0.32, "a": 1 },
  "discovered": "<b>0 / 25 Discovered</b>",
  "caught": "<b>Caught:  0</b>",
  "largest": "<b>Largest:  --</b>",
  "cashValue": "<b>Coins:  --</b>",
  "bestTime": "<b>Best Time:  --</b>",
  "tile0Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile0Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 1
  },
  "tile1Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile1Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile2Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile2Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile3Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile3Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile4Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile4Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile5Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile5Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile6Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile6Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile7Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile7Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile8Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile8Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile9Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile9Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile10Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile10Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile11Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile11Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile12Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile12Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile13Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile13Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile14Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile14Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile15Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile15Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile16Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile16Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile17Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile17Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile18Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile18Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile19Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile19Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile20Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile20Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile21Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile21Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile22Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile22Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile23Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile23Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "tile24Image": "assets/Images/ui/book/fish-silhouettes-uniform.png",
  "tile24Outline": {
    "r": 0.4,
    "g": 0.24,
    "b": 0.11,
    "a": 0
  },
  "portraitUvs": [
    0,
    0.75,
    0,
    1,
    0.125,
    1,
    0.125,
    0.75
  ],
  "tile0Uvs": [
    0,
    0.75,
    0,
    1,
    0.125,
    1,
    0.125,
    0.75
  ],
  "tile1Uvs": [
    0.125,
    0.75,
    0.125,
    1,
    0.25,
    1,
    0.25,
    0.75
  ],
  "tile2Uvs": [
    0.25,
    0.75,
    0.25,
    1,
    0.375,
    1,
    0.375,
    0.75
  ],
  "tile3Uvs": [
    0.375,
    0.75,
    0.375,
    1,
    0.5,
    1,
    0.5,
    0.75
  ],
  "tile4Uvs": [
    0.5,
    0.75,
    0.5,
    1,
    0.625,
    1,
    0.625,
    0.75
  ],
  "tile5Uvs": [
    0.625,
    0.75,
    0.625,
    1,
    0.75,
    1,
    0.75,
    0.75
  ],
  "tile6Uvs": [
    0.75,
    0.75,
    0.75,
    1,
    0.875,
    1,
    0.875,
    0.75
  ],
  "tile7Uvs": [
    0.875,
    0.75,
    0.875,
    1,
    1,
    1,
    1,
    0.75
  ],
  "tile8Uvs": [
    0,
    0.5,
    0,
    0.75,
    0.125,
    0.75,
    0.125,
    0.5
  ],
  "tile9Uvs": [
    0.125,
    0.5,
    0.125,
    0.75,
    0.25,
    0.75,
    0.25,
    0.5
  ],
  "tile10Uvs": [
    0.25,
    0.5,
    0.25,
    0.75,
    0.375,
    0.75,
    0.375,
    0.5
  ],
  "tile11Uvs": [
    0.375,
    0.5,
    0.375,
    0.75,
    0.5,
    0.75,
    0.5,
    0.5
  ],
  "tile12Uvs": [
    0.5,
    0.5,
    0.5,
    0.75,
    0.625,
    0.75,
    0.625,
    0.5
  ],
  "tile13Uvs": [
    0.625,
    0.5,
    0.625,
    0.75,
    0.75,
    0.75,
    0.75,
    0.5
  ],
  "tile14Uvs": [
    0.75,
    0.5,
    0.75,
    0.75,
    0.875,
    0.75,
    0.875,
    0.5
  ],
  "tile15Uvs": [
    0.875,
    0.5,
    0.875,
    0.75,
    1,
    0.75,
    1,
    0.5
  ],
  "tile16Uvs": [
    0,
    0.25,
    0,
    0.5,
    0.125,
    0.5,
    0.125,
    0.25
  ],
  "tile17Uvs": [
    0.125,
    0.25,
    0.125,
    0.5,
    0.25,
    0.5,
    0.25,
    0.25
  ],
  "tile18Uvs": [
    0.25,
    0.25,
    0.25,
    0.5,
    0.375,
    0.5,
    0.375,
    0.25
  ],
  "tile19Uvs": [
    0.375,
    0.25,
    0.375,
    0.5,
    0.5,
    0.5,
    0.5,
    0.25
  ],
  "tile20Uvs": [
    0.5,
    0.25,
    0.5,
    0.5,
    0.625,
    0.5,
    0.625,
    0.25
  ],
  "tile21Uvs": [
    0.625,
    0.25,
    0.625,
    0.5,
    0.75,
    0.5,
    0.75,
    0.25
  ],
  "tile22Uvs": [
    0.75,
    0.25,
    0.75,
    0.5,
    0.875,
    0.5,
    0.875,
    0.25
  ],
  "tile23Uvs": [
    0.875,
    0.25,
    0.875,
    0.5,
    1,
    0.5,
    1,
    0.25
  ],
  "tile24Uvs": [
    0,
    0,
    0,
    0.25,
    0.125,
    0.25,
    0.125,
    0
  ],
  "newBadgeFont": 16,
  "tile0NewDisplay": "none",
  "tile1NewDisplay": "none",
  "tile2NewDisplay": "none",
  "tile3NewDisplay": "none",
  "tile4NewDisplay": "none",
  "tile5NewDisplay": "none",
  "tile6NewDisplay": "none",
  "tile7NewDisplay": "none",
  "tile8NewDisplay": "none",
  "tile9NewDisplay": "none",
  "tile10NewDisplay": "none",
  "tile11NewDisplay": "none",
  "tile12NewDisplay": "none",
  "tile13NewDisplay": "none",
  "tile14NewDisplay": "none",
  "tile15NewDisplay": "none",
  "tile16NewDisplay": "none",
  "tile17NewDisplay": "none",
  "tile18NewDisplay": "none",
  "tile19NewDisplay": "none",
  "tile20NewDisplay": "none",
  "tile21NewDisplay": "none",
  "tile22NewDisplay": "none",
  "tile23NewDisplay": "none",
  "tile24NewDisplay": "none",
  "tileRadius": 12.8,
  "marlinCrest": 0
}

/** @ui-action */
function closeBook() { actions.closeIndex() }

/** @ui-component */
export function FishIndexBook() {
  return <UiEntity uiTransform={{ width: state.width, height: state.height, positionType: 'absolute', position: { left: '50%', top: '50%' }, margin: { left: state.offsetX, top: state.offsetY }, overflow: 'visible', pointerFilter: 'block' }}
    uiBackground={textureReady(INDEX_BOOK) ? { texture: { src: INDEX_BOOK }, textureMode: 'stretch' }
      : { color: { r: .99, g: .86, b: .69, a: 1 } }}>
    <Label value={state.selectedName} font="sans-serif" fontSize={state.nameFont} color={{ r: 0.27, g: 0.13, b: 0.075, a: 1 }} textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: state.nameW, height: state.nameH, positionType: 'absolute', position: { left: state.nameX, top: state.nameY }, pointerFilter: 'none' }} />
    {textureReady(state.portrait)
      ? <UiEntity uiTransform={{ width: state.portraitSize, height: state.portraitSize, positionType: 'absolute', position: { left: state.portraitX, top: state.portraitY }, pointerFilter: 'none' }} uiBackground={{ texture: { src: state.portrait }, textureMode: 'stretch', uvs: state.portraitUvs }} />
      : <Label value="<b>?</b>" font="sans-serif" fontSize={state.portraitSize * .35} color={{ r: .4, g: .24, b: .11, a: 1 }} textAlign="middle-center"
          uiTransform={{ width: state.portraitSize, height: state.portraitSize, positionType: 'absolute', position: { left: state.portraitX, top: state.portraitY }, pointerFilter: 'none' }} />}
    {state.marlinCrest > 0 && textureReady(MARLIN_CREST) &&
      <UiEntity uiTransform={{ width: state.portraitSize * .38, positionType: 'absolute',
        position: { left: state.portraitX + state.portraitSize * .935, top: state.portraitY + state.portraitSize * .06 },
        flexDirection: 'column', alignItems: 'center', pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: state.portraitSize * .20, height: state.portraitSize * .20, pointerFilter: 'none' }}
          uiBackground={{ texture: { src: MARLIN_CREST }, textureMode: 'stretch' }} />
        {state.marlinCrest >= 3 && <Label value={'<b>' + state.marlinCrest + '+ catches</b>'} font="sans-serif"
          fontSize={state.rarityFont * .68} textAlign="middle-center" textWrap="nowrap" color={{ r: .31, g: .16, b: .22, a: 1 }}
          uiTransform={{ width: '100%', height: state.rarityH * .5, pointerFilter: 'none' }} />}
      </UiEntity>}
    {textureReady(INDEX_BOOK) && textureReady(INDEX_RARITY_DIAMOND) &&
      <UiEntity uiTransform={{ width: state.rarityDiamondW, height: state.rarityDiamondH, positionType: 'absolute',
        position: { left: state.rarityDiamondX, top: state.rarityDiamondY }, pointerFilter: 'none' }}
        uiBackground={{ texture: { src: INDEX_BOOK }, textureMode: 'stretch', uvs: state.rarityDiamondBackingUvs }}>
        <UiEntity uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }}
          uiBackground={{ texture: { src: INDEX_RARITY_DIAMOND }, textureMode: 'stretch', color: state.rarityDiamondColor }} />
      </UiEntity>}
    <UiEntity uiTransform={{ width: state.rarityW, height: state.rarityH, positionType: 'absolute',
      position: { left: state.rarityX, top: state.rarityY }, alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}>
      {state.rarity === '<b>Mythic</b>' ? <MythicRarityText panel="index" fontSize={state.rarityFont} />
        : <Label value={state.rarity} font="sans-serif" fontSize={state.rarityFont} color={state.rarityColor}
          textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }} />}
    </UiEntity>
    <Label value={"<b>FISH INDEX</b>"} font="sans-serif" fontSize={state.titleFont} color={{ r: 0.27, g: 0.13, b: 0.075, a: 1 }} textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: state.titleW, height: state.titleH, positionType: 'absolute', position: { left: state.titleX, top: state.titleY }, pointerFilter: 'none' }} />
    <Label value={state.discovered} font="sans-serif" fontSize={state.discoveryFont} color={{ r: 0.27, g: 0.13, b: 0.075, a: 1 }} textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: state.discoveryW, height: state.discoveryH, positionType: 'absolute', position: { left: state.discoveryX, top: state.discoveryY }, pointerFilter: 'none' }} />
    <UiEntity uiTransform={{ width: state.statIconSize, height: state.statH, positionType: 'absolute', position: { left: state.statIconX, top: state.statY0 }, pointerFilter: 'none' }} uiBackground={{ texture: { src: 'assets/Images/ui/book/stat-hook.png' }, textureMode: 'stretch' }} />
    <Label value={state.caught} font="sans-serif" fontSize={state.statFont} color={{ r: 0.27, g: 0.13, b: 0.075, a: 1 }} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: state.statTextW, height: state.statH, positionType: 'absolute', position: { left: state.statTextX, top: state.statY0 }, pointerFilter: 'none' }} />
    <UiEntity uiTransform={{ width: state.statIconSize, height: state.statH, positionType: 'absolute', position: { left: state.statIconX, top: state.statY1 }, pointerFilter: 'none' }} uiBackground={{ texture: { src: 'assets/Images/ui/book/stat-ruler.png' }, textureMode: 'stretch' }} />
    <Label value={state.largest} font="sans-serif" fontSize={state.statFont} color={{ r: 0.27, g: 0.13, b: 0.075, a: 1 }} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: state.statTextW, height: state.statH, positionType: 'absolute', position: { left: state.statTextX, top: state.statY1 }, pointerFilter: 'none' }} />
    <UiEntity uiTransform={{ width: state.statIconSize, height: state.statH, positionType: 'absolute', position: { left: state.statIconX, top: state.statY2 }, pointerFilter: 'none' }} uiBackground={{ texture: { src: 'assets/Images/ui/book/stat-coin.png' }, textureMode: 'stretch' }} />
    <Label value={state.cashValue} font="sans-serif" fontSize={state.cashValueFont} color={{ r: 0.27, g: 0.13, b: 0.075, a: 1 }} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: state.statTextW, height: state.statH, positionType: 'absolute', position: { left: state.statTextX, top: state.statY2 }, pointerFilter: 'none' }} />
    <UiEntity uiTransform={{ width: state.statIconSize, height: state.statH, positionType: 'absolute', position: { left: state.statIconX, top: state.statY3 }, pointerFilter: 'none' }} uiBackground={{ texture: { src: 'assets/Images/ui/book/stat-clock.png' }, textureMode: 'stretch' }} />
    <Label value={state.bestTime} font="sans-serif" fontSize={state.statFont} color={{ r: 0.27, g: 0.13, b: 0.075, a: 1 }} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: state.statTextW, height: state.statH, positionType: 'absolute', position: { left: state.statTextX, top: state.statY3 }, pointerFilter: 'none' }} />
    <UiEntity uiTransform={{ width: state.statDividerW, height: 1, positionType: 'absolute', position: { left: state.statDividerX, top: state.statDividerY }, pointerFilter: 'none' }} uiBackground={{ color: { r: .57, g: .34, b: .17, a: .45 } }} />
    <FishBookTile left={state.col0} top={state.row0} slot={0} width={state.tileW} height={state.rowH0} image={state.tile0Image} uvs={state.tile0Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop0} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile0Outline} newDisplay={state.tile0NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col1} top={state.row0} slot={1} width={state.tileW} height={state.rowH0} image={state.tile1Image} uvs={state.tile1Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop0} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile1Outline} newDisplay={state.tile1NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col2} top={state.row0} slot={2} width={state.tileW} height={state.rowH0} image={state.tile2Image} uvs={state.tile2Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop0} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile2Outline} newDisplay={state.tile2NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col3} top={state.row0} slot={3} width={state.tileW} height={state.rowH0} image={state.tile3Image} uvs={state.tile3Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop0} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile3Outline} newDisplay={state.tile3NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col4} top={state.row0} slot={4} width={state.tileW} height={state.rowH0} image={state.tile4Image} uvs={state.tile4Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop0} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile4Outline} newDisplay={state.tile4NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col0} top={state.row1} slot={5} width={state.tileW} height={state.rowH1} image={state.tile5Image} uvs={state.tile5Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop1} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile5Outline} newDisplay={state.tile5NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col1} top={state.row1} slot={6} width={state.tileW} height={state.rowH1} image={state.tile6Image} uvs={state.tile6Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop1} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile6Outline} newDisplay={state.tile6NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col2} top={state.row1} slot={7} width={state.tileW} height={state.rowH1} image={state.tile7Image} uvs={state.tile7Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop1} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile7Outline} newDisplay={state.tile7NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col3} top={state.row1} slot={8} width={state.tileW} height={state.rowH1} image={state.tile8Image} uvs={state.tile8Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop1} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile8Outline} newDisplay={state.tile8NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col4} top={state.row1} slot={9} width={state.tileW} height={state.rowH1} image={state.tile9Image} uvs={state.tile9Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop1} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile9Outline} newDisplay={state.tile9NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col0} top={state.row2} slot={10} width={state.tileW} height={state.rowH2} image={state.tile10Image} uvs={state.tile10Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop2} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile10Outline} newDisplay={state.tile10NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col1} top={state.row2} slot={11} width={state.tileW} height={state.rowH2} image={state.tile11Image} uvs={state.tile11Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop2} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile11Outline} newDisplay={state.tile11NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col2} top={state.row2} slot={12} width={state.tileW} height={state.rowH2} image={state.tile12Image} uvs={state.tile12Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop2} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile12Outline} newDisplay={state.tile12NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col3} top={state.row2} slot={13} width={state.tileW} height={state.rowH2} image={state.tile13Image} uvs={state.tile13Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop2} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile13Outline} newDisplay={state.tile13NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col4} top={state.row2} slot={14} width={state.tileW} height={state.rowH2} image={state.tile14Image} uvs={state.tile14Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop2} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile14Outline} newDisplay={state.tile14NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col0} top={state.row3} slot={15} width={state.tileW} height={state.rowH3} image={state.tile15Image} uvs={state.tile15Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop3} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile15Outline} newDisplay={state.tile15NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col1} top={state.row3} slot={16} width={state.tileW} height={state.rowH3} image={state.tile16Image} uvs={state.tile16Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop3} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile16Outline} newDisplay={state.tile16NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col2} top={state.row3} slot={17} width={state.tileW} height={state.rowH3} image={state.tile17Image} uvs={state.tile17Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop3} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile17Outline} newDisplay={state.tile17NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col3} top={state.row3} slot={18} width={state.tileW} height={state.rowH3} image={state.tile18Image} uvs={state.tile18Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop3} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile18Outline} newDisplay={state.tile18NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col4} top={state.row3} slot={19} width={state.tileW} height={state.rowH3} image={state.tile19Image} uvs={state.tile19Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop3} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile19Outline} newDisplay={state.tile19NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col0} top={state.row4} slot={20} width={state.tileW} height={state.rowH4} image={state.tile20Image} uvs={state.tile20Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop4} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile20Outline} newDisplay={state.tile20NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col1} top={state.row4} slot={21} width={state.tileW} height={state.rowH4} image={state.tile21Image} uvs={state.tile21Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop4} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile21Outline} newDisplay={state.tile21NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col2} top={state.row4} slot={22} width={state.tileW} height={state.rowH4} image={state.tile22Image} uvs={state.tile22Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop4} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile22Outline} newDisplay={state.tile22NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col3} top={state.row4} slot={23} width={state.tileW} height={state.rowH4} image={state.tile23Image} uvs={state.tile23Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop4} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile23Outline} newDisplay={state.tile23NewDisplay} newFont={state.newBadgeFont} />
    <FishBookTile left={state.col4} top={state.row4} slot={24} width={state.tileW} height={state.rowH4} image={state.tile24Image} uvs={state.tile24Uvs} imageSize={state.tileImageSize} imageLeft={state.tileImageLeft} imageTop={state.rowImageTop4} stroke={state.selectedStroke} radius={state.tileRadius} outline={state.tile24Outline} newDisplay={state.tile24NewDisplay} newFont={state.newBadgeFont} />
    <UiEntity uiTransform={{ width: state.closeWidth, height: state.closeHeight, positionType: 'absolute', position: { left: state.closeX, top: state.closeY }, overflow: 'visible' }}
      uiBackground={textureReady(GUIDE_BUTTON) ? { texture: { src: GUIDE_BUTTON }, textureMode: 'stretch', color: { r: .75, g: .28, b: .25, a: 1 }, uvs: [.68, 0, .68, 1, 1, 1, 1, 0] }
        : { color: { r: .75, g: .28, b: .25, a: 1 } }} onMouseDown={() => closeBook()}>
      <Label value="<b>X</b>" font="sans-serif" fontSize={state.closeFont} color={{ r: 1, g: .94, b: .8, a: 1 }} textAlign="middle-center" textWrap="nowrap"
        uiTransform={{ width: state.closeWidth, height: state.closeHeight, positionType: 'absolute', position: { left: 0, top: 0 }, pointerFilter: 'none' }} />
    </UiEntity>
  </UiEntity>
}
