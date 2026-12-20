import { AssetLoad, AudioSource, engine, Entity, Transform } from '@dcl/sdk/ecs'
import { SHARK_SPECIES } from '../shared/shark'
import { attachGameSoundVoices, GAME_SFX_ASSETS, hasSpecialCatchSound, playGameSound, playPickupSound, updateGameSoundVoices } from './gameSounds'

const COIN = 'assets/Audio/coin-collect.ogg'
const BITE = 'assets/Audio/fish-bite.ogg'

// This existing four-voice pool also carries local UI, warning, and result cues.
export class PickupSounds {
  private voices: Entity[] = []

  constructor() {
    const loader = engine.addEntity()
    Transform.create(loader)
    AssetLoad.create(loader, { assets: [COIN, BITE, ...GAME_SFX_ASSETS] })
    for (let i = 0; i < 4; i++) {
      const voice = engine.addEntity()
      Transform.create(voice)
      AudioSource.create(voice, { audioClipUrl: COIN, playing: false, loop: false, global: true })
      this.voices.push(voice)
    }
    attachGameSoundVoices(this.voices)
  }

  play(kind: number, discovery: boolean, species: number): void {
    // PvP and roaming catches only arrive through the deduplicated server pickup.
    if (kind === 2) { playGameSound('playerChomp'); return }
    if (kind === 1 && hasSpecialCatchSound(species)) {
      if (species === SHARK_SPECIES) playGameSound('sharkCatch')
      // The hunt result selects the Marlin winner and spectator sounds together.
      return
    }
    // The confirmed discovery popup owns its chime, including slow-image cases.
    if (discovery) return
    const coin = kind === 0
    playPickupSound(coin ? COIN : BITE, coin ? .27 : .94, coin ? .50 : .95,
      1 + (Math.random() * 2 - 1) * .04)
  }

  update(riding: boolean): void { updateGameSoundVoices(riding) }
}
