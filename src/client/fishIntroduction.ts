import { playGameSound } from './gameSounds'
import { formatGameNumber } from '../shared/formatNumber'
import { Animator, engine, Entity, Font, GltfContainer, GltfNodeModifiers, getWorldPosition, getWorldRotation, InputAction, inputSystem, PointerEventType, TextShape, Transform, UiCanvasInformation, VisibilityComponent } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { withinBoardingRange } from '../shared/boarding'
import { PLAYER_SKINS } from '../shared/config'
import { FishState, PlayerProfile, room } from '../shared/messages'
import { FISH_INTRO_KIND, FISH_INTRO_PAGES, FISH_INTRO_SEEN, needsFishIntroduction, TUTORIAL_RIDE } from '../shared/tutorial'
import { state } from '../ui/FishIntroductionHud'
import { DialogueCamera } from './dialogueCamera'
import { createFishNumber, fishNumberColor, fishNumberTextColor } from './fishNumbers'
import { actions } from './state'
import type { ArenaView } from './view'

const NUMBER_GREEN = fishNumberColor(0, 0)
const NUMBER_TEXT_COLOR = fishNumberTextColor(NUMBER_GREEN)
const NUMBER_FRAME_MODEL = 'assets/Models/npc-number-pill-v1.glb'
// Use the same linear tint as the NPC frame and the native player's plate.
const linearColor = (value: number): number => value <= .04045 ? value / 12.92 : Math.pow((value + .055) / 1.055, 2.4)
const NUMBER_FRAME_COLOR = Color4.create(linearColor(NUMBER_GREEN.r), linearColor(NUMBER_GREEN.g), linearColor(NUMBER_GREEN.b), 1)

/** Private to this client: no camera, movement lock, or label is broadcast. */
export class FishIntroduction {
  private readonly camera = new DialogueCamera()
  private readonly label: Entity
  private numberFrame?: Entity
  private numberDigits = 0
  private fishId?: number
  private page = 0
  private clock = 0
  private changedAt = 0
  private numberStartedAt = 0
  private retryAfter = 0
  private releaseUntil = 0
  private paused = false
  private seen = false
  private pendingAcknowledgement = false
  private nextAcknowledgement = 0
  get completed(): boolean { return this.seen }
  get busy(): boolean { return this.fishId !== undefined }
  get blocking(): boolean { return this.busy || this.clock < this.releaseUntil }
  get hidesAvatars(): boolean { return this.camera.hidesAvatars }

  constructor(private readonly view: ArenaView) {
    // Prepare the text before approaching the fish instead of creating it during the camera blend.
    this.label = engine.addEntity()
    Transform.create(this.label, { scale: Vector3.create(.13, .13, .13) })
    createFishNumber(this.label)
    const text = TextShape.getMutable(this.label)
    text.text = '<b>1</b>'; text.width = 9
    text.font = Font.F_SANS_SERIF; text.fontSize = 6; text.outlineWidth = 0
    text.textColor = Color4.create(NUMBER_TEXT_COLOR.r, NUMBER_TEXT_COLOR.g, NUMBER_TEXT_COLOR.b, 1)
    VisibilityComponent.create(this.label, { visible: false, propagateToChildren: true })
    actions.nextFishIntroduction = () => this.next()
    actions.skipFishIntroduction = () => this.finish()
    room.onMessage('guideResult', ({ kind, status }) => {
      if (kind === FISH_INTRO_KIND && status === 'confirmed') this.pendingAcknowledgement = false
    })
  }

  apply(profile: PlayerProfile): void {
    if (profile.tutorialDialogues & FISH_INTRO_SEEN) {
      this.seen = true; this.pendingAcknowledgement = false
      this.cancel()
    } else if (profile.tutorialSteps & TUTORIAL_RIDE) {
      this.seen = true; this.cancel()
    }
  }

  tick(dt: number, connected: boolean, paused = false): void {
    this.paused = paused
    this.clock += dt
    this.camera.update(dt)
    if (!this.paused && this.busy && state.visible && this.clock - this.changedAt >= .2) {
      if (inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) this.finish()
      else if (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) this.next()
    }
    // Retry delivery of this one checkpoint; the server records it idempotently.
    if (connected && room.isReady() && this.pendingAcknowledgement && this.clock >= this.nextAcknowledgement) {
      this.nextAcknowledgement = this.clock + 2
      void room.send('guideAcknowledge', { kind: FISH_INTRO_KIND })
    }
  }

  needs(profile: PlayerProfile | undefined): boolean {
    return !this.seen && !!profile && needsFishIntroduction(profile)
  }

