import { Animator, AssetLoad, Billboard, BillboardMode, ColliderLayer, engine, Entity, GltfContainer, GltfNodeModifiers, InputAction, inputSystem,
  MeshCollider, PointerEvents, PointerEventType, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { BOARDING_ARROW, BOARDING_RANGE, BOARDING_SPOT_NAMES, BOARDING_SPOTS, withinBoardingRange } from '../shared/boarding'
import { PLAYER_SKINS } from '../shared/config'
import { nearestDockLanding } from '../shared/dockSurfaces'
import type { FishState } from '../shared/messages'
import { state } from '../ui/RideHud'
import type { ArenaView } from './view'

const RIDE_PROMPT_MODEL = 'assets/Models/ride-boarding-cartoon-bubble.glb'
const RIDE_PROMPT_SIZE = 1.78
const RIDE_PROMPT_POP_DURATION = .28
const RIDE_PROMPT_PULSE_PERIOD = 1.12
// Leave room below the bubble for its tip, billboard tilt, and pop animation.
const RIDE_PROMPT_DECK_CLEARANCE = RIDE_PROMPT_SIZE * 0.66
// The elevated tap target can be farther away in 3D than the player is from
// the berth. The shared boarding check still gates every interaction.
const RIDE_PROMPT_TAP_REACH = 16
// Crown Marlin forehead in model coordinates, above the eyes and behind the bill.
const MARLIN_PROMPT_ANCHOR = { y: .045, z: .09 }

// These guide entities are local-only. Slot ownership comes from the server, never a client race.
export class DockBoarding {
  private promptFloors: number[] = []
  private arrow: Entity
  private prompt: Entity
  private promptAnchor: Entity
  private promptTarget: Entity
  private shown = -1
  private promptElapsed?: number

  constructor(private view: ArenaView, private request: () => void) {
    // Creator Hub can restore ring models from an older copy of the scene.
    for (const name of BOARDING_SPOT_NAMES) {
      const spot = engine.getEntityOrNullByName(name)
      if (spot !== null && GltfContainer.getOrNull(spot)?.src === 'assets/Models/dock-boarding-ring-dashed-v2.glb') {
        GltfContainer.deleteFrom(spot)
      }
    }
    this.promptFloors = BOARDING_SPOTS.map(spot => {
      const deck = nearestDockLanding(spot, BOARDING_RANGE)
      return deck ? deck.y + RIDE_PROMPT_DECK_CLEARANCE : -Infinity
    })
    this.arrow = engine.addEntity()
    Transform.create(this.arrow, { scale: Vector3.create(5.5, 5.5, 5.5) })
    GltfContainer.create(this.arrow, { src: BOARDING_ARROW, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    Animator.create(this.arrow, { states: [{ clip: 'ArmatureAction', playing: true, loop: true, speed: 1, weight: 1 }] })
    GltfNodeModifiers.create(this.arrow, { modifiers: [{ path: '', castShadows: false }] })
    Billboard.create(this.arrow, { billboardMode: 7 })
    VisibilityComponent.create(this.arrow, { visible: false })
    this.promptAnchor = engine.addEntity()
    Transform.create(this.promptAnchor)
    Billboard.create(this.promptAnchor, { billboardMode: BillboardMode.BM_ALL })
    this.prompt = engine.addEntity()
    Transform.create(this.prompt, { parent: this.promptAnchor,
      rotation: Quaternion.fromEulerDegrees(-7, -14, -3),
      scale: Vector3.create(RIDE_PROMPT_SIZE, RIDE_PROMPT_SIZE, RIDE_PROMPT_SIZE) })
    // The guides spend most of a ride hidden. Keep their shared models resident for the return.
    AssetLoad.create(this.prompt, { assets: [RIDE_PROMPT_MODEL, BOARDING_ARROW] })
    GltfContainer.create(this.prompt, { src: RIDE_PROMPT_MODEL, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    GltfNodeModifiers.create(this.prompt, { modifiers: [{ path: '', castShadows: false }] })
    VisibilityComponent.create(this.prompt, { visible: false })
    this.promptTarget = engine.addEntity()
    Transform.create(this.promptTarget, { parent: this.prompt, scale: Vector3.create(1, .94, .25) })
    PointerEvents.create(this.promptTarget, { pointerEvents: [{ eventType: PointerEventType.PET_DOWN,
      eventInfo: { button: InputAction.IA_POINTER, maxPlayerDistance: RIDE_PROMPT_TAP_REACH, showFeedback: false } }] })
  }

  setPromptVisible(visible: boolean): void {
    if (VisibilityComponent.get(this.prompt).visible !== visible) {
      VisibilityComponent.getMutable(this.prompt).visible = visible
      this.promptElapsed = visible ? 0 : undefined
    }
    const touchable = visible && isMobile()
    if (touchable && !MeshCollider.has(this.promptTarget)) MeshCollider.setBox(this.promptTarget, ColliderLayer.CL_POINTER)
    else if (!touchable && MeshCollider.has(this.promptTarget)) MeshCollider.deleteFrom(this.promptTarget)
  }

  private animatePrompt(step: number): void {
    const elapsed = this.promptElapsed ?? 0
    const t = Math.min(1, elapsed / RIDE_PROMPT_POP_DURATION) - 1
    const pop = 1 + t * t * (2.7 * t + 1.7)
    const pulseAge = Math.max(0, elapsed - RIDE_PROMPT_POP_DURATION)
    const pulse = (1 - Math.cos(pulseAge / RIDE_PROMPT_PULSE_PERIOD * 2 * Math.PI)) / 2
    const size = RIDE_PROMPT_SIZE * (.62 + .38 * pop) * (1 + .065 * pulse)
    const pose = Transform.getMutable(this.prompt)
    pose.scale = Vector3.create(size, size, size)
    pose.position.y = .045 * pulse - .12 * t * t
    this.promptElapsed = elapsed + step
  }

  update(dt: number, mine: FishState | undefined, phase: string, seated: boolean, available: boolean, pending: boolean,
    arrowUnlocked = true, status = ''): void {
    const step = Math.min(dt, 0.1)
    const slot = mine && mine.boardState < 2 && phase === 'lobby' && !seated ? mine.boardSlot : -1
    const show = slot >= 0 && slot < this.promptFloors.length ? slot : -1
    if (show !== this.shown) {
      this.shown = show
      if (show >= 0) console.log('[BOARDING] Your reserved berth:', show + 1)
    }
    const fish = mine && this.view.fish.get(mine.id)
    const player = Transform.getOrNull(engine.PlayerEntity)?.position
    const inRange = !!player && !!mine && withinBoardingRange(player, mine)
    const interact = show >= 0 && !!fish && mine?.boardState === 0 && available && !pending && state.indexDisplay !== 'flex'
      && inRange
    const showArrow = show >= 0 && !!fish && arrowUnlocked && !inRange
    if (VisibilityComponent.get(this.arrow).visible !== showArrow) VisibilityComponent.getMutable(this.arrow).visible = showArrow
    this.setPromptVisible(interact)
    if (show >= 0 && fish && mine) {
      const p = Transform.get(fish.root).position
      const skin = PLAYER_SKINS[mine.skin]
      const fishTop = p.y + skin.height * fish.scale / 2
      const bubbleY = fishTop + RIDE_PROMPT_SIZE / 2 + .39
      if (showArrow) Transform.getMutable(this.arrow).position = Vector3.create(p.x, bubbleY + .35, p.z)
      if (interact) {
        const pose = Transform.getMutable(this.promptAnchor)
        const marlin = skin.id === 'crown-marlin'
        // The body is offset from the seat. Use the dock yaw so the prompt stays steady during the swim cycle.
        const headOffset = (marlin ? MARLIN_PROMPT_ANCHOR.z - skin.seat.z : .28) * fish.scale
        const promptY = marlin ? p.y + MARLIN_PROMPT_ANCHOR.y * fish.scale + RIDE_PROMPT_SIZE / 2 + .39 : bubbleY
        // A small fish can be below the edge of the dock even at arm's reach.
        pose.position = Vector3.create(p.x + Math.sin(mine.yaw) * headOffset, Math.max(promptY, this.promptFloors[show]),
          p.z + Math.cos(mine.yaw) * headOffset)
        // Align the mobile tap box with the billboard, including steep dock views.
        const camera = isMobile() ? Transform.getOrNull(engine.CameraEntity) : null
        if (camera) pose.rotation = Quaternion.fromLookAt(pose.position, camera.position)
        this.animatePrompt(step)
      }
    }
    if (interact && (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)
      || (isMobile() && inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN, this.promptTarget)))) this.request()
    const hint = status
    state.boardingMessage = hint
    state.boardingDisplay = hint ? 'flex' : 'none'
  }
}
