/** @jsx ReactEcs.createElement */
import ReactEcs, { InteractableArea, ReactEcsRenderer, ScreenInsetArea, UiEntity } from '@dcl/sdk/react-ecs'
import { isMobile } from '@dcl/sdk/platform'
import { engine } from '@dcl/sdk/ecs'
import { state as tutorial, TutorialHud, TutorialQuestHud } from '../ui/TutorialHud'
import { state as respawn } from '../ui/ReanRespawnHud'
import { state as introduction } from '../ui/FishIntroductionHud'
import { state as controls } from '../ui/TutorialControls'
import { state as hud } from '../ui/RideHud'
import { useInteractableHudArea } from './hudInsets'

export function setupTutorialOverlay(): void {
  ReactEcsRenderer.addUiRenderer(engine.addEntity(), () => {
    if (hud.shopOpen || hud.indexDisplay === 'flex' || !(tutorial.questVisible || tutorial.dialogueVisible ||
      respawn.visible || introduction.visible || controls.moveVisible || controls.jumpVisible || controls.interactVisible)) return null
    const mobile = isMobile()
    const content = <UiEntity uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }}>
      <TutorialHud showQuests={!mobile} />
    </UiEntity>
    // Center conversations on the screen. Projected Ride/Talk prompts still need the
    // same asymmetric bounds used when computing their coordinates.
    const dialogueOpen = tutorial.dialogueVisible || respawn.visible || introduction.visible
    const Area = useInteractableHudArea() ? InteractableArea : ScreenInsetArea
    return <UiEntity uiTransform={{ width: '100%', height: '100%', pointerFilter: 'none' }}>
      {mobile && tutorial.questVisible && !dialogueOpen &&
        <ScreenInsetArea uiTransform={{ pointerFilter: 'none' }}><TutorialQuestHud /></ScreenInsetArea>}
      {mobile && dialogueOpen ? content : <Area uiTransform={{ pointerFilter: 'none' }}>{content}</Area>}
    </UiEntity>
  }, { virtualWidth: 1920, virtualHeight: 1080, screenInset: 'none', zIndex: 175 })
}
