/** @jsx ReactEcs.createElement */
import ReactEcs, { Label, ReactEcsRenderer, ScreenInsetArea, UiEntity } from '@dcl/sdk/react-ecs'
import { engine, getWorldPosition, getWorldRotation, Transform } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { PLAYER_SKINS } from '../shared/config'
import { RARITY_TEXT_COLORS } from '../shared/fishRarity'
import { formatGameNumber } from '../shared/formatNumber'
import type { PlayerProfile } from '../shared/messages'
import { state as hud } from '../ui/RideHud'
import { SHOP_SKINS, type FishShop } from './fishShop'
import { PORTRAITS } from './fishPortraits'
import { pickupCanvas, projectPickup } from './pickupProjection'
import { COIN_TEXTURE, HUD_SYMBOLS, SHOP_FRAME } from './startupTextures'
import { playGameSound } from './gameSounds'
import { MythicRarityText } from './mythicRarityText'

const CREAM = { r: 1, g: .96, b: .8, a: 1 }
const INK = { r: .25, g: .1, b: .045, a: 1 }
const SELECTED_YELLOW = { r: 1, g: .88, b: .4, a: 1 }
const HOVER_WOOD = { r: .46, g: .25, b: .08, a: 1 }
const GOLD = { r: 1, g: .77, b: .21, a: 1 }
const WOOD = { r: .21, g: .105, b: .06, a: .94 }
const RUST = { r: .52, g: .125, b: .06, a: 1 }
const WHITE = { r: 1, g: 1, b: .97, a: 1 }
const FULL = { width: '100%', height: '100%', pointerFilter: 'none' } as const

// Only the narrow shop ribbons abbreviate millions. The purchase details
// and balance always show the exact number of coins.
function ribbonPrice(price: number): string {
  return price >= 1_000_000 ? price / 1_000_000 + 'M' : formatGameNumber(price)
}

function numberWidth(text: string, font: number): number {
  return Math.ceil((text.length - Math.floor(text.length / 4) * .5) * font * .68) + 4
}

function portrait(skin: number, size: number, position?: { left: number; top: number }) {
  const tile = PORTRAITS[PLAYER_SKINS[skin].bookSlot]
  return <UiEntity uiTransform={{ width: size, height: size, pointerFilter: 'none',
    ...(position ? { positionType: 'absolute' as const, position } : {}) }}
    uiBackground={{ texture: { src: tile.src }, textureMode: 'stretch', uvs: tile.uvs }} />
}

function coin(size: number) {
  return <UiEntity uiTransform={{ width: size, height: size, margin: { right: size * .15 }, pointerFilter: 'none' }}
    uiBackground={{ texture: { src: COIN_TEXTURE }, textureMode: 'stretch' }} />
}

function label(text: string, size: number, color = CREAM, width: number | '100%' = '100%') {
  return <Label value={'<b>' + text + '</b>'} fontSize={size} color={color} textAlign="middle-center" textWrap="nowrap"
    uiTransform={{ width, height: '100%', pointerFilter: 'none' }} />
}

function hover(shop: FishShop, id: number) {
  if (isMobile()) return
  return { onMouseEnter: () => { shop.hover = id }, onMouseLeave: () => { if (shop.hover === id) shop.hover = -1 } }
}

// Coordinates in the 1024 x 654 stall texture. Reuse its painted nameplate
// for the selected price and the ALL tab.
function crop(x: number, y: number, w: number, h: number) {
  const l = x / 1024, r = (x + w) / 1024, t = 1 - y / 654, b = 1 - (y + h) / 654
  return [l, b, l, t, r, t, r, b]
}

const RIBBON = crop(632, 368, 234, 46)
const CARD_ROWS = [192, 359]
const CARD_COLS = [155, 299, 442]
const BUY = PLAYER_SKINS.length

