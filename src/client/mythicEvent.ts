import type { ArenaSnapshot, MythicResult } from '../shared/messages'
import { SPECIES } from '../shared/config'
import { CROWN_MARLIN, MYTHIC_DURATION, MYTHIC_INTERVAL, MYTHIC_RESULT_SECONDS, MYTHIC_WARNING } from '../shared/mythic'
import { cleanDisplayName } from '../shared/defeatDialogue'
import { state } from '../ui/OceanZoneHud'
import { playGameSound } from './gameSounds'

const NOTICE_MS = 5000
const SPAWN_DETECTION_SECONDS = 4

function mythicName(index = CROWN_MARLIN.index): string {
  const fish = SPECIES[index] ?? CROWN_MARLIN
  return fish.id === CROWN_MARLIN.id ? 'CROWNED MARLIN' : fish.name.toUpperCase()
}

function minutesSeconds(seconds: number): string {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

// The server determines the event and its end second. Between packets the
// HUD counts down against a local deadline, including in time-shifted preview.
export class MythicEvent {
  private frame?: ArenaSnapshot
  private mythicId?: number
  private announcedMythicId?: number
  private noticeUntil = 0
  private spawnSoundPending = false
  private title = ''
  private endSecond = 0
  private deadline = 0
  private displayedSeconds = -1
  private warningWindow?: number
  private playedWarning?: number

  apply(frame: ArenaSnapshot, localAddress: string): void {
    const second = frame.serverSecond
    if (!Number.isFinite(second)) return
    const elapsed = second % MYTHIC_INTERVAL
    const mythic = elapsed < MYTHIC_DURATION
      ? frame.fish.find(fish => !fish.owner && SPECIES[fish.species]?.rarity === 'Mythic')
      : undefined
    const result = frame.mythicResult
    const previous = this.frame?.runId === frame.runId ? this.frame : undefined
    if (previous?.serverSecond === second && this.mythicId === mythic?.id
      && previous.mythicResult?.second === result?.second && previous.mythicResult?.winner === result?.winner) return

    if (!previous) {
      this.endSecond = 0
      this.playedWarning = undefined
      this.noticeUntil = 0
      this.spawnSoundPending = false
      this.announcedMythicId = undefined
    }
    const recentSnapshot = previous && second - previous.serverSecond <= SPAWN_DETECTION_SECONDS
    if (mythic && this.announcedMythicId !== mythic.id && (!previous || this.mythicId !== mythic.id)
      && (elapsed < SPAWN_DETECTION_SECONDS || recentSnapshot)) {
      state.mythicNoticeTitle = mythicName(mythic.species) + ' HAS SPAWNED'
      this.spawnSoundPending = true
      state.mythicNoticeFont = 22
      this.announcedMythicId = mythic.id
      this.noticeUntil = Date.now() + NOTICE_MS
    }

    const untilNext = MYTHIC_INTERVAL - elapsed
    const next = second + untilNext
    this.frame = frame
    this.mythicId = mythic?.id
    this.warningWindow = undefined
    this.title = ''
    let endSecond = 0

    if (mythic) {
      this.title = 'HUNT A MYTHIC'
      endSecond = second - elapsed + MYTHIC_DURATION
    } else if (untilNext <= MYTHIC_WARNING) {
      this.warningWindow = next
      this.title = 'MYTHIC HUNT IN'
      endSecond = next
    } else if (result && result.second >= second - elapsed && result.second <= second
      && second - result.second < MYTHIC_RESULT_SECONDS) {
      this.title = result.winner ? 'MYTHIC CAUGHT' : 'MYTHIC ESCAPED'
      // A quick catch replaces the spawn banner. Repeated snapshots never restart it.
      if (previous?.mythicResult?.second !== result.second) {
        this.announceResult(result, second)
        if (recentSnapshot && second - result.second < SPAWN_DETECTION_SECONDS) {
          if (!result.winner) playGameSound('marlinEscaped')
          else if (localAddress) playGameSound(result.winner === localAddress ? 'marlinWon' : 'marlinAnnouncement')
        }
      }
    }
    if (endSecond) {
      const deadline = Date.now() + (endSecond - second) * 1000
      // Whole-second timestamps have up to one second of jitter. A late
      // packet must never add time back to an already running countdown.
      if (endSecond !== this.endSecond || deadline < this.deadline - 1000) this.deadline = deadline
    }
    this.endSecond = endSecond
  }

  private announceResult(result: MythicResult, second: number): void {
    this.spawnSoundPending = false
    this.noticeUntil = 0
    const remaining = NOTICE_MS - (second - result.second) * 1000
    if (!result.winner || remaining <= 0) return

    // Leave the full second line for the catch message beside the Marlin.
    const characters = Array.from(cleanDisplayName(result.winnerName) || 'Rider')
    const name = characters.length > 23 ? characters.slice(0, 22).join('') + '…' : characters.join('')
    state.mythicNoticeTitle = name + '\nCAUGHT THE ' + mythicName(result.species)
    state.mythicNoticeFont = Math.min(22, Math.floor(400 / Math.min(23, characters.length)))
    this.noticeUntil = Date.now() + remaining
  }

  display(connected: boolean, allowed: boolean): void {
    const shown = connected && allowed && this.title !== ''
    const now = Date.now()
    state.mythicDisplay = shown ? 'flex' : 'none'
    state.mythicNoticeDisplay = connected && now < this.noticeUntil ? 'flex' : 'none'
    // Retry a hidden scene or busy audio pool only while this spawn banner is on screen.
    if (this.spawnSoundPending) {
      if (now >= this.noticeUntil) this.spawnSoundPending = false
      else if (connected) this.spawnSoundPending = !playGameSound('marlinSpawn')
    }
    if (shown) {
      state.mythicTitle = this.title
      const remaining = this.endSecond ? Math.max(0, Math.ceil((this.deadline - now) / 1000)) : -1
      if (remaining !== this.displayedSeconds) {
        this.displayedSeconds = remaining
        state.mythicClock = remaining < 0 ? '' : minutesSeconds(remaining)
      }
      if (this.warningWindow !== undefined && this.warningWindow !== this.playedWarning) {
        this.playedWarning = this.warningWindow
        playGameSound('mythicWarning')
      }
    }
  }
}
