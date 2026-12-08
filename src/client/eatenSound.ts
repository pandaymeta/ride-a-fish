import { AssetLoad, AudioSource, EngineInfo, engine, Transform } from '@dcl/sdk/ecs'

import { GAME_SFX } from './gameSounds'

const DEFEAT = GAME_SFX.defeat.clip

// One local voice survives removal of the fish and its teleport back to the lobby.
export class EatenSound {
  private voice = engine.addEntity()
  private seen = new Set<string>()

  constructor() {
    Transform.create(this.voice)
    AssetLoad.create(this.voice, { assets: [DEFEAT] })
    AudioSource.create(this.voice, { audioClipUrl: DEFEAT, playing: false, loop: false, global: true, volume: GAME_SFX.defeat.volume })
  }

  play(eventId: string): void {
    if (this.seen.has(eventId)) return
    this.seen.add(eventId)
    if (this.seen.size > 32) this.seen.delete(this.seen.values().next().value!)
    if (EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden) return
    AudioSource.playSound(this.voice, DEFEAT)
  }

  update(): void {
    if (EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden && AudioSource.get(this.voice).playing) {
      AudioSource.stopSound(this.voice)
    }
  }
}