function panel(shop: FishShop, p: PlayerProfile, k: number) {
  const mobile = isMobile()
  const hitPadding = mobile ? 12 : 0
  const box = (x: number, y: number, width: number, height: number) => ({
    positionType: 'absolute', position: { left: x * k, top: y * k }, width: width * k, height: height * k,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', pointerFilter: 'none'
  } as const)
  const skin = shop.selected, fish = PLAYER_SKINS[skin], size = p.mountSizes[skin]
  const owned = size > 0
  const shortfall = owned ? 0 : Math.max(0, fish.price - p.cash)
  const canBuy = !owned && !shop.waiting && shortfall === 0
  const action = owned ? 'OWNED' : shop.waiting ? 'WAITING…' : shop.confirming ? 'CONFIRM BUY' : 'BUY'
  const ownedCount = SHOP_SKINS.filter(id => p.mountSizes[id] > 0).length
  const balance = formatGameNumber(p.cash)
  const price = formatGameNumber(fish.price)
  const message = shop.message || (shortfall ? 'Need ' + formatGameNumber(shortfall) + ' more' : '')
  // Center the visible details between the name ribbon and the buy button.
  const rows = message ? 3 : 2
  const spacing = message ? 33 : 38
  const firstRow = 469 - (rows - 1) * spacing / 2
  const name = fish.name.toUpperCase()
  const actionSize = action.length > 9 ? 18 : action.length > 5 ? 23 : shop.hover === BUY && canBuy ? 33 : 30
  const raisedText = (value: string, font: number, w: number, h: number) =>
    mobile ? label(value, font * k, WHITE) : <UiEntity uiTransform={box(0, 0, w, h)}>
      <UiEntity uiTransform={box(0, 2, w, h)}>{label(value, font * k, { r: .07, g: .1, b: .025, a: .55 })}</UiEntity>
      {label(value, font * k, WHITE)}
    </UiEntity>

  return <UiEntity uiTransform={{ width: 1024 * k, height: 654 * k, pointerFilter: 'block' }}
    uiBackground={{ texture: { src: SHOP_FRAME }, textureMode: 'stretch' }}>
    <UiEntity uiTransform={box(187, 95, 148, 38)}>
      {portrait(p.equippedMount || skin, 34 * k)}
      {label(ownedCount + '/' + SHOP_SKINS.length + ' OWNED', 16 * k, CREAM, 102 * k)}
    </UiEntity>
    <UiEntity uiTransform={box(681, 95, 146, 38)}>
      {coin(25 * k)}
      {label(balance, Math.min(21, 163 / balance.length) * k, CREAM, Math.min(107, balance.length * 13 + 5) * k)}
    </UiEntity>
    <UiEntity key="close" uiTransform={{ ...(mobile ? box(915, 4, 106, 98) : box(925, 12, 92, 79)), pointerFilter: 'block' }}
      onMouseDown={() => { playGameSound('ui'); shop.close() }} />

    <UiEntity uiTransform={box(49, 212, 84, 40)}
      uiBackground={{ texture: { src: SHOP_FRAME }, textureMode: 'stretch', uvs: RIBBON }}>
      {label('ALL', 17 * k, INK)}
    </UiEntity>

    <Label value="<b>BUY A FISH TO RIDE ON</b>" fontSize={20 * k} color={INK}
      textAlign="middle-center" textWrap="nowrap" uiTransform={box(155, 160, 419, 30)} />

    {SHOP_SKINS.map((id, i) => {
      const item = PLAYER_SKINS[id]
      const owned = p.mountSizes[id] > 0
      const active = id === skin, focus = shop.hover === id
      const caption = owned ? 'OWNED' : ribbonPrice(item.price)
      const compact = caption.endsWith('M')
      const captionFont = owned ? 17 : compact ? 22 : 19
      const captionWidth = owned ? 120 : compact ? caption.length * 15 + 4 : numberWidth(caption, captionFont)
      const x = CARD_COLS[i % 3], y = CARD_ROWS[Math.floor(i / 3)]
      const stripY = i < 3 ? 119 : 120
      const side = focus ? 130 : active ? 126 : 119
      return <UiEntity key={item.id} uiTransform={{ ...box(x, y, 132, 155), pointerFilter: 'block' }}
        {...hover(shop, id)} onMouseDown={() => shop.select(id)}>
        {portrait(id, side * k, { left: (130 - side) * k / 2, top: (119 - side) * k / 2 })}
        {active && <UiEntity uiTransform={box(-1, stripY, 134, 34)}
          uiBackground={{ texture: { src: SHOP_FRAME }, textureMode: 'stretch', uvs: RIBBON }} />}
        <UiEntity uiTransform={box(0, stripY, 132, 34)}>
          {!owned && coin((compact ? 24 : 20) * k)}
          {label(caption, captionFont * k, active ? INK : WHITE, captionWidth * k)}
        </UiEntity>
      </UiEntity>
    })}

    {portrait(skin, 226 * k, { left: 636 * k, top: 145 * k })}
    <UiEntity uiTransform={box(634, 367, 230, 46)}>
      {label(name, Math.min(23, 298 / name.length) * k, INK)}
    </UiEntity>
    <UiEntity uiTransform={box(642, firstRow - 14, 216, 28)}>
      {fish.rarity === 'Mythic'
        ? <MythicRarityText panel="shop" fontSize={20 * k} />
        : label(fish.rarity, 20 * k, RARITY_TEXT_COLORS[fish.rarity])}
    </UiEntity>
    <UiEntity uiTransform={box(642, firstRow + spacing - 15, 216, 30)}>
      {!owned && coin(24 * k)}
      {owned ? label('Size ' + formatGameNumber(size), 17 * k, INK)
        : label(price, 21 * k, INK, (price.length * 12 + 8) * k)}
    </UiEntity>
    {!!message && <UiEntity uiTransform={box(643, firstRow + (rows - 1) * spacing - 14, 213, 28)}>
      {label(message, Math.min(16, 364 / message.length) * k, RUST)}
    </UiEntity>}
    <UiEntity key="action" uiTransform={{ ...box(658, 526 - hitPadding, 179, 72 + 2 * hitPadding),
      pointerFilter: canBuy ? 'block' : 'none' }}
      {...(canBuy ? hover(shop, BUY) : undefined)} onMouseDown={canBuy ? () => shop.submit(skin) : undefined}>
      {!canBuy && <UiEntity uiTransform={{ ...box(2, 2 + hitPadding, 174, 66), borderRadius: 14 * k }}
        uiBackground={{ color: { r: .16, g: .15, b: .045, a: .44 } }} />}
      {raisedText(action, actionSize, 179, 72)}
    </UiEntity>
  </UiEntity>
}

