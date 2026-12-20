/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { isMobile } from '@dcl/sdk/platform'
import { ArcadeText } from '../client/arcadeText'
import { HUD_SYMBOLS, MYTHIC_HUNT_BANNER } from '../client/startupTextures'
import { DANGER_ZONE, OUTSIDE_ZONE, SAFE_ZONE } from '../shared/oceanZones'
import { useInteraction } from './interaction'

const SAFE_ICON = [0, .5, 0, 1, .5, 1, .5, .5]
const WARNING_ICON = [.5, .5, .5, 1, 1, 1, 1, .5]
const CREAM = { r: 1, g: .96, b: .87, a: 1 }
const HUNT_NAVY = { r: .06, g: .11, b: .39, a: 1 }
const CLOCK_YELLOW = { r: 1, g: .93, b: 0, a: 1 }
const HUNT_BACKGROUND = {
  texture: { src: MYTHIC_HUNT_BANNER, wrapMode: 'clamp', filterMode: 'bi-linear' }, textureMode: 'stretch'
} as const
export const MYTHIC_NOTICE_WIDTH = 608
export const MYTHIC_NOTICE_HEIGHT = 114
export const MOBILE_HUNT_SCALE = .8
export const HUNT_HEIGHT = 83

const WARNING_RED = { r: .56, g: .095, b: .07, a: .98 }
export const ZONE_LABELS = {
  [SAFE_ZONE]: { title: '<b>SAFE ZONE</b>', rule: "<b>YOU CAN'T BE EATEN</b>", color: { r: 0, g: .30, b: .30, a: .98 } },
  [DANGER_ZONE]: { title: '<b>DANGER ZONE</b>', rule: '<b>PLAYERS CAN EAT YOU</b>', color: { r: .92, g: .025, b: .055, a: 1 } },
  [OUTSIDE_ZONE]: { title: '<b>OCEAN LIMIT</b>', rule: '', color: WARNING_RED }
}

export interface State {
  visible: boolean; title: string; rule: string
  right: number; huntBottom: number; mythicNoticeLeft: number
  mythicTitle: string; mythicClock: string; mythicDisplay: 'none' | 'flex'
  mythicNoticeDisplay: 'none' | 'flex'
  mythicNoticeTitle: string; mythicNoticeFont: number; mythicNoticeCenter: number | '24%'
  color: { r: number; g: number; b: number; a: number }
}
export const state: State = { visible: false, right: 822, huntBottom: 180, mythicNoticeLeft: 0, ...ZONE_LABELS[SAFE_ZONE], mythicTitle: '', mythicClock: '', mythicDisplay: 'none',
  mythicNoticeDisplay: 'none', mythicNoticeTitle: '', mythicNoticeFont: 22, mythicNoticeCenter: '24%' }

/** @ui-component */
export function OceanZoneHud({ headerScale: s = 1 }: { headerScale?: number } = {}) {
  const mobile = isMobile()
  const hunt = mobile ? MOBILE_HUNT_SCALE : 1
  const safe = state.title === ZONE_LABELS[SAFE_ZONE].title
  const panel = useInteraction({
    base: { uiTransform: { width: 276 * s, height: 68 * s, positionType: 'absolute', position: { right: state.right, top: 18 },
      borderWidth: 2 * s, borderRadius: 16 * s, borderColor: { r: 1, g: .79, b: .28, a: 1 },
      alignItems: 'center', justifyContent: 'center', flexDirection: 'row', pointerFilter: 'none' },
      uiBackground: { color: state.color } },
    active: { uiTransform: { display: 'none' } }
  }, state.visible !== true)
  return <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, pointerFilter: 'none' }}>
    <UiEntity {...panel}>
      <UiEntity uiTransform={{ width: 54 * s, height: 54 * s, pointerFilter: 'none' }}
        uiBackground={{ texture: { src: HUD_SYMBOLS }, textureMode: 'stretch', uvs: safe ? SAFE_ICON : WARNING_ICON }} />
      <UiEntity uiTransform={{ width: 204 * s, height: 60 * s, flexDirection: 'column', justifyContent: 'center', pointerFilter: 'none' }}>
        <Label value={state.title} font="sans-serif" fontSize={(safe ? 27 : 23) * s} color={CREAM} textAlign="middle-center" textWrap="nowrap"
          uiTransform={{ width: 204 * s, height: 31 * s, pointerFilter: 'none' }} />
        {state.rule && <Label value={state.rule} font="sans-serif" fontSize={(safe ? 16 : 15) * s} color={CREAM}
          textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: 204 * s, height: 20 * s, pointerFilter: 'none' }} />}
      </UiEntity>
    </UiEntity>
    {state.mythicDisplay === 'flex' && <UiEntity uiTransform={{ width: 440 * hunt, height: HUNT_HEIGHT * hunt, pointerFilter: 'none',
      positionType: 'absolute', position: mobile ? { left: 18, bottom: state.huntBottom } : { right: 18, bottom: 24 },
      flexDirection: 'row', alignItems: 'center', padding: { left: 115 * hunt, right: 15 * hunt } }}
      uiBackground={HUNT_BACKGROUND}>
      <ArcadeText value={state.mythicTitle} font="sans-serif" fontSize={(state.mythicClock ? 22 : 27) * hunt}
        width={(state.mythicClock ? 220 : 310) * hunt} height={48 * hunt} outlineColor={HUNT_NAVY} />
      {state.mythicClock && <UiEntity uiTransform={{ width: 90 * hunt, height: 38 * hunt, borderRadius: 19 * hunt, pointerFilter: 'none' }}
        uiBackground={{ color: HUNT_NAVY }}>
        <Label value={'<b>' + state.mythicClock + '</b>'} font="sans-serif" fontSize={(state.mythicClock.length > 4 ? 26 : 30) * hunt}
          color={CLOCK_YELLOW} textAlign="middle-center" textWrap="nowrap"
          uiTransform={{ width: 90 * hunt, height: 38 * hunt, pointerFilter: 'none' }} />
      </UiEntity>}
    </UiEntity>}
    {state.mythicNoticeDisplay === 'flex' && <UiEntity uiTransform={{ width: '100%', height: MYTHIC_NOTICE_HEIGHT,
      pointerFilter: 'none', positionType: 'absolute', position: { left: state.mythicNoticeLeft, top: state.mythicNoticeCenter }, margin: { top: -MYTHIC_NOTICE_HEIGHT / 2 },
      flexDirection: 'row', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ width: '88%', maxWidth: MYTHIC_NOTICE_WIDTH, height: '100%', pointerFilter: 'none',
        flexDirection: 'column', justifyContent: 'center', padding: { left: 159, right: 24 } }}
        uiBackground={HUNT_BACKGROUND}>
        <ArcadeText value={state.mythicNoticeTitle} font="sans-serif" fontSize={state.mythicNoticeFont}
          width="100%" height={68} textWrap="wrap" outlineColor={HUNT_NAVY} />
      </UiEntity>
    </UiEntity>}
  </UiEntity>
}
