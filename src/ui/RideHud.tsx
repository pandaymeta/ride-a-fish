/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { actions } from '../client/state'
import { COIN_TEXTURE, INDEX_ICON, textureReady } from '../client/startupTextures'
import { OnlineRankRow } from './OnlineRankRow'
import { ArcadeText } from '../client/arcadeText'
import { OceanZoneHud } from './OceanZoneHud'

export interface State {
  limeTitle: string; limeTitleSize: number; limePanelUvs: number[]; limeMetric: string; limeRarity: string
  limeTint: { r: number; g: number; b: number; a: number }; limePanel: { r: number; g: number; b: number; a: number }; limeRarityColor: { r: number; g: number; b: number; a: number }
  pufferTitle: string; pufferTitleSize: number; pufferPanelUvs: number[]; pufferMetric: string; pufferRarity: string
  pufferTint: { r: number; g: number; b: number; a: number }; pufferPanel: { r: number; g: number; b: number; a: number }; pufferRarityColor: { r: number; g: number; b: number; a: number }
  tunaTitle: string; tunaTitleSize: number; tunaPanelUvs: number[]; tunaMetric: string; tunaRarity: string
  tunaTint: { r: number; g: number; b: number; a: number }; tunaPanel: { r: number; g: number; b: number; a: number }; tunaRarityColor: { r: number; g: number; b: number; a: number }
  grouperTitle: string; grouperTitleSize: number; grouperPanelUvs: number[]; grouperMetric: string; grouperRarity: string
  grouperTint: { r: number; g: number; b: number; a: number }; grouperPanel: { r: number; g: number; b: number; a: number }; grouperRarityColor: { r: number; g: number; b: number; a: number }
  sharkTitle: string; sharkTitleSize: number; sharkPanelUvs: number[]; sharkMetric: string; sharkRarity: string
  sharkTint: { r: number; g: number; b: number; a: number }; sharkPanel: { r: number; g: number; b: number; a: number }; sharkRarityColor: { r: number; g: number; b: number; a: number }
  headerScale: number; ranksVisible: boolean; ranksTop: number; ranksHeight: number
  rank4Display: 'flex' | 'none'; rank4Label: string
  rank1Name: string; rank1Size: string; rank1NameFont: number; rank1SizeFont: number; rank1You: boolean
  rank2Name: string; rank2Size: string; rank2NameFont: number; rank2SizeFont: number; rank2You: boolean
  rank3Name: string; rank3Size: string; rank3NameFont: number; rank3SizeFont: number; rank3You: boolean
  rank4Name: string; rank4Size: string; rank4NameFont: number; rank4SizeFont: number; rank4You: boolean
  cash: string; cashFontSize: number; cashIconSize: number; collectionFontSize: number; indexIconSize: number
  cashRight: number; cashTop: number; cashTextWidth: number; indexRight: number; indexTop: number
  cashTint: { r: number; g: number; b: number; a: number }; indexTint: { r: number; g: number; b: number; a: number }
  phase: string; mass: string; collection: string; save: string; notice: string; result: string
  best: string; lime: string; puffer: string; tuna: string; grouper: string; shark: string
  indexProgress: string; indexFooter: string; indexBest: string
  indexNewCount: string; indexNewDisplay: 'none' | 'flex'
  skinChoice: string; clownfishChoice: string; amberChoice: string
  boardingMessage: string; boardingDisplay: 'none' | 'flex'; indexDisplay: 'flex' | 'none'; shopOpen: boolean
}
export const state: State = {
  limeTitle: '???', limeTitleSize: 36, limePanelUvs: [0.673828125,0.048828125,0.673828125,0.326171875,0.951171875,0.326171875,0.951171875,0.048828125], limeMetric: '--', limeRarity: 'Common',
  limeTint: { r: 0, g: 0, b: 0, a: 1 }, limePanel: { r: 1, g: 1, b: 1, a: 1 }, limeRarityColor: { r: 0.9, g: 0.95, b: 1, a: 1 },
  pufferTitle: '???', pufferTitleSize: 36, pufferPanelUvs: [0.673828125,0.048828125,0.673828125,0.326171875,0.951171875,0.326171875,0.951171875,0.048828125], pufferMetric: '--', pufferRarity: 'Uncommon',
  pufferTint: { r: 0, g: 0, b: 0, a: 1 }, pufferPanel: { r: 1, g: 1, b: 1, a: 1 }, pufferRarityColor: { r: 0.9, g: 0.95, b: 1, a: 1 },
  tunaTitle: '???', tunaTitleSize: 36, tunaPanelUvs: [0.673828125,0.048828125,0.673828125,0.326171875,0.951171875,0.326171875,0.951171875,0.048828125], tunaMetric: '--', tunaRarity: 'Rare',
  tunaTint: { r: 0, g: 0, b: 0, a: 1 }, tunaPanel: { r: 1, g: 1, b: 1, a: 1 }, tunaRarityColor: { r: 0.9, g: 0.95, b: 1, a: 1 },
  grouperTitle: '???', grouperTitleSize: 36, grouperPanelUvs: [0.673828125,0.048828125,0.673828125,0.326171875,0.951171875,0.326171875,0.951171875,0.048828125], grouperMetric: '36', grouperRarity: 'Epic',
  grouperTint: { r: 0, g: 0, b: 0, a: 1 }, grouperPanel: { r: 1, g: 1, b: 1, a: 1 }, grouperRarityColor: { r: 0.9, g: 0.95, b: 1, a: 1 },
  sharkTitle: '???', sharkTitleSize: 36, sharkPanelUvs: [0.673828125,0.048828125,0.673828125,0.326171875,0.951171875,0.326171875,0.951171875,0.048828125], sharkMetric: '--', sharkRarity: 'Secret',
  sharkTint: { r: 0, g: 0, b: 0, a: 1 }, sharkPanel: { r: 1, g: 1, b: 1, a: 1 }, sharkRarityColor: { r: 0.9, g: 0.95, b: 1, a: 1 },
  headerScale: 1, ranksVisible: false, ranksTop: 18, ranksHeight: 111,
  rank4Display: 'none', rank4Label: '',
  rank1Name: '-', rank1Size: '-', rank1NameFont: 21, rank1SizeFont: 23, rank1You: false,
  rank2Name: '-', rank2Size: '-', rank2NameFont: 21, rank2SizeFont: 23, rank2You: false,
  rank3Name: '-', rank3Size: '-', rank3NameFont: 21, rank3SizeFont: 23, rank3You: false,
  rank4Name: '-', rank4Size: '-', rank4NameFont: 21, rank4SizeFont: 23, rank4You: false,
  cash: '0', cashFontSize: 35, cashIconSize: 46, collectionFontSize: 22, indexIconSize: 56,
  cashRight: 592, cashTop: 18, cashTextWidth: 152, indexRight: 500, indexTop: 18,
  cashTint: { r: 0.06, g: 0.24, b: 0.13, a: 0.98 }, indexTint: { r: 0.27, g: 0.8, b: 0.96, a: 1 },
  phase: 'Welcome to Ride A Fish', mass: 'Walk to your fish at the dock',
  collection: 'Fish Index  0 / 25', save: 'Connecting to the sea…',
  notice: 'Collect fish. Avoid the shark and bigger players.', result: '', best: 'Personal best  0',
  lime: '???',
  puffer: '???',
  tuna: '???',
  grouper: '???  ·  Your starter fish is at the dock.',
  shark: '???',
  indexProgress: '0/25', indexFooter: '0 / 25 COLLECTED', indexBest: 'PERSONAL BEST 0',
  indexNewCount: '0', indexNewDisplay: 'none',
  skinChoice: 'Selected: Clownfish', clownfishChoice: 'Clownfish  SELECTED', amberChoice: 'Amber Darter',
  boardingMessage: '', boardingDisplay: 'none', indexDisplay: 'none', shopOpen: false
}