const VISIBLE_MOUNTS = 5
// Mirror the leaderboard pointer for the previous button.
const PREVIOUS_UVS = [1, 0, 1, .5, .5, .5, .5, 0]
const NEXT_UVS = [.5, 0, .5, .5, 1, .5, 1, 0]

function switcher(shop: FishShop, p: PlayerProfile, owned: number[], first: number, move: (step: number) => void) {
  const mobile = isMobile()
  const side = mobile ? 84 : 78
  const scroll = owned.length > VISIBLE_MOUNTS
  const cards = owned.map(skin => {
    const size = formatGameNumber(p.mountSizes[skin])
    return { skin, size, width: Math.max(side, numberWidth(size, 16) + 8) }
  })
  const visible = scroll
    ? Array.from({ length: VISIBLE_MOUNTS }, (_, i) => cards[(first + i) % cards.length])
    : cards
  // Size the strip for the widest five so the arrows stay still as large fish scroll by.
  const rowWidth = cards.map(card => card.width + 8).sort((a, b) => b - a)
    .slice(0, VISIBLE_MOUNTS).reduce((sum, width) => sum + width, 0)
  const focus = visible.find(entry => entry.skin === shop.hover)
  const hitWidth = mobile ? 82 : 60
  const diameter = mobile ? 56 : 46
  function arrow(step: -1 | 1) {
    const id = step < 0 ? -2 : -3
    return <UiEntity key={step < 0 ? 'previous' : 'next'} uiTransform={{
      width: hitWidth, height: side, alignItems: 'center', justifyContent: 'center', pointerFilter: 'block'
    }} {...hover(shop, id)} onMouseDown={() => move(step)}>
      <UiEntity uiTransform={{ width: diameter, height: diameter, borderRadius: diameter / 2,
        borderWidth: 1.5, borderColor: GOLD, pointerFilter: 'none' }}
        uiBackground={{ color: shop.hover === id ? HOVER_WOOD : WOOD }}>
        <UiEntity uiTransform={FULL} uiBackground={{ texture: { src: HUD_SYMBOLS },
          textureMode: 'stretch', uvs: step < 0 ? PREVIOUS_UVS : NEXT_UVS }} />
      </UiEntity>
    </UiEntity>
  }
  const prompt = owned.length > 1 ? 'Choose a fish to ride' : ''
  const hint = shop.message || (shop.waiting ? 'Switching…' : focus ? PLAYER_SKINS[focus.skin].name : prompt)
  return <UiEntity uiTransform={{ width: '100%', height: side + 56, positionType: 'absolute',
    position: { left: 0, bottom: mobile ? 32 : 28 }, justifyContent: 'flex-end', alignItems: 'center',
    flexDirection: 'column', pointerFilter: 'none' }}>
    {!!hint && <UiEntity uiTransform={{ width: 268, height: 35, borderRadius: 13, margin: { bottom: 7 }, pointerFilter: 'none' }}
      uiBackground={{ color: WOOD }}>{label(hint, 18)}</UiEntity>}
    <UiEntity uiTransform={{ width: rowWidth + (scroll ? 2 * hitWidth : 0), height: side,
      flexDirection: 'row', alignItems: 'center', pointerFilter: 'none' }}>
      {scroll && arrow(-1)}
      <UiEntity uiTransform={{ width: rowWidth, height: side, flexDirection: 'row', justifyContent: 'center', pointerFilter: 'none' }}>
        {visible.map(({ skin, size, width }, slot) => {
          const selected = p.equippedMount === skin
          return <UiEntity key={slot} uiTransform={{ width, height: side, margin: { left: 4, right: 4 },
            borderRadius: 12, borderWidth: 2, borderColor: selected ? GOLD : { r: .86, g: .65, b: .4, a: 1 },
            flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerFilter: 'block' }}
            uiBackground={{ color: selected ? SELECTED_YELLOW : shop.hover === skin ? HOVER_WOOD : WOOD }}
            {...hover(shop, skin)} onMouseDown={() => shop.submit(skin)}>
            {portrait(skin, side - 29)}
            <UiEntity uiTransform={{ width: width - 6, height: 20, pointerFilter: 'none' }}>{label(size, 16, selected ? INK : CREAM)}</UiEntity>
          </UiEntity>
        })}
      </UiEntity>
      {scroll && arrow(1)}
    </UiEntity>
  </UiEntity>
}

