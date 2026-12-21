import { playGameSound } from './gameSounds'
import { playerDefeatMessage } from '../shared/defeatDialogue'
import { revivalCost } from '../shared/revival'
import { formatGameNumber } from '../shared/formatNumber'
import type { Vector3 } from '@dcl/sdk/math'
import type { ArenaSnapshot, FishState } from '../shared/messages'
import type { TutorialTarget } from '../shared/tutorialTargets'
import { TutorialGuidance } from './tutorialGuidance'
import { DialogueCamera } from './dialogueCamera'
import { FishIntroduction } from './fishIntroduction'
import type { ArenaView } from './view'
import { Animator, engine, Entity, getWorldPosition, InputAction, inputSystem, PointerEventType,
  Transform } from '@dcl/sdk/ecs'
import { room, PlayerProfile } from '../shared/messages'
import { onPlatform } from '../shared/config'
import { FISH_INTRO_SEEN, GUIDE_DEFEAT_LINES, GUIDE_FINISH, GUIDE_LINES, GUIDE_NAME, GUIDE_RANGE, GUIDE_RETURN_LINE, GUIDE_WELCOME, TUTORIAL_COMPLETE,
  TUTORIAL_LESSONS, readTutorial, tutorialDialogue, tutorialFishArrow } from '../shared/tutorial'
import { state as hud } from '../ui/RideHud'
import { state } from '../ui/TutorialHud'
import { state as respawnState } from '../ui/ReanRespawnHud'
import { actions } from './state'

type DefeatKind = keyof typeof GUIDE_DEFEAT_LINES
type GuideSpeech = number | 'returning'
type SpeechKind = GuideSpeech | DefeatKind

function isDefeat(kind?: SpeechKind): kind is DefeatKind {
  return typeof kind === 'string' && kind !== 'returning'
}

const GUIDE_ACK_RETRY = 1

export class TutorialClient {
  private readonly guidance: TutorialGuidance
  private readonly dialogueCamera = new DialogueCamera()
  private readonly fishIntroduction: FishIntroduction
  private connected = false
  private openedAt = -100
  private readonly guide: Entity | null
  private profile?: PlayerProfile
  private nearby = false
  private listening = false
  private available = false
  private obscured = false
  private clock = 0
  private sampleClock = 0
  private speechKind?: SpeechKind
  private speechPage = 0
  private revivalOffer?: { id: string; mass: number; cause: DefeatKind; eaterName: string }
  private revivalRequest?: { id: string; choice: number; retryAt: number }
  private readonly resolvedDefeats = new Set<string>()
  private revivalHint = ''
  private readonly pendingAcknowledgements = new Set<number>()
  private localDialogues = 0
  private nextAckAt = 0
  private animationUntil = 0
  private paintedSteps = -1
  private heardTutorialSteps?: number
  private recoverySoundUntil = 0
  private indexHintPending = false
  get highlightIndex(): boolean { return this.indexHintPending }
  get busy(): boolean { return state.dialogueVisible || this.fishIntroduction.blocking }
  get hidesPlayerLabels(): boolean { return this.dialogueCamera.hidesAvatars || this.fishIntroduction.hidesAvatars }
  get allowsIndex(): boolean { return state.dialogueVisible || this.fishIntroduction.busy }
  get showingFishIntroduction(): boolean { return this.fishIntroduction.blocking }
  get interacting(): boolean { return this.listening || this.busy }
  get canTalk(): boolean { return this.listening && this.available && !this.obscured }
  get talkPosition(): Vector3 | undefined {
    if (this.guide === null) return
    const position = getWorldPosition(engine, this.guide)
    return { x: position.x, y: position.y + 1.2, z: position.z }
  }

  constructor(view: ArenaView) {
    this.fishIntroduction = new FishIntroduction(view)
    this.guide = engine.getEntityOrNullByName(GUIDE_NAME)
    if (this.guide === null) console.log('[TUTORIAL] Guide model missing in the editor.')
    this.guidance = new TutorialGuidance(this.guide)
    actions.acknowledgeGuide = () => this.acknowledge()
    actions.skipGuide = () => this.skipGuide()
    actions.chooseRevival = revive => this.chooseRevival(revive)
    room.onMessage('revivalResult', data => this.revivalResult(data))
    room.onMessage('guideResult', ({ kind, status }) => {
      if (status === 'confirmed') this.pendingAcknowledgements.delete(kind)
    })
  }