/** @ui-action */
function toggleIndex() { actions.toggleIndex() }
/** @ui-action */
function closeIndex() { state.indexDisplay = 'none' }

export function RideHud({ showZone = true }: { showZone?: boolean } = {}) {
  const s = state.headerScale
  // Centre the scaled book in the original 96 x 92 tap area.
  const bookInsetX = 48 - 40 * s, bookInsetY = 46 - 34 * s
  return <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, pointerFilter: 'none' }}>
    {showZone && <OceanZoneHud headerScale={s} />}
    <UiEntity uiTransform={{ width: 560, height: 40, positionType: 'absolute', position: { left: '50%', bottom: 28 }, margin: { left: -280 }, display: state.boardingDisplay, pointerFilter: 'none' }}>
      <ArcadeText value={state.boardingMessage} display={state.boardingDisplay} width={560} height={40} fontSize={22} />
    </UiEntity>
    <UiEntity uiTransform={{ display: state.ranksVisible ? 'flex' : 'none', width: 330 * s, height: state.ranksHeight,
      flexDirection: 'column', padding: { top: 5 * s, bottom: 5 * s, left: 7 * s, right: 7 * s }, positionType: 'absolute',
      position: { right: 18, top: state.ranksTop }, borderRadius: 14 * s, pointerFilter: 'none' }}
      uiBackground={{ color: { r: .105, g: .075, b: .065, a: .75 } }}>
      <OnlineRankRow scale={s} rank="#1" first={true} color={{ r: 1, g: .81, b: .32, a: 1 }} you={state.rank1You}
        player={state.rank1Name} size={state.rank1Size} nameFont={state.rank1NameFont} sizeFont={state.rank1SizeFont} />
      <OnlineRankRow scale={s} rank="#2" color={{ r: .92, g: .92, b: .94, a: 1 }} you={state.rank2You}
        player={state.rank2Name} size={state.rank2Size} nameFont={state.rank2NameFont} sizeFont={state.rank2SizeFont} />
      <OnlineRankRow scale={s} rank="#3" color={{ r: .97, g: .60, b: .32, a: 1 }} you={state.rank3You}
        player={state.rank3Name} size={state.rank3Size} nameFont={state.rank3NameFont} sizeFont={state.rank3SizeFont} />
      <UiEntity uiTransform={{ display: state.rank4Display, width: 316 * s, height: 36 * s, margin: { top: 3 * s },
        alignItems: 'center', justifyContent: 'center', pointerFilter: 'none' }}>
        <OnlineRankRow scale={s} rank={state.rank4Label} personal={true} color={{ r: 1, g: .81, b: .32, a: 1 }} you={state.rank4You}
          player={state.rank4Name} size={state.rank4Size} nameFont={state.rank4NameFont} sizeFont={state.rank4SizeFont} />
      </UiEntity>
    </UiEntity>
    <UiEntity uiTransform={{ width: 218 * s, height: 68 * s, positionType: 'absolute', position: { right: state.cashRight, top: state.cashTop },
      borderWidth: 2 * s, borderRadius: 16 * s, borderColor: { r: .95, g: .72, b: .38, a: 1 },
      flexDirection: 'row', justifyContent: 'center', alignItems: 'center', pointerFilter: 'none' }}
      uiBackground={{ color: { r: .23, g: .135, b: .1, a: .96 } }}>
      <UiEntity uiTransform={{ width: 56 * s, height: 64 * s, flexShrink: 0, justifyContent: 'center', alignItems: 'center', pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ width: state.cashIconSize * s, height: state.cashIconSize * s, flexShrink: 0, pointerFilter: 'none' }}
          uiBackground={{ texture: { src: COIN_TEXTURE, wrapMode: 'clamp', filterMode: 'tri-linear' }, textureMode: 'stretch' }} />
      </UiEntity>
      <Label value={`<b>${state.cash}</b>`} font="sans-serif" fontSize={state.cashFontSize * s}
        color={{ r: 1, g: .8, b: .34, a: 1 }} textAlign="middle-center" textWrap="nowrap"
        uiTransform={{ width: state.cashTextWidth * s, height: 64 * s, margin: { right: 6 * s }, pointerFilter: 'none' }} />
    </UiEntity>
    <UiEntity uiTransform={{ width: 96, height: 92, positionType: 'absolute', position: { right: state.indexRight, top: state.indexTop },
      margin: { right: -bookInsetX, top: -bookInsetY }, alignItems: 'center', justifyContent: 'center', pointerFilter: 'block' }} onMouseDown={() => toggleIndex()}>
      <UiEntity uiTransform={{ width: 80 * s, height: 68 * s, positionType: 'absolute', position: { left: bookInsetX, top: bookInsetY },
        borderWidth: 1.5 * s, borderRadius: 15 * s, borderColor: { r: 1, g: .79, b: .32, a: 1 },
        justifyContent: 'center', alignItems: 'center', pointerFilter: 'none' }}
        uiBackground={{ color: { r: .23, g: .135, b: .085, a: 1 } }} />
      {textureReady(INDEX_ICON)
        ? <UiEntity uiTransform={{ width: state.indexIconSize * s, height: state.indexIconSize * s, flexShrink: 0, pointerFilter: 'none' }}
            uiBackground={{ texture: { src: INDEX_ICON, wrapMode: 'clamp', filterMode: 'tri-linear' }, textureMode: 'stretch' }} />
        : <ArcadeText font="sans-serif" value="Index" width={76} height={44} fontSize={18} />}
      <UiEntity uiTransform={{ width: 30 * s, height: 30 * s, positionType: 'absolute', position: { right: bookInsetX - 8 * s, top: bookInsetY - 9 * s },
        borderRadius: 15 * s, display: state.indexNewDisplay, pointerFilter: 'none' }}
        uiBackground={{ color: { r: .92, g: .025, b: .055, a: 1 } }}>
        <Label value={`<b>${state.indexNewCount}</b>`} font="sans-serif" fontSize={19 * s}
          textAlign="middle-center" textWrap="nowrap" color={{ r: 1, g: 1, b: 1, a: 1 }}
          uiTransform={{ width: 30 * s, height: 30 * s, pointerFilter: 'none' }} />
      </UiEntity>
    </UiEntity>
  </UiEntity>
}
