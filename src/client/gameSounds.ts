import { AudioSource, EngineInfo, engine, Entity } from '@dcl/sdk/ecs'
import { CROWN_MARLIN } from '../shared/mythic'
import { SHARK_SPECIES } from '../shared/shark'

export const GAME_SFX = {
  board: { clip: 'assets/Audio/gameplay-sfx/01-board-fish.ogg', seconds: 0.8, volume: 0.42, priority: 2, cooldown: 500 },
  dock: { clip: 'assets/Audio/gameplay-sfx/02-dock-success.ogg', seconds: 1.08, volume: 0.46, priority: 2, cooldown: 1000 },
  danger: { clip: 'assets/Audio/gameplay-sfx/03-danger-entry.ogg', seconds: 1, volume: 0.5, priority: 3, cooldown: 2000 },
  mythicWarning: { clip: 'assets/Audio/gameplay-sfx/13-mythic-hunt.ogg', seconds: 0.94, volume: 0.33, priority: 3, cooldown: 2000 },
  marlinSpawn: { clip: 'assets/Audio/gameplay-sfx/14-marlin-spawn.ogg', seconds: 1.64, volume: .60, priority: 3, cooldown: 5000 },
  marlinWon: { clip: 'assets/Audio/gameplay-sfx/15-marlin-won.ogg', seconds: 1.96, volume: .53, priority: 4, cooldown: 8000 },
  marlinAnnouncement: { clip: 'assets/Audio/gameplay-sfx/16-marlin-announcement.ogg', seconds: .88, volume: .36, priority: 3, cooldown: 8000 },
  marlinEscaped: { clip: 'assets/Audio/gameplay-sfx/17-marlin-escaped.ogg', seconds: 1.44, volume: .36, priority: 3, cooldown: 8000 },
  sharkWarning: { clip: 'assets/Audio/gameplay-sfx/18-shark-warning.ogg', seconds: 1.06, volume: .43, priority: 4, cooldown: 8000 },
  sharkCatch: { clip: 'assets/Audio/gameplay-sfx/19-shark-catch.ogg', seconds: 1.16, volume: .62, priority: 4, cooldown: 1000 },
  shopPurchase: { clip: 'assets/Audio/gameplay-sfx/20-shop-purchase.ogg', seconds: 1.07, volume: .5, priority: 3, cooldown: 0 },
  playerChomp: { clip: 'assets/Audio/gameplay-sfx/21-player-chomp.ogg', seconds: .51, volume: .58, priority: 2, cooldown: 160 },
  safe: { clip: 'assets/Audio/gameplay-sfx/04-safe-entry.ogg', seconds: 0.88, volume: 0.34, priority: 2, cooldown: 2000 },
  shieldExpired: { clip: 'assets/Audio/gameplay-sfx/05-shield-expired.ogg', seconds: 0.8, volume: 0.5, priority: 3, cooldown: 1000 },
  boostExpired: { clip: 'assets/Audio/gameplay-sfx/06-boost-expired.ogg', seconds: 0.68, volume: 0.32, priority: 2, cooldown: 1000 },
  defeat: { clip: 'assets/Audio/gameplay-sfx/07-defeat.ogg', seconds: 1.08, volume: 0.65, priority: 4, cooldown: 500 },
  revive: { clip: 'assets/Audio/gameplay-sfx/08-revive.ogg', seconds: 1.2, volume: 0.48, priority: 2, cooldown: 1000 },
  quest: { clip: 'assets/Audio/gameplay-sfx/09-quest-single-stroke.ogg', seconds: 0.13, volume: 0.42, priority: 2, cooldown: 500 },
  book: { clip: 'assets/Audio/gameplay-sfx/11-index-book.ogg', seconds: 0.68, volume: 0.28, priority: 0, cooldown: 160 },
  ui: { clip: 'assets/Audio/gameplay-sfx/12-ui-click.ogg', seconds: 0.48, volume: 0.24, priority: 0, cooldown: 100 },
  discovery: { clip: 'assets/Audio/fish-discovery.ogg', seconds: 0.92, volume: .74, priority: 3, cooldown: 0 }
} as const
export type GameSound = keyof typeof GAME_SFX
export const GAME_SFX_ASSETS = Object.values(GAME_SFX).map(sound => sound.clip)

// These catches have their own confirmed cue, even on the first discovery.
export function hasSpecialCatchSound(species: number): boolean {
  return species === SHARK_SPECIES || species === CROWN_MARLIN.index
}

interface Voice { entity: Entity; until: number; priority: number; pickup: boolean }
const voices: Voice[] = []
const lastPlayed = new Map<GameSound, number>()
let lastImportant = -Infinity

/** Reuse the existing pickup pool; no new audio entities or per-frame system. */
export function attachGameSoundVoices(entities: readonly Entity[]): void {
  voices.length = 0; lastPlayed.clear(); lastImportant = -Infinity
  for (const entity of entities) voices.push({ entity, until: 0, priority: -1, pickup: false })
}

function playClip(clip: string, seconds: number, volume: number, priority: number, pickup: boolean, pitch = 1): boolean {
  if (EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden) return false
  const now = Date.now()
  let voice = voices.find(slot => slot.until <= now || !AudioSource.get(slot.entity).playing)
  if (!voice) {
    for (const candidate of voices) if (candidate.priority <= priority
      && (!voice || candidate.priority < voice.priority || (candidate.priority === voice.priority && candidate.until < voice.until))) voice = candidate
  }
  if (!voice) return false
  const audio = AudioSource.getMutable(voice.entity)
  audio.volume = volume; audio.pitch = pitch
  AudioSource.playSound(voice.entity, clip)
  voice.until = now + seconds * 1000 / pitch; voice.priority = priority; voice.pickup = pickup
  return true
}

export function playGameSound(kind: GameSound): boolean {
  const sound = GAME_SFX[kind], now = Date.now()
  if (now - (lastPlayed.get(kind) ?? -Infinity) < sound.cooldown
    || (kind === 'ui' && now - lastImportant < 140)) return false
  if (!playClip(sound.clip, sound.seconds, sound.volume, sound.priority, false)) return false
  lastPlayed.set(kind, now)
  if (sound.priority >= 2) lastImportant = now
  return true
}

export function playPickupSound(clip: string, seconds: number, volume: number, pitch: number): void {
  playClip(clip, seconds, volume, 1, true, pitch)
}

export function updateGameSoundVoices(riding: boolean): void {
  const hidden = EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden
  for (const voice of voices) if (hidden || (!riding && voice.pickup)) {
    if (AudioSource.get(voice.entity).playing) AudioSource.stopSound(voice.entity)
    voice.until = 0; voice.priority = -1
  }
}
