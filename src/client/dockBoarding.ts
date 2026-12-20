import { Animator, Billboard, BillboardMode, ColliderLayer, engine, Entity, GltfContainer, GltfNodeModifiers, InputAction, inputSystem,
  MeshCollider, PointerEvents, PointerEventType, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Quaternion, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { BOARDING_ARROW, BOARDING_RANGE, BOARDING_SPOT_NAMES, withinBoardingRange } from '../shared/boarding'
import { PLAYER_SKINS } from '../shared/config'
import type { FishState } from '../shared/messages'
import { state } from '../ui/RideHud'
import type { ArenaView } from './view'

const RIDE_PROMPT_MODEL = 'assets/Models/ride-boarding-cartoon-bubble.glb'
const RIDE_PROMPT_SIZE = 1.78
const RIDE_PROMPT_POP_DURATION = .28
const RIDE_PROMPT_PULSE_PERIOD = 1.12

// These guide entities are local-only. Slot ownership comes from the server, never a client race.
export class DockBoarding {
  private rings: Entity[] = []
  private arrow: Entity
  private prompt: Entity
  private promptAnchor: Entity
  private promptTarget: Entity
  private shown = -1
  private clock = 0
  private promptElapsed?: number

  constructor(private view: ArenaView, private request: () => void) {
    for (const name of BOARDING_SPOT_NAMES) {
      const entity = engine.getEntityOrNullByName(name)
      if (entity === null) throw new Error('Missing boarding ring: ' + name)
      this.rings.push(entity)
      VisibilityComponent.createOrReplace(entity, { visible: false })
      GltfNodeModifiers.createOrReplace(entity, { modifiers: [{ path: '', castShadows: false }] })
    }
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
    GltfContainer.create(this.prompt, { src: RIDE_PROMPT_MODEL, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    GltfNodeModifiers.create(this.prompt, { modifiers: [{ path: '', castShadows: false }] })
    VisibilityComponent.create(this.prompt, { visible: false })
    this.promptTarget = engine.addEntity()
    Transform.create(this.promptTarget, { parent: this.prompt, scale: Vector3.create(1, .94, .25) })
    PointerEvents.create(this.promptTarget, { pointerEvents: [{ eventType: PointerEventType.PET_DOWN,
      eventInfo: { button: InputAction.IA_POINTER, maxPlayerDistance: BOARDING_RANGE + 1, showFeedback: false } }] })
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
    arrowUnlocked = true, status = '', hideRing = false): void {
    const step = Math.min(dt, 0.1)
    this.clock += step
    const slot = mine && mine.boardState < 2 && phase === 'lobby' && !seated ? mine.boardSlot : -1
    const show = slot >= 0 && slot < this.rings.length ? slot : -1
    if (show !== this.shown) {
      if (this.shown >= 0) VisibilityComponent.getMutable(this.rings[this.shown]).visible = false
      this.shown = show
      if (show >= 0) console.log('[BOARDING] Your reserved berth:', show + 1)
    }
    if (show >= 0 && VisibilityComponent.get(this.rings[show]).visible !== !hideRing) {
      VisibilityComponent.getMutable(this.rings[show]).visible = !hideRing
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
      Transform.getMutable(this.rings[show]).rotation = Quaternion.fromEulerDegrees(0, this.clock * 28, 0)
      const p = Transform.get(fish.root).position
      const fishTop = p.y + PLAYER_SKINS[mine.skin].height * fish.scale / 2
      const bubbleY = fishTop + RIDE_PROMPT_SIZE / 2 + .39
      if (showArrow) Transform.getMutable(this.arrow).position = Vector3.create(p.x, bubbleY + .35, p.z)
      if (interact) {
        const pose = Transform.getMutable(this.promptAnchor)
        const headOffset = .28 * fish.scale
        pose.position = Vector3.create(p.x + Math.sin(mine.yaw) * headOffset, bubbleY,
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