  apply(profile: PlayerProfile): void {
    // Currency messages can overtake profiles. Never put an older balance back into the quote UI.
    const steps = profile.tutorialSteps & TUTORIAL_COMPLETE
    if (this.heardTutorialSteps !== undefined && (steps & ~this.heardTutorialSteps) !== 0) {
      playGameSound('quest')
    }
    this.heardTutorialSteps = (this.heardTutorialSteps ?? 0) | steps
    const current = this.profile
    this.profile = current && (profile.cashRevision ?? 0) < (current.cashRevision ?? 0)
      ? { ...profile, cash: current.cash, cashRevision: current.cashRevision } : profile
    if (profile.revivalId && profile.revivalMass >= 1) {
      if (profile.revivalPending && !this.resolvedDefeats.has(profile.revivalId)) {
        if (this.revivalOffer?.id !== profile.revivalId) {
          this.revivalOffer = { id: profile.revivalId, mass: profile.revivalMass,
            cause: profile.revivalByShark ? 'shark' : profile.revivalByMythic ? 'mythic' : 'player',
            eaterName: profile.revivalEaterName ?? '' }
          this.revivalRequest = undefined; this.revivalHint = ''
        }
      } else if (!profile.revivalPending) this.finishRevival(profile.revivalId)
    }
    this.fishIntroduction.apply(profile)
    for (const kind of this.pendingAcknowledgements) {
      if (profile.tutorialDialogues & (1 << kind)) this.pendingAcknowledgements.delete(kind)
    }
    this.localDialogues &= ~profile.tutorialDialogues
    if ((typeof this.speechKind === 'number' || this.speechKind === 'returning')
      && this.guideDialogue() !== this.speechKind) this.closeSpeech()
    this.paint()
  }

  resetRevival(): void {
    this.revivalOffer = undefined; this.revivalRequest = undefined
    this.resolvedDefeats.clear(); this.revivalHint = ''; this.recoverySoundUntil = 0
    if (isDefeat(this.speechKind)) this.closeSpeech()
  }

  private chooseRevival(revive: boolean): void {
    const offer = this.revivalOffer
    if (this.obscured || !offer || !respawnState.visible || this.revivalRequest || !this.connected || !room.isReady()) return
    if (revive && (this.profile?.cash ?? 0) < revivalCost(offer.mass)) return
    playGameSound('ui')
    this.revivalHint = ''
    this.revivalRequest = { id: offer.id, choice: revive ? 1 : 0, retryAt: this.clock }
    this.sendRevival(); this.paintSpeech()
  }

  private sendRevival(): void {
    const request = this.revivalRequest
    if (!request || !this.connected || !room.isReady() || this.clock < request.retryAt) return
    request.retryAt = this.clock + 1
    void room.send('resolveRevival', { eventId: request.id, choice: request.choice })
  }

  private revivalResult(data: { eventId: string; status: string; cash: number; cashRevision: number }): void {
    if (this.profile && data.cashRevision >= (this.profile.cashRevision ?? 0)) {
      this.profile = { ...this.profile, cash: data.cash, cashRevision: data.cashRevision }
    }
    if (data.eventId !== this.revivalOffer?.id) return
    if (['revived', 'respawned', 'already_resolved'].includes(data.status)) this.finishRevival(data.eventId)
    else {
      this.revivalRequest = undefined
      this.revivalHint = data.status === 'insufficient_coins' ? ''
        : 'Please try again when the dock is ready.'
      this.paintSpeech()
    }
  }

  private finishRevival(id: string): void {
    this.resolvedDefeats.add(id)
    if (this.resolvedDefeats.size > 32) this.resolvedDefeats.delete(this.resolvedDefeats.values().next().value!)
    if (this.revivalOffer?.id !== id) return
    this.recoverySoundUntil = this.clock + 15
    this.revivalOffer = undefined; this.revivalRequest = undefined
    if (isDefeat(this.speechKind)) this.closeSpeech()
  }

  updateRecoverySound(fishReady: boolean): void {
    if (!fishReady || this.obscured || this.recoverySoundUntil <= this.clock) return
    if (playGameSound('revive')) this.recoverySoundUntil = 0
  }

  cancel(): void {
    this.indexHintPending = false
    this.closeSpeech()
    this.fishIntroduction.cancel()
    this.setInteraction(false)
  }

  introduceFish(mine: FishState, player: Vector3): boolean {
    if (!this.fishIntroduction.needs(this.displayProfile)) return false
    this.fishIntroduction.tryOpen(this.displayProfile, mine, player)
    return true
  }

