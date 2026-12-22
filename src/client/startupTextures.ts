import {
  AssetLoad, assetLoadLoadingStateSystem, engine, Entity, GltfContainer, GltfNodeModifiers, LoadingState, Transform
} from '@dcl/sdk/ecs'
import { FISH_ATLASES } from './fishPortraits'
import { MYTHIC_RARITY_RAINBOW_TEXTURE, MYTHIC_RARITY_TEXT_TEXTURE } from './mythicRainbow'
import { POWERUP_ICONS } from '../shared/powerups'

export const MYTHIC_HUNT_BANNER = 'assets/Images/ui/mythic-hunt-banner.png'
export const HUD_SYMBOLS = 'assets/Images/ui/ride-hud-symbols.png'
export const COIN_TEXTURE = 'assets/Images/golden-coin.png'
export const SHOP_FRAME = 'assets/Images/ui/fish-shop-stall.png'
export const INDEX_ICON = 'assets/Images/ui/index-book-gold-hud.png'
export const INDEX_BOOK = 'assets/Images/ui/book/parchment-book-uniform.png'
export const INDEX_RARITY_DIAMOND = 'assets/Images/ui/book/rarity-diamond.png'
export const INDEX_TILE = 'assets/Images/ui/book/fish-tile-uniform.png'
export const INDEX_SILHOUETTES = 'assets/Images/ui/book/fish-silhouettes-uniform.png'
export const GUIDE_FRAME = 'assets/Images/ui/rean/dialogue-angular.png'
export const GUIDE_NAMEPLATE = 'assets/Images/ui/rean/nameplate-angular.png'
export const GUIDE_BUTTON = 'assets/Images/ui/rean/button-angular.png'
export const QUEST_FRAME = 'assets/Images/ui/rean/quest-parchment.png'
export const BOOST_TEXTURES: Readonly<Partial<Record<string, string>>> = {
  clownfish: 'assets/Images/KOFTE/Fish_05-boost.jpg',
  'sunset-discus': 'assets/Images/KOFTE/Fish_25-albedo.jpg',
  'royal-bannerfish': 'assets/Images/KOFTE/Fish_15-albedo.jpg',
  'aurora-koi': 'assets/Images/KOFTE/Fish_23-albedo.jpg',
  'abyssal-angler': 'assets/Images/KOFTE/Fish_11-albedo.jpg',
  'crown-marlin': 'assets/Images/KOFTE/Fish_01-albedo.jpg',
  'golden-cowfish': 'assets/Images/KOFTE/Fish_22-albedo.jpg'
}
export const FOOTPRINT_TEXTURE = 'assets/Images/sand-footprint.png'
export const SWIM_RIPPLES_TEXTURE = 'assets/Images/reference-swim-ripples.png'
export const SWIM_SPRAY_TEXTURE = 'assets/Images/reference-swim-spray.png'
export const DISCOVERY_SUNRAY_TEXTURE = 'assets/Images/ui/fish-discovery-sunray.png'
export const BOOST_SPLASH_TEXTURE = 'assets/Images/rounded-white-cyan-foam-v2.png'
export const MYTHIC_SPLASH_TEXTURE = 'assets/Images/rounded-rainbow-foam.png'
export const PICKUP_SPARKLE_TEXTURE = 'assets/Images/pickup-sparkle.png'
export const SHIELD_CELL_TEXTURE = 'assets/Images/shield-cell-palette-v1.png'

const firstUseTextures = [COIN_TEXTURE, INDEX_ICON, HUD_SYMBOLS, FOOTPRINT_TEXTURE,
  SWIM_RIPPLES_TEXTURE, SWIM_SPRAY_TEXTURE, BOOST_SPLASH_TEXTURE, PICKUP_SPARKLE_TEXTURE]
const priorityTextures = [...firstUseTextures, MYTHIC_SPLASH_TEXTURE, SHIELD_CELL_TEXTURE, DISCOVERY_SUNRAY_TEXTURE, FISH_ATLASES[0]]
const backgroundTextures = [INDEX_BOOK, SHOP_FRAME, INDEX_RARITY_DIAMOND, INDEX_TILE, INDEX_SILHOUETTES, ...FISH_ATLASES.slice(1),
  GUIDE_FRAME, GUIDE_NAMEPLATE, GUIDE_BUTTON, QUEST_FRAME, ...POWERUP_ICONS,
  MYTHIC_HUNT_BANNER, MYTHIC_RARITY_RAINBOW_TEXTURE, MYTHIC_RARITY_TEXT_TEXTURE,
  'assets/Images/ui/book/stat-hook.png', 'assets/Images/ui/book/stat-ruler.png',
  'assets/Images/ui/book/stat-coin.png', 'assets/Images/ui/book/stat-clock.png',
  ...Object.values(BOOST_TEXTURES).filter((path): path is string => !!path)]
const loaded = new Set<string>()
const MAX_ATTEMPTS = 3
const REQUEST_TIMEOUT_MS = 20_000
let waiting = true
let started = false

export function waitingForTextures(): boolean {
  return waiting
}

export function textureReady(path: string): boolean {
  return loaded.has(path)
}

// The resident set only grows. A newly ready texture replaces its UI fallback.
export function textureRevision(): number {
  return loaded.size
}