function sizesMatch(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

// Mobile routes world interaction through a separate action button. Project
// the front of the stall into the HUD so a tap on the building also works.
const STOREFRONT_CORNERS = [
  Vector3.create(-.42, .045, .14), Vector3.create(.42, .045, .14),
  Vector3.create(-.42, .51, .14), Vector3.create(.42, .51, .14)
]

function shopTouchTarget(shop: FishShop) {
  if (!shop.canOpen || shop.model === null) return null
  const pose = Transform.getOrNull(shop.model)
  if (!pose) return null
  const position = getWorldPosition(engine, shop.model), rotation = getWorldRotation(engine, shop.model)
  const canvas = pickupCanvas(true)
  const corners = STOREFRONT_CORNERS.map(corner => {
    const offset = Vector3.multiply(corner, pose.scale)
    return projectPickup(Vector3.add(position, Vector3.rotate(offset, rotation)), canvas, true)
  })
  if (!corners.every(point => point !== null)) return null
  const left = Math.max(0, Math.min(...corners.map(p => p.x)) - canvas.left)
  const top = Math.max(0, Math.min(...corners.map(p => p.y)) - canvas.top)
  const right = Math.min(canvas.safeWidth, Math.max(...corners.map(p => p.x)) - canvas.left)
  const bottom = Math.min(canvas.safeHeight, Math.max(...corners.map(p => p.y)) - canvas.top)
  if (right <= left || bottom <= top) return null
  return <UiEntity key="shop-touch" uiTransform={{ positionType: 'absolute',
    position: { left, top }, width: right - left, height: bottom - top, pointerFilter: 'block' }}
    onMouseUp={() => shop.openShop()} />
}

export function setupShopOverlay(shop: FishShop): void {
  // Keep one immutable view between frames. Server snapshots may reuse or
  // replace their arrays, so compare the mount sizes by value.
  let cached: {
    view: ReturnType<typeof panel>
    first: number; count: number
    open: boolean; mobile: boolean; scale: number; selected: number; hover: number
    waiting: boolean; confirming: boolean; message: string; cash: number; equipped: number; sizes: number[]
  } | undefined
  let first = 0
  function move(step: number) {
    if (!cached || cached.open || cached.count <= VISIBLE_MOUNTS) return
    first = (first + step + cached.count) % cached.count
    playGameSound('ui')
  }
  ReactEcsRenderer.addUiRenderer(engine.addEntity(), () => {
    const p = shop.profile
    if (!p || hud.indexDisplay === 'flex' || (!shop.open && hud.boardingDisplay === 'flex')) {
      // Removing a hovered card can skip its mouse-leave event.
      if (cached && !cached.open) shop.hover = -1
      cached = undefined
      return null
    }
    const mobile = isMobile(), open = shop.open, message = shop.message
    let scale = 1
    if (open) {
      const canvas = pickupCanvas(true)
      scale = Math.min(1.36, (canvas.safeWidth - 36) / 1024, (canvas.safeHeight - 32) / 654)
    }
    if (!cached || first !== cached.first || open !== cached.open || mobile !== cached.mobile || scale !== cached.scale ||
      cached.hover !== shop.hover || cached.message !== message || cached.waiting !== shop.waiting ||
      cached.equipped !== p.equippedMount || !sizesMatch(p.mountSizes, cached.sizes) ||
      (open && (cached.selected !== shop.selected || cached.cash !== p.cash || cached.confirming !== shop.confirming))) {
      const owned = open ? [] : p.mountSizes.flatMap((mass, skin) => mass > 0 ? [skin] : [])
      // Start with the equipped fish in view, then let the player browse independently.
      if (!cached || cached.open || owned.length !== cached.count) {
        first = Math.max(0, owned.indexOf(p.equippedMount) + 1 - VISIBLE_MOUNTS)
      }
      cached = {
        first, count: owned.length,
        open, mobile, scale, message, selected: shop.selected, hover: shop.hover, waiting: shop.waiting,
        confirming: shop.confirming, cash: p.cash, equipped: p.equippedMount, sizes: p.mountSizes.slice(),
        view: open ? panel(shop, p, scale) : switcher(shop, p, owned, first, move)
      }
    }
    return <UiEntity uiTransform={FULL}
      uiBackground={open ? { color: { r: .01, g: .055, b: .07, a: .29 } } : undefined}>
      <ScreenInsetArea uiTransform={{ pointerFilter: 'none' }}>
        <UiEntity uiTransform={{ ...FULL, justifyContent: 'center', alignItems: 'center' }}>
          {mobile && !open && shopTouchTarget(shop)}
          {cached.view}
        </UiEntity>
      </ScreenInsetArea>
    </UiEntity>
  }, { screenInset: 'none', zIndex: 185 })
}
