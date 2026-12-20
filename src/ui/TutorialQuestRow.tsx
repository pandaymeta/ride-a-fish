/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { isMobile } from '@dcl/sdk/platform'

/** @ui-component */
export function TutorialQuestRow(props: { title?: string; complete?: boolean }) {
  const mobile = isMobile(), title = '<b>' + (props.title ?? '') + '</b>'
  const color = { r: .46, g: .30, b: .19, a: mobile && props.complete ? .74 : 1 }
  return <UiEntity uiTransform={{ width: '100%', height: 27, flexDirection: 'row', alignItems: 'center', pointerFilter: 'none' }}>
    <UiEntity uiTransform={{ width: 12, height: 12, margin: { right: 8 }, borderWidth: 2,
      borderColor: { r: .46, g: .30, b: .19, a: 1 }, borderRadius: 6, pointerFilter: 'none' }}
      uiBackground={{ color: { r: .46, g: .30, b: .19, a: props.complete ? 1 : 0 } }} />
    <Label value={props.complete && !mobile ? '<s>' + title + '</s>' : title} font="sans-serif" fontSize={17} color={color} textAlign="middle-left"
      uiTransform={{ width: 226, height: '100%', pointerFilter: 'none' }} />
  </UiEntity>
}
