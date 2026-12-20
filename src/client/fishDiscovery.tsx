/** @jsx ReactEcs.createElement */
import ReactEcs, { ReactEcsRenderer } from '@dcl/sdk/react-ecs'
import { isMobile } from '@dcl/sdk/platform'
import { hasSpecialCatchSound, playGameSound } from './gameSounds'
import { EngineInfo, engine } from '@dcl/sdk/ecs'
import { COLLECTIBLE_SPECIES, SPECIES } from '../shared/config'
import { RARITY_COLORS } from '../shared/fishRarity'
import { FishDiscoveryHud, state } from '../ui/FishDiscoveryHud'
import { PORTRAITS, portraitUvs } from './fishPortraits'
import { DISCOVERY_SUNRAY_TEXTURE, textureReady } from './startupTextures'

const DURATION = 3.8
const ICON_SIZE = 212
const RAY_UVS = Array.from({ length: 360 }, (_, frame) => {
  const angle = frame * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle)
  const result: number[] = []
  for (const [x, y] of [[-.5, -.5], [-.5, .5], [.5, .5], [.5, -.5]]) {
    result.push(.5 + x * c - y * s, .5 + x * s + y * c)
  }
  return result
})

// The first profile hydrates saved discoveries silently. Only subsequent, server-confirmed
// new species enter this queue; local contact prediction never awards a discovery popup.
export class FishDiscovery {
  private initialized = false
  private known = new Set<number>()
  private queue: number[] = []
  private current: number | undefined
  private age = 0
  private chimePlayed = false

  constructor(private readonly onDiscovery?: (species: number) => void) {
    state.hidden = true
    ReactEcsRenderer.addUiRenderer(engine.addEntity(), () => state.hidden ? null : <FishDiscoveryHud />, {
      virtualWidth: 1920, virtualHeight: 1080, zIndex: 170
    })
  }

  applyProfile(counts: readonly number[]): void {
    for (const fish of COLLECTIBLE_SPECIES) {
      if (!(counts[fish.index] > 0) || this.known.has(fish.index)) continue
      this.known.add(fish.index)
      if (this.initialized) {
        this.queue.push(fish.index)
        this.onDiscovery?.(fish.index)
      }
    }
    this.initialized = true
  }

  update(dt: number, available: boolean): void {
    if (!available || EngineInfo.getOrNull(engine.RootEntity)?.sceneHidden) {
      state.hidden = true
      return
    }
    if (this.current === undefined) {
      // Keep a discovery queued until both images are ready. Slow downloads must
      // not consume its display time, and one failed portrait must not block others.
      const ready = this.queue.findIndex(species => textureReady(PORTRAITS[SPECIES[species].bookSlot].src) && textureReady(DISCOVERY_SUNRAY_TEXTURE))
      if (ready < 0) return
      this.current = this.queue.splice(ready, 1)[0]
      this.age = 0
      this.chimePlayed = hasSpecialCatchSound(this.current)
      const fish = SPECIES[this.current]
      state.name = '<b>' + fish.name.toUpperCase() + '</b>'
      state.image = PORTRAITS[fish.bookSlot].src
      state.rarityColor = { ...RARITY_COLORS[fish.rarity], a: 1 }
      state.nameWidth = isMobile()
        ? Math.min(400, Math.max(220, fish.name.length * 23 + 44))
        : Math.min(370, Math.max(210, fish.name.length * 18 + 44))
      state.nameLeft = (400 - state.nameWidth) / 2
      state.nameFont = Math.min(30, Math.floor((state.nameWidth - 36) / (fish.name.length * .72)))
    }
    this.age = Math.min(DURATION, this.age + Math.max(0, dt))
    if (this.age >= DURATION) {
      this.current = undefined
      state.hidden = true
      return
    }
    state.hidden = false
    if (!this.chimePlayed) this.chimePlayed = playGameSound('discovery')
    state.opacity = Math.min(1, this.age / .18, (DURATION - this.age) / .45)
    const t = Math.min(1, this.age / .32), end = t - 1
    const pop = 1 + 2.70158 * end * end * end + 1.70158 * end * end
    state.iconSize = ICON_SIZE * (.82 + .18 * pop)
    // Rock the image 8 degrees each way using the existing cached UV rotations.
    // The image stays centered, and the ray and text retain their own animation.
    const tiltDegrees = Math.sin(this.age * Math.PI * 2 / .85) * 8
      * Math.min(1, this.age / .25, (DURATION - this.age) / .35)
    state.iconLeft = (400 - state.iconSize) / 2
    state.iconTop = 156 - state.iconSize / 2
    state.iconUvs = portraitUvs(SPECIES[this.current].bookSlot, RAY_UVS[(Math.round(tiltDegrees) + 360) % RAY_UVS.length])
    state.rayUvs = RAY_UVS[Math.floor(this.age * 40) % RAY_UVS.length]
  }
}
