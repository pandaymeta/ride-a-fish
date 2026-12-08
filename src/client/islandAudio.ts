import { AssetLoad, AudioSource, EngineInfo, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { clamp, SPEED } from '../shared/config'
import { BOOST_MAX_MULTIPLIER } from '../shared/powerups'
import { islandRadius } from '../shared/islandProfile'
import { LOBBY_ISLAND } from '../shared/lobbyIsland'
import { LAGOON_CENTER_X, LAGOON_CENTER_Z } from '../shared/lagoon'
import { DANGER_ZONE, oceanZoneAt } from '../shared/oceanZones'

const SURF = 'assets/Audio/cozy-island/island-surf.ogg'
const WAKE = 'assets/Audio/cozy-island/swim-wake.ogg'
const JUMP = 'assets/Audio/cozy-island/jump-splash.ogg'
const LAND = 'assets/Audio/cozy-island/landing-splash.ogg'
const MUSIC = 'assets/Audio/cozy-island/island-music.ogg'
const DANGER_MUSIC = 'assets/Audio/danger-zone/reef-rivalry.mp3'

type Point = { x: number; z: number }

function source(audioClipUrl: string, volume: number, loop = false): Entity {
  const entity = engine.addEntity()
  Transform.create(entity)
  AudioSource.create(entity, { audioClipUrl, volume, global: true, loop, playing: false })
  return entity
}

function shoreDistance({ x, z }: Point): number {
  const island = LOBBY_ISLAND
  const dx = (x - island.x) / island.shoreRadiusX, dz = (z - island.z) / island.shoreRadiusZ
  const edge = island.irregular ? islandRadius(Math.atan2(dz, dx)) : 1
  return (Math.hypot(dx, dz) - edge) * Math.min(island.shoreRadiusX, island.shoreRadiusZ)
}

export class IslandAudio {
  private readonly surf = source(SURF, 0, true)
  private readonly wake = source(WAKE, 0, true)
  private readonly jump = source(JUMP, 0.69)
  private readonly land = source(LAND, 0.90)
  private readonly music = source(MUSIC, 0, true)
  private mixTime = 0
  private dangerMusic = false
  private hadFish = false
  private lastX = 0
  private lastZ = 0

  constructor() {
    const loader = engine.addEntity()
    Transform.create(loader)
    AssetLoad.create(loader, { assets: [SURF, WAKE, JUMP, LAND, MUSIC, DANGER_MUSIC] })
  }

  splash(landing: boolean): void {
    if (EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden) return
    AudioSource.playSound(landing ? this.land : this.jump, landing ? LAND : JUMP)
  }

  update(dt: number, player: Point, fish: Point | undefined, airborne: boolean, boosted: boolean, talking: boolean): void {
    if (EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden) {
      this.hadFish = false
      this.mixTime = 0
      for (const entity of [this.surf, this.wake, this.jump, this.land, this.music]) {
        if (AudioSource.get(entity).playing) AudioSource.stopSound(entity)
      }
      return
    }

    this.mixTime += dt
    if (!fish) this.hadFish = false
    if (this.mixTime < 0.085) return
    const elapsed = this.mixTime
    this.mixTime = 0
    const speed = fish && this.hadFish ? Math.hypot(fish.x - this.lastX, fish.z - this.lastZ) / elapsed : 0
    if (fish) {
      this.lastX = fish.x; this.lastZ = fish.z; this.hadFish = true
    }

    const musicLevel = talking ? 0.09 : fish ? 0.17 : 0.23
    const musicPlaying = this.updateMusic(elapsed, fish ?? player, musicLevel)
    const shoreProximity = Math.max(0, 1 - Math.max(0, shoreDistance(fish ?? player)) / 48)
    const surfLevel = 0.14 + 0.34 * shoreProximity
    const swim = clamp((speed - 0.28) / (SPEED - 0.28), 0, 1)
    const rush = boosted ? clamp((speed - SPEED) / (SPEED * (BOOST_MAX_MULTIPLIER - 1)), 0, 1) : 0
    const wakeLevel = fish && !airborne && speed <= SPEED * 2.5 ? 0.40 * swim + 0.50 * rush : 0
    this.mix(this.surf, SURF, surfLevel * (musicPlaying ? 0.85 : 1), elapsed)
    this.mix(this.wake, WAKE, wakeLevel, elapsed)

  }

  private updateMusic(elapsed: number, point: Point, level: number): boolean {
    const danger = oceanZoneAt(point, LAGOON_CENTER_X, LAGOON_CENTER_Z) === DANGER_ZONE
    if (danger !== this.dangerMusic) {
      // Fade the current track before swapping the one shared music source.
      if (AudioSource.get(this.music).playing) {
        this.mix(this.music, this.dangerMusic ? DANGER_MUSIC : MUSIC, 0, elapsed)
        if (AudioSource.get(this.music).playing) return true
      }
      this.dangerMusic = danger
      AudioSource.createOrReplace(this.music, {
        audioClipUrl: danger ? DANGER_MUSIC : MUSIC,
        global: true, loop: true, playing: false, volume: 0
      })
    }

    // Let the audio engine repeat the clip continuously in either zone.
    this.mix(this.music, this.dangerMusic ? DANGER_MUSIC : MUSIC, level, elapsed)
    return true
  }

  private mix(entity: Entity, clip: string, level: number, dt: number): void {
    const audio = AudioSource.get(entity)
    const volume = audio.volume ?? 0
    const next = volume + (level - volume) * (1 - Math.exp(-dt * 8))
    if (level <= 0.006 && next <= 0.008) {
      if (audio.playing) {
        AudioSource.stopSound(entity)
        AudioSource.getMutable(entity).volume = 0
      }
      return
    }
    if (Math.abs(next - volume) > 0.003) AudioSource.getMutable(entity).volume = next
    if (!audio.playing && next > 0.008) AudioSource.playSound(entity, clip)
  }
}
