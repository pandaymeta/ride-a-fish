/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { ArcadeText } from '../client/arcadeText'
import { HUD_SYMBOLS } from '../client/startupTextures'

const CREAM = { r: 1, g: .96, b: .87, a: 1 }
const CROWN = [0, 0, 0, .5, .5, .5, .5, 0]
const POINTER = [.5, 0, .5, .5, 1, .5, 1, 0]

/** @ui-component */
export function OnlineRankRow(props: {
  color?: { r: number; g: number; b: number; a: number }
  first?: boolean; personal?: boolean; you?: boolean; scale?: number
  rank?: string; player?: string; size?: string; nameFont?: number; sizeFont?: number
}) {
  const ink = props.first ? props.color : CREAM
  const s = props.scale ?? 1
  const height = 33 * s
  return <UiEntity uiTransform={{ width: 306 * s, height, flexDirection: 'row', alignSelf: 'center', alignItems: 'center',
    margin: { top: props.first || props.personal ? 0 : s }, pointerFilter: 'none' }}>
    <UiEntity uiTransform={{ width: 24 * s, height: 24 * s, pointerFilter: 'none' }}>
      {(props.first || props.personal) && <UiEntity uiTransform={{ width: 24 * s, height: 24 * s, pointerFilter: 'none' }}
        uiBackground={{ texture: { src: HUD_SYMBOLS }, textureMode: 'stretch', uvs: props.first ? CROWN : POINTER }} />}
    </UiEntity>
    <ArcadeText value={props.rank ?? ''} width={42 * s} height={height} font="sans-serif" outline="shadow"
      fontSize={((props.rank?.length ?? 0) > 3 ? 14 : 19) * s} color={props.color} />
    <UiEntity uiTransform={{ width: (props.you ? 103 : 137) * s, margin: { left: 3 * s }, height, overflow: 'hidden', pointerFilter: 'none' }}>
      <ArcadeText value={props.player ?? ''} width="100%" height={height} font="sans-serif" outline="shadow"
        fontSize={props.nameFont ?? 19} color={ink} align="left" />
    </UiEntity>
    {props.you && <UiEntity uiTransform={{ width: 34 * s, height: 18 * s, borderRadius: 6 * s, pointerFilter: 'none' }}
      uiBackground={{ color: { r: 1, g: .81, b: .32, a: 1 } }}>
      <Label value="<b>YOU</b>" font="sans-serif" fontSize={12 * s} textAlign="middle-center" textWrap="nowrap"
        color={{ r: .22, g: .13, b: .09, a: 1 }} uiTransform={{ width: 34 * s, height: 18 * s, pointerFilter: 'none' }} />
    </UiEntity>}
    <ArcadeText value={props.size ?? ''} width={100 * s} height={height} font="sans-serif" outline="shadow"
      fontSize={props.sizeFont ?? 20} color={ink} align="right" />
  </UiEntity>
}