  update(dt: number, available: boolean, obscured: boolean, connected = true): void {
    this.clock += dt; this.sampleClock += dt
    this.dialogueCamera.update(dt)
    this.connected = connected
    this.fishIntroduction.tick(dt, connected, obscured)
    this.available = available; this.obscured = obscured
    this.sendRevival()
    // The collection cue can continue after Rean finishes, until the book is opened.
    if (obscured && !hud.shopOpen) this.indexHintPending = false
    if (state.dialogueVisible && (!available || (obscured && !this.allowsIndex))) this.closeSpeech()
    if (this.animationUntil > 0 && this.clock >= this.animationUntil) { this.animationUntil = 0; this.play('Idle') }
    if (this.sampleClock >= .1) {
      this.sampleClock %= .1
      const player = Transform.getOrNull(engine.PlayerEntity)?.position, guide = this.guide === null ? undefined : getWorldPosition(engine, this.guide)
      this.nearby = !!player && !!guide && Math.hypot(player.x - guide.x, player.z - guide.z) <= GUIDE_RANGE
        && Math.abs(player.y - guide.y) <= 2
      if (!obscured && state.dialogueVisible && (typeof this.speechKind === 'number' || this.speechKind === 'returning')
        && !this.nearby) this.closeSpeech()
      if (this.revivalOffer && available && !obscured && !this.busy && player && onPlatform(player)) {
        this.openSpeech(this.revivalOffer.cause)
      }
      if (respawnState.visible) this.paintSpeech()
      const listen = (this.revivalOffer !== undefined || this.guideDialogue() !== undefined) && available && !obscured && this.nearby && !this.busy
      this.setInteraction(listen)
      this.paint()
    }
    // UI acknowledgement is immediate. Retry its record independently of dialogue, range, and riding.
    if (connected && room.isReady() && this.pendingAcknowledgements.size && this.clock >= this.nextAckAt) {
      this.nextAckAt = this.clock + GUIDE_ACK_RETRY
      for (const kind of this.pendingAcknowledgements) void room.send('guideAcknowledge', { kind })
    }
    if (!obscured && state.dialogueVisible && this.clock - this.openedAt > .3) {
      if (respawnState.visible) {
        if (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) this.chooseRevival(true)
        else if (inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) this.chooseRevival(false)
      } else if (state.skipVisible && inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) this.skipGuide()
      else if (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) this.acknowledge()
    }
    // E uses exactly the same eligible range as the visible Talk prompt.
    if (this.listening && inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) this.request()
  }

  get fishArrowUnlocked(): boolean {
    const profile = this.displayProfile
    return !this.busy && !!profile && tutorialFishArrow(readTutorial({ version: 1,
      steps: profile.tutorialSteps, dialogues: profile.tutorialDialogues }))
  }

  navigate(dt: number, snapshot: ArenaSnapshot, mine: FishState | undefined, position: Vector3 | undefined,
    riding: boolean, available: (kind: TutorialTarget['kind'], id: number) => boolean): void {
    this.fishIntroduction.update(this.displayProfile, mine, Transform.getOrNull(engine.PlayerEntity)?.position,
      this.available && this.connected && !this.obscured && !state.dialogueVisible && !riding)
    this.guidance.update(dt, this.displayProfile, snapshot, mine, position, riding,
      this.obscured || this.busy, available, this.dialogueCamera.facingPosition)
  }

  private get displayProfile(): PlayerProfile | undefined {
    return this.profile ? { ...this.profile, tutorialDialogues: this.profile.tutorialDialogues | this.localDialogues
      | (this.fishIntroduction.completed ? FISH_INTRO_SEEN : 0) } : undefined
  }

  private guideDialogue(): GuideSpeech | undefined {
    const profile = this.displayProfile
    if (!profile) return
    const progress = readTutorial({ version: 1, steps: profile.tutorialSteps, dialogues: profile.tutorialDialogues })
    return tutorialDialogue(progress)
      ?? (progress.steps === TUTORIAL_COMPLETE && (progress.dialogues & 2) !== 0 ? 'returning' : undefined)
  }

  private request(): void {
    if (!this.canTalk || this.busy) return
    const kind = this.revivalOffer?.cause ?? this.guideDialogue()
    if (kind === undefined) return
    this.openSpeech(kind)
    this.play(kind === GUIDE_FINISH ? 'Agree' : 'Idle')
    this.animationUntil = kind === GUIDE_FINISH ? this.clock + 4 : 0
    // A returning-player greeting is cosmetic; it never records a new tutorial bit.
    if (typeof kind === 'number' && room.isReady()) void room.send('guideTalk', {})
    console.log('[TUTORIAL] Guide dialogue:', kind === 0 ? 'welcome' : kind === GUIDE_FINISH ? 'complete' : 'returning')
  }

  private acknowledge(): void {
    if (this.obscured || !state.dialogueVisible || this.speechKind === undefined
      || this.clock - this.openedAt < .25) return
    // Revival uses the labelled F/E choices instead of the single-button acknowledgement.
    if (isDefeat(this.speechKind)) return
    playGameSound('ui')
    if (typeof this.speechKind === 'number') {
      const pages = GUIDE_LINES[this.speechKind].pages
      if (this.speechPage + 1 < pages.length) {
        this.speechPage++; this.openedAt = this.clock; this.paintSpeech(); return
      }
      this.completeGuide(this.speechKind)
    }
    this.closeSpeech()
  }