  tryOpen(profile: PlayerProfile | undefined, mine: FishState | undefined, player: Vector3 | undefined): boolean {
    if (this.paused || this.blocking || this.clock < this.retryAfter || !this.needs(profile) || !mine || !player
      || mine.boardState !== 0 || mine.boardSlot < 0 || !withinBoardingRange(player, mine)) return false
    const fish = this.view.fish.get(mine.id)
    if (!fish || !Transform.has(fish.root)) return false
    const p = getWorldPosition(engine, fish.root)
    const height = PLAYER_SKINS[mine.skin].height * fish.scale
    // A lower three-quarter view from the water side keeps the fish above the bottom HUD.
    const dx = p.x - player.x, dz = p.z - player.z, length = Math.hypot(dx, dz)
    const away = length > .1 ? Vector3.create(dx / length, 0, dz / length) : Vector3.Forward()
    // Centre the fish on tall screens; reserve room for the original 218px panel
    // and its nameplate on short screens. Mobile uses the client's fixed 60-degree lens.
    const canvasHeight = Math.max(320, UiCanvasInformation.getOrNull(engine.RootEntity)?.height ?? 1080)
    const hudTop = Math.max(.28, .92 - 243 / canvasHeight)
    const fishScreenY = Math.min(.5, hudTop - .17)
    const lens = Math.tan((isMobile() ? 60 : 42) * Math.PI / 360)
    const range = Math.max(3.05, height * 4.685,
      (height * .5 + .22) * 1.2 / (2 * lens * Math.max(.08, fishScreenY - .05)))
    const distance = range / 1.25 // Include the three-quarter side offset in the shot's range.
    const position = Vector3.create(p.x + away.x * distance - away.z * distance * .75,
      p.y + Math.max(.65, height * .65 + .35), p.z + away.z * distance + away.x * distance * .75)
    const pitch = Math.atan2(p.y - position.y, range) - Math.atan((.5 - fishScreenY) * 2 * lens)
    const target = Vector3.create(p.x, position.y + Math.tan(pitch) * range, p.z)
    this.fishId = mine.id; this.page = 0; this.changedAt = this.clock; this.numberStartedAt = this.clock
    this.updateLabel(mine)
    VisibilityComponent.getMutable(this.label).visible = true
    this.camera.focusPoint(position, target, p)
    state.name = '<b>' + PLAYER_SKINS[mine.skin].name.toUpperCase() + '</b>'
    state.visible = true
    this.paint()
    console.log('[TUTORIAL] Dock fish introduction opened:', mine.id)
    return true
  }

  update(profile: PlayerProfile | undefined, mine: FishState | undefined, player: Vector3 | undefined, eligible: boolean): void {
    if (this.paused) return
    if (this.busy) {
      if (!eligible || !mine || mine.id !== this.fishId || mine.boardState !== 0
        || !player || !withinBoardingRange(player, mine, 1) || !this.view.fish.has(mine.id)) {
        this.cancel(); return
      }
      this.updateLabel(mine)
    } else if (eligible) this.tryOpen(profile, mine, player)
  }

  cancel(): void {
    if (!this.busy) return
    this.fishId = undefined; state.visible = false
    VisibilityComponent.getMutable(this.label).visible = false
    if (this.numberFrame !== undefined) engine.removeEntity(this.numberFrame)
    this.numberFrame = undefined; this.numberDigits = 0
    this.camera.release()
    this.releaseUntil = this.clock + .55
    this.retryAfter = this.clock + 1
  }

  private next(): void {
    if (this.paused || !this.busy || this.clock - this.changedAt < .2) return
    if (this.page + 1 >= FISH_INTRO_PAGES.length) { this.finish(); return }
    playGameSound('ui')
    this.page++; this.changedAt = this.clock; this.paint()
  }

  private finish(): void {
    if (this.paused || !this.busy) return
    playGameSound('ui')
    this.seen = true; this.pendingAcknowledgement = true; this.nextAcknowledgement = this.clock
    this.cancel()
  }

  private paint(): void {
    state.message = '<b>' + FISH_INTRO_PAGES[this.page] + '</b>'
    state.page = (this.page + 1) + ' / ' + FISH_INTRO_PAGES.length
    state.nextLabel = this.page === FISH_INTRO_PAGES.length - 1 ? '<b>[E] Got it</b>' : '<b>[E] Next</b>'
  }

  private updateLabel(mine: FishState): void {
    const fish = this.view.fish.get(mine.id)
    if (!fish) return
    const p = getWorldPosition(engine, fish.root), height = PLAYER_SKINS[mine.skin].height * fish.scale
    const forward = Vector3.rotate(Vector3.Forward(), getWorldRotation(engine, fish.root))
    const transform = Transform.getMutable(this.label)
    transform.position = Vector3.create(p.x + forward.x * height * .35,
      p.y + height * .5 + .12, p.z + forward.z * height * .35)
    // Start fully readable, then smoothly shrink and grow over a 1.8-second loop.
    const pulse = (Math.cos((this.clock - this.numberStartedAt) * Math.PI * 2 / 1.8) + 1) * .5
    const scale = .105 + .025 * pulse
    transform.scale = Vector3.create(scale, scale, scale)
    const number = formatGameNumber(mine.mass)
    const value = '<b>' + number + '</b>'
    if (TextShape.get(this.label).text !== value) TextShape.getMutable(this.label).text = value
    if (this.numberFrame === undefined) {
      this.numberFrame = engine.addEntity()
      // The label owns the billboard and pulse, so the pill moves with its digits.
      Transform.create(this.numberFrame, { parent: this.label, position: Vector3.create(0, 0, .035) })
      GltfContainer.create(this.numberFrame, { src: NUMBER_FRAME_MODEL,
        visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
      GltfNodeModifiers.create(this.numberFrame, { modifiers: [{ path: '', castShadows: false,
        material: { material: { $case: 'unlit', unlit: {
          diffuseColor: NUMBER_FRAME_COLOR, alphaTest: 0, castShadows: false
        } } }
      }] })
    }
    const digits = Math.min(12, number.length)
    if (digits !== this.numberDigits) {
      this.numberDigits = digits
      Animator.createOrReplace(this.numberFrame, { states: [{ clip: 'Width' + digits,
        playing: true, loop: false, speed: 0, weight: 1, shouldReset: true }] })
    }
  }
}
