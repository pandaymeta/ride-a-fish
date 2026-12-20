/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { isMobile } from '@dcl/sdk/platform'
import type { Color4 } from '@dcl/sdk/math'

const OUTLINE = { r: 0, g: 0, b: 0, a: 1 }
const SHADOW = [[.8, 1]]
const DIRECTIONS = [
  [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071],
  [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071]
]
const CARDINAL = DIRECTIONS.filter((_, index) => index % 2 === 0)
export interface ArcadeTextProps {
  value: string; width: number | `${number}%`; height: number; fontSize: number
  textWrap?: 'wrap' | 'nowrap'
  display?: 'none' | 'flex'
  font?: 'sans-serif' | 'serif'
  color?: Color4; outlineColor?: Color4; align?: 'left' | 'center' | 'right'; outline?: boolean | 'shadow'
}

// Keep the outline and foreground on the same built-in face.
export function ArcadeText(props: ArcadeTextProps) {
  if (props.display === 'none' || !props.value) return null
  const font = props.font ?? 'serif'
  const directions = props.outline === 'shadow' ? SHADOW : props.outline === false ? [] : isMobile() ? CARDINAL : DIRECTIONS
  const stroke = Math.min(3.2, Math.max(1.25, props.fontSize * 0.06))
  const value = '<b>' + props.value + '</b>'
  const textWrap = props.textWrap ?? 'nowrap'
  // Apply percentage widths only once, on the box shared by every layer.
  const width = typeof props.width === 'number' ? props.width : '100%'
  const textAlign = props.align === 'left' ? 'middle-left' : props.align === 'right' ? 'middle-right' : 'middle-center'
  return <UiEntity uiTransform={{ width: props.width, height: props.height, pointerFilter: 'none' }}>
    {directions.map(([x, y], index) => <Label key={index} value={value}
      font={font} fontSize={props.fontSize} color={props.outlineColor ?? OUTLINE} textAlign={textAlign} textWrap={textWrap}
      uiTransform={{ width, height: props.height, positionType: 'absolute', position: { left: x * stroke, top: y * stroke }, pointerFilter: 'none' }} />)}
    <Label value={value} font={font} fontSize={props.fontSize}
      color={props.color ?? { r: 1, g: 1, b: 1, a: 1 }} textAlign={textAlign} textWrap={textWrap}
      uiTransform={{ width, height: props.height, positionType: 'absolute', position: { left: 0, top: 0 }, pointerFilter: 'none' }} />
  </UiEntity>
}