  private completeGuide(kind: number): void {
    this.localDialogues |= 1 << kind
    this.pendingAcknowledgements.add(kind)
    this.nextAckAt = this.clock
  }

  private skipGuide(): void {
    if (this.obscured || !state.dialogueVisible || (this.speechKind !== GUIDE_WELCOME && this.speechKind !== GUIDE_FINISH) || this.clock - this.openedAt < .25) return
    playGameSound('ui')
    this.completeGuide(this.speechKind)
    this.closeSpeech()
  }

  private openSpeech(kind: SpeechKind): void {
    this.speechKind = kind
    this.speechPage = 0
    this.openedAt = this.clock
    state.dialogueVisible = true
    state.questVisible = false
    if (kind === GUIDE_FINISH) this.indexHintPending = true
    this.setInteraction(false)
    if ((typeof kind === 'number' || kind === 'returning') && this.guide !== null) this.dialogueCamera.focus(this.guide)
    else this.dialogueCamera.release()
    this.paintSpeech()
  }

  private closeSpeech(): void {
    state.dialogueVisible = false; state.choiceVisible = false; state.skipVisible = false; respawnState.visible = false; this.speechKind = undefined
    this.dialogueCamera.release()
    this.paint()
  }

  private paintSpeech(): void {
    if (this.speechKind === undefined) return
    const page = typeof this.speechKind === 'number' ? GUIDE_LINES[this.speechKind].pages[this.speechPage]
      : this.speechKind === 'returning' ? GUIDE_RETURN_LINE : GUIDE_DEFEAT_LINES[this.speechKind]
    const speech = this.speechKind === 'player' ? playerDefeatMessage(this.revivalOffer?.eaterName) : page.text
    state.speech = '<b>' + speech + '</b>'
    state.button = '<b>[E] ' + page.button + '</b>'
    state.skipVisible = this.speechKind === GUIDE_WELCOME || this.speechKind === GUIDE_FINISH
    const offer = this.revivalOffer
    const choice = !!offer && isDefeat(this.speechKind)
    state.choiceVisible = choice; respawnState.visible = choice
    if (choice && offer) {
      respawnState.speech = state.speech
      respawnState.speechTop = this.speechKind === 'shark' ? '10%' : '5%'
      const cost = revivalCost(offer.mass)
      respawnState.reviveLabel = '<b>[E] Revive last fish size</b>'
      respawnState.unavailableLabel = respawnState.reviveLabel
      respawnState.reviveCost = '<b>Cost ' + formatGameNumber(cost) + ' Coins</b>'
      respawnState.canRevive = this.connected && room.isReady() && !this.revivalRequest && (this.profile?.cash ?? 0) >= cost
      respawnState.canRespawn = this.connected && room.isReady() && !this.revivalRequest
      respawnState.hint = this.revivalRequest ? 'Preparing your fish…' : !this.connected ? 'Reconnecting…'
        : this.revivalHint
    }
  }

  private setInteraction(enabled: boolean): void {
    this.listening = enabled
  }

  private paint(): void {
    const profile = this.displayProfile
    if (!profile) return
    const complete = profile.tutorialSteps === TUTORIAL_COMPLETE
    const started = (profile.tutorialDialogues & (1 | FISH_INTRO_SEEN)) !== 0 || profile.tutorialSteps > 0
    state.questVisible = started && !this.obscured && !this.busy && !(complete && (profile.tutorialDialogues & 2) !== 0)
    if (this.paintedSteps === profile.tutorialSteps) return
    this.paintedSteps = profile.tutorialSteps
    const done = TUTORIAL_LESSONS.map(item => (profile.tutorialSteps & item.bit) !== 0)
    const labels = TUTORIAL_LESSONS.map(item => item.title)
    state.rideDone = done[0]; state.rideLabel = labels[0]
    state.foodDone = done[1]; state.foodLabel = labels[1]
    state.fishDone = done[2]; state.fishLabel = labels[2]
    state.speedDone = done[3]; state.speedLabel = labels[3]
    state.shieldDone = done[4]; state.shieldLabel = labels[4]
    state.dockDone = done[5]; state.dockLabel = labels[5]
  }
  private play(name: string): void {
    if (this.guide === null || !Animator.has(this.guide)) return
    const state = Animator.getClipOrNull(this.guide, name)
    if (state) { state.weight = 1; state.loop = name === 'Idle' }
    Animator.playSingleAnimation(this.guide, name, true)
  }
}
