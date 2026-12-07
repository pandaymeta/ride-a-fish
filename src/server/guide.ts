import { engine, getWorldPosition } from '@dcl/sdk/ecs'
import { room } from '../shared/messages'
import { FISH_INTRO_KIND, GUIDE_NAME, GUIDE_RANGE } from '../shared/tutorial'
import { ProgressStore } from './progress'

interface PlayerPosition { x: number; y: number; z: number }
// Guide acknowledgement records tutorial UI only. Boarding keeps its own ownership and position checks.
export function registerGuide(store: ProgressStore, playerAtDock: (address: string) => PlayerPosition | undefined,
  sendProfile: (address: string) => void): void {
  function reply(address: string, kind: number, status: string): void {
    void room.send('guideResult', { kind, status }, { to: [address] })
  }
  room.onMessage('guideTalk', (_, context) => {
    if (!context) return
    const address = context.from.toLowerCase(), kind = store.dialogue(address)
    if (kind === undefined) { sendProfile(address); return }
    const guide = engine.getEntityOrNullByName(GUIDE_NAME), player = playerAtDock(address)
    if (guide === null || !player) return
    const p = getWorldPosition(engine, guide)
    if (Math.hypot(player.x - p.x, player.z - p.z) > GUIDE_RANGE + 0.5 || Math.abs(player.y - p.y) > 2) return
    void room.send('guideDialogue', { kind }, { to: [address] })
  })
  room.onMessage('guideAcknowledge', (data, context) => {
    if (!context || (data.kind !== 0 && data.kind !== 1 && data.kind !== FISH_INTRO_KIND)) return
    const address = context.from.toLowerCase(), profile = store.profile(address)
    if (!profile) { reply(address, data.kind, 'profile_pending'); return }
    if (profile.tutorialDialogues & (1 << data.kind)) {
      sendProfile(address); reply(address, data.kind, 'confirmed'); return
    }
    // Safe to retry after walking away: no rewards, scores, or shared fish are changed here.
    const recorded = data.kind === FISH_INTRO_KIND ? store.acknowledgeFishIntroduction(address)
      : store.acknowledgeGuide(address, data.kind)
    if (recorded) {
      sendProfile(address); reply(address, data.kind, 'confirmed')
      void store.flush(address)
    } else { sendProfile(address); reply(address, data.kind, 'progress_changed') }
  })
}
