import { state as hud } from '../ui/RideHud'
import { HUNT_HEIGHT, MOBILE_HUNT_SCALE, MYTHIC_NOTICE_HEIGHT, MYTHIC_NOTICE_WIDTH, state as zone } from '../ui/OceanZoneHud'
import { isMobile } from '@dcl/sdk/platform'
import { pickupCanvas } from './pickupProjection'
import { state as tutorial } from '../ui/TutorialHud'
import { formatGameNumber } from '../shared/formatNumber'
import type { SizeRow } from '../shared/leaderboard'

const FOUR_ROW_HEIGHT = 150
const QUEST_GAP = 28

let displayed: SizeRow[] | undefined

let lastWidth = 0, lastHeight = 0, lastCenter = 0, lastMobile = false, lastPlacement = 0

// Keep the zone on the physical screen centre, even with unequal phone insets.
// The coin and Index anchors also serve as pickup animation destinations.
function layoutHeader(width: number, height: number, centerFromRight: number, mobile: boolean): void {
  // Fit the desktop row from the centre of the zone to the far edge of the ranks.
  // Reserve the same outside margin even on phones with a notch on the right.
  const rowSpace = 276 / 2 + 12 + 218 + 12 + 80 + 20 + 330
  const availableScale = (centerFromRight - 18) / rowSpace
  const s = mobile ? Math.max(.74, Math.min(.84, availableScale)) : 1
  hud.headerScale = s
  const zoneWidth = 276 * s, cashWidth = 218 * s, indexWidth = 80 * s, gap = 12 * s
  zone.right = Math.max(0, Math.min(width - zoneWidth, centerFromRight - zoneWidth / 2))

  const controlsWidth = cashWidth + gap + indexWidth
  const inlineRight = zone.right - gap - controlsWidth
  const split = inlineRight < 18
  hud.indexRight = split ? Math.max(0, Math.min(width - controlsWidth, centerFromRight - controlsWidth / 2)) : inlineRight
  hud.cashRight = hud.indexRight + indexWidth + gap
  hud.indexTop = hud.cashTop = split ? 18 + 80 * s : 18
  hud.ranksTop = availableScale < s ? hud.indexTop + 80 * s : 18
  // Center the notice on the screen, independent of asymmetric device margins.
  zone.mythicNoticeLeft = mobile ? width / 2 - centerFromRight : 0
  const clearRanks = centerFromRight < MYTHIC_NOTICE_WIDTH / 2 + 330 * s + 18 + gap
  zone.mythicNoticeCenter = clearRanks
    ? hud.ranksTop + FOUR_ROW_HEIGHT * s + gap + MYTHIC_NOTICE_HEIGHT / 2 : '24%'
  if (mobile) {
    // Fit six full-size rows between native top controls and the timer. Reserve
    // the dock strip even while riding so mounting never shifts either panel.
    const timerAndGap = Math.ceil(HUNT_HEIGHT * MOBILE_HUNT_SCALE) + 16
    const questSpace = height - 180 - timerAndGap
    tutorial.questTop = Math.min(150, Math.max(98, questSpace - 268))
    tutorial.questHeight = Math.min(268, Math.max(236, questSpace - tutorial.questTop))
    zone.huntBottom = Math.min(180, height - tutorial.questTop - tutorial.questHeight - timerAndGap)
  }
}

// Leave space between the player and the score, including for wide letters and long names.
function fitName(name: string, availableWidth: number): { text: string; font: number } {
  const chars = Array.from(name)
  const width = (c: string) => /[ilI1 .]/.test(c) ? .36 : /[MW@]|[^ -~]/.test(c) ? 1 : /[A-Z]/.test(c) ? .78 : .63
  const units = chars.reduce((sum, c) => sum + width(c), 0)
  if (units * 16 <= availableWidth) return { text: name, font: Math.min(19, Math.floor(availableWidth / units)) }
  let available = availableWidth / 16 - 1, text = ''
  for (const c of chars) {
    available -= width(c)
    if (available < 0) break
    text += c
  }
  return { text: text + '…', font: 16 }
}

export function updateOnlineHud(rows: SizeRow[], placement: number): void {
  const canvas = pickupCanvas(true)
  const width = canvas.safeWidth
  const centerFromRight = canvas.left + width - canvas.width / 2
  const mobile = isMobile()
  const visible = rows.length && !hud.shopOpen && hud.indexDisplay !== 'flex' ? rows : undefined
  if (width !== lastWidth || canvas.safeHeight !== lastHeight || centerFromRight !== lastCenter || mobile !== lastMobile) {
    layoutHeader(width, canvas.safeHeight, centerFromRight, mobile)
    lastHeight = canvas.safeHeight
    lastCenter = centerFromRight
    lastWidth = width
    lastMobile = mobile
  } else if (displayed === visible && lastPlacement === placement) return
  displayed = visible
  lastPlacement = placement
  hud.ranksVisible = !!visible
  const extra = !!visible?.[3] && placement > 3
  hud.rank4Display = extra ? 'flex' : 'none'
  hud.rank4Label = extra ? '#' + placement : ''
  const s = hud.headerScale
  hud.ranksHeight = (extra ? FOUR_ROW_HEIGHT : 111) * s
  // Reserve the personal row so the quest panel stays put when the player's rank changes.
  if (!mobile) tutorial.questTop = visible ? hud.ranksTop + FOUR_ROW_HEIGHT + QUEST_GAP : hud.indexTop + 80
  if (!visible) return

  for (const slot of [1, 2, 3, 4] as const) {
    const row = visible[slot - 1]
    const you = !!row && (slot === 4 ? extra : slot === placement)
    const name = fitName(row?.name || '-', (you ? 99 : 133) * s)
    const size = row ? formatGameNumber(row.size) : '-'
    const units = size.length - (size.split(',').length - 1) * .5
    hud[`rank${slot}You`] = you
    hud[`rank${slot}Name`] = name.text
    hud[`rank${slot}NameFont`] = name.font
    hud[`rank${slot}Size`] = size
    hud[`rank${slot}SizeFont`] = Math.min(20, Math.floor(93 * s / (units * .68)))
  }
}