export function preloadStartupTextures(): void {
  if (started) return
  started = true
  const startedAt = Date.now()
  const requests = new Map<string, { attempts: number; requestedAt: number; retryAt: number; pending: boolean; failed: boolean }>()
  const loaders: { entity: Entity; outstanding: Set<string> }[] = []
  let backgroundStarted = false
  let warned = false
  let clock = 0
  for (const path of [...priorityTextures, ...backgroundTextures]) {
    requests.set(path, { attempts: 0, requestedAt: 0, retryAt: 0, pending: false, failed: false })
  }

  function request(paths: string[]): void {
    // Each new request has its own event buffer, including retries of a stalled load.
    for (let offset = 0; offset < paths.length; offset += 40) {
      const assets = paths.slice(offset, offset + 40)
      const attempts = new Map<string, number>()
      for (const path of assets) {
        const entry = requests.get(path)!
        entry.attempts++; entry.requestedAt = Date.now(); entry.pending = true
        attempts.set(path, entry.attempts)
      }
      const entity = engine.addEntity()
      const outstanding = new Set(assets)
      loaders.push({ entity, outstanding })
      Transform.create(entity)
      assetLoadLoadingStateSystem.registerAssetLoadLoadingStateEntity(entity, ({ asset, currentState }) => {
        const entry = requests.get(asset)
        if (!entry || !attempts.has(asset)) return
        if (currentState === LoadingState.FINISHED) {
          // A late success from an earlier attempt is still useful.
          loaded.add(asset); entry.pending = false; entry.failed = false
          outstanding.delete(asset)
        } else if (currentState === LoadingState.NOT_FOUND || currentState === LoadingState.FINISHED_WITH_ERROR) {
          outstanding.delete(asset)
          if (loaded.has(asset) || entry.attempts !== attempts.get(asset)) return
          entry.pending = false; entry.retryAt = Date.now() + 1_000
          entry.failed = entry.attempts >= MAX_ATTEMPTS
          if (entry.failed) console.log('[TEXTURES] Texture unavailable after retries:', asset)
        }
      })
      AssetLoad.create(entity, { assets })
    }
  }

  function check(dt: number): void {
    clock += dt
    if (clock < .25) return
    clock = 0
    const now = Date.now(), elapsed = now - startedAt
    // Give the small wake, sparkle and discovery images a head start over the book.
    if (!backgroundStarted && (elapsed >= 2_000 || priorityTextures.every(textureReady))) {
      backgroundStarted = true
      request(backgroundTextures)
    }
    waiting = elapsed < 5_000 && !firstUseTextures.every(textureReady)
    const retry: string[] = []
    for (const [path, entry] of requests) {
      if (loaded.has(path) || entry.failed || entry.attempts === 0) continue
      if (entry.pending && now - entry.requestedAt >= REQUEST_TIMEOUT_MS) {
        entry.pending = false; entry.retryAt = now
        entry.failed = entry.attempts >= MAX_ATTEMPTS
        if (entry.failed) console.log('[TEXTURES] Texture still unconfirmed after retries:', path)
      }
      if (!entry.pending && !entry.failed && now >= entry.retryAt) retry.push(path)
    }
    if (retry.length) request(retry)
    for (let i = loaders.length - 1; i >= 0; i--) if (!loaders[i].outstanding.size) {
      assetLoadLoadingStateSystem.removeAssetLoadLoadingStateEntity(loaders[i].entity)
      loaders.splice(i, 1)
    }
    const pending = [...requests].filter(([path, entry]) => !loaded.has(path) && !entry.failed).map(([path]) => path)
    if (elapsed >= 20_000 && pending.length && !warned) {
      warned = true
      console.log('[TEXTURES] Still loading in background:', JSON.stringify(pending))
    }
    if (backgroundStarted && !pending.length) {
      waiting = false
      engine.removeSystem(check)
      // Retain AssetLoad entities to keep their textures resident. Callbacks on
      // stalled requests remain bounded and can still accept a late completion.
    }
  }

  request(priorityTextures)
  engine.addSystem(check)
}

export function useEmbeddedIslandSand(): void {
  for (const [name, model] of [
    ['Sand Dune', 'central-bay-island-seed-top-v1.glb'],
    ['Sand Dune_2', 'central-bay-island-seed-warm-v1.glb']
  ]) {
    const entity = engine.getEntityOrNullByName(name)
    if (entity === null || GltfContainer.getOrNull(entity)?.src !== 'assets/Models/' + model) continue
    const current = GltfNodeModifiers.getOrNull(entity)
    const override = current?.modifiers.find(modifier => modifier.path === 'BeachIsland')?.material?.material
    const texture = override?.$case === 'pbr' ? override.pbr.texture?.tex : undefined
    if (texture?.$case !== 'texture' || texture.texture.src !== 'assets/Images/stylized-beach-sand-1k.jpg') continue

    // These models already contain the same image and their respective sand tints.
    // Preserve other node settings, including collisions and authored transforms.
    const modifiers = GltfNodeModifiers.getMutable(entity).modifiers
    const beach = modifiers.find(modifier => modifier.path === 'BeachIsland')
    if (beach) delete beach.material
  }
}
