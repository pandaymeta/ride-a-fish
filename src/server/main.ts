import { cleanDisplayName } from '../shared/defeatDialogue'
import { TUTORIAL_RIDE, TUTORIAL_FOOD, TUTORIAL_FISH, TUTORIAL_SPEED, TUTORIAL_SHIELD, TUTORIAL_DOCK } from '../shared/tutorial'
import { SPEED_POWERUP } from '../shared/powerups'
import { registerGuide } from './guide'
import { engine, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { fishSeatY } from '../shared/fishGeometry'
import { FOOD_COUNT, onPlatform, SEA_Y, SPECIES } from '../shared/config'
import { readNpcAnchors } from '../shared/npcs'
import { room } from '../shared/messages'
import { SNAPSHOT_FISH_PER_PART, splitSnapshot } from '../shared/snapshots'
import { Arena } from './arena'
import { nearestDockLanding } from '../shared/dockSurfaces'
import { BOARDING_SPOTS, withinBoardingRange } from '../shared/boarding'
import { DockReservations } from './dockReservations'
import { ProgressStore } from './progress'
import { PlayerPositions } from './playerPositions'

export function startServer(localPreview = false): void {
  const arena = new Arena(readNpcAnchors())
  const store = new ProgressStore(!localPreview)
  if (localPreview) console.log('[SERVER] Preview progress is temporary; each preview session starts fresh.')
  const runId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  const playerPositions = new PlayerPositions()
  const displayNames = new Map<string, string>()
  const identities = new Map<string, { guest: boolean; position?: { x: number; y: number; z: number } }>()
  const boarding = new DockReservations(arena, address => store.parkedMass(address),
    address => store.players.has(address) && identities.has(address) && !store.hasPendingRevival(address))
  const lastEnter = new Map<string, number>()
  const boardReplies = new Map<string, { status: string; at: number }>()
  const acceptedBoards = new Map<string, { requestId: string; fishId: number }>()
  const joining = new Set<string>()
  const loadRetries = new Map<string, { failures: number; at: number }>()
  const missingSince = new Map<string, number>()
  const catchSaves = new Set<string>()
  let accumulated = 0, snapshotClock = 0, profileClock = 0, boardingClock = 0

  function refreshIdentities(): void {
    identities.clear()
    for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
      const t = Transform.getOrNull(entity)
      const address = identity.address.toLowerCase()
      const position = t?.position ?? playerPositions.get(address, arena.time)
      // Multiple entities can describe one player. An identity-only entry must not erase a valid position.
      if (t?.position || !identities.get(address)?.position) identities.set(address, { guest: identity.isGuest, position })
    }
  }
  function notice(address: string, message: string): void {
    void room.send('notice', { message }, { to: [address] })
  }
  function sendProfile(address: string): void {
    const profile = store.profile(address)
    if (profile) void room.send('profile', profile, { to: [address] })
  }

  function sendSnapshot(address?: string): void {
    const snapshot = { ...arena.snapshot(), runId }
    const options = address ? { to: [address] } : undefined
    if (snapshot.fish.length <= SNAPSHOT_FISH_PER_PART) void room.send('snapshot', snapshot, options)
    else for (const part of splitSnapshot(snapshot)) void room.send('snapshotPart', part, options)
  }

  function lesson(address: string, bit: number): void {
    if (store.lesson(address, bit)) {
      sendProfile(address)
      catchSaves.add(address)
      console.log('[SERVER] Tutorial lesson:', address, bit)
    }
  }
  registerGuide(store, address => {
    refreshIdentities()
    const fish = arena.getMount(address)
    return fish && fish.boardState !== 0 ? undefined : identities.get(address)?.position
  }, sendProfile)

  async function admitPlayer(address: string, guest: boolean): Promise<void> {
    if (joining.has(address)) return
    const retry = loadRetries.get(address)
    if (retry && Date.now() < retry.at) {
      void room.send('progressStatus', { status: 'load_failed' }, { to: [address] })
      return
    }
    joining.add(address)
    if (!store.players.has(address)) void room.send('progressStatus', { status: 'loading' }, { to: [address] })
    try {
      if (!await store.load(address, guest)) {
        const failures = Math.min((retry?.failures ?? 0) + 1, 4)
        loadRetries.set(address, { failures, at: Date.now() + Math.min(30000, 2000 * 2 ** failures) })
        void room.send('progressStatus', { status: 'load_failed' }, { to: [address] })
        return
      }
      loadRetries.delete(address)
      if (!identities.has(address)) return
      sendProfile(address)
      boarding.join(address)
    } finally { joining.delete(address) }
  }

  // The transport supplies the sender; a client cannot report another player's position.
  // Engine transforms take precedence. Reports also work in published scenes without that stream.
  room.onMessage('riderPosition', (position, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    refreshIdentities()
    if (!identities.has(address)) return
    playerPositions.report(address, position, arena.time, arena.getMount(address))
  })

  room.onMessage('hello', (data, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    refreshIdentities()
    const identity = identities.get(address)
    if (identity) {
      const name = cleanDisplayName(data.displayName)
      if (name) displayNames.set(address, name)
      void admitPlayer(address, identity.guest)
    }
  })
  room.onMessage('resolveRevival', (data, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    refreshIdentities()
    if (!identities.has(address) || !store.players.has(address)) return
    // Only intent crosses the wire: the server owns the quote, balance and restored size.
    const ready = BOARDING_SPOTS.length > 0 && !arena.getMount(address)
    const result = store.hasPendingRevival(address) && !ready
      ? { status: 'not_ready', changed: false } : store.resolveRevival(address, data.eventId, data.choice)
    if (result.changed || result.status === 'already_resolved') boarding.join(address)
    const profile = store.profile(address)!
    void room.send('revivalResult', { eventId: data.eventId, status: result.status,
      cash: profile.cash, cashRevision: profile.cashRevision, mass: store.parkedMass(address) }, { to: [address] })
    sendProfile(address)
    if (result.changed) void store.flush(address)
  })
  room.onMessage('board', (data, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    refreshIdentities()
    const player = identities.get(address)?.position, fish = arena.getMount(address)
    function reply(status: string): void {
      void room.send('boardResult', { fishId: data.fishId, runId, requestId: data.requestId, status }, { to: [address] })
      const previous = boardReplies.get(address)
      if (status !== 'retry' && (!previous || previous.status !== status || arena.time - previous.at >= 10)) {
        boardReplies.set(address, { status, at: arena.time })
        console.log('[SERVER] Board request:', JSON.stringify({ status, positionKnown: !!player,
          distance: player && fish ? Math.round(Math.hypot(player.x - fish.x, player.z - fish.z) * 10) / 10 : undefined,
          playerY: player ? Math.round(player.y * 10) / 10 : undefined, boardState: fish?.boardState }))
      }
    }
    if (data.runId !== runId) {
      reply('server_changed')
      sendSnapshot(address)
      return
    }
    if (!store.players.has(address)) { reply('profile_pending'); return }
    if (store.hasPendingRevival(address)) { reply('revival_pending'); return }
    if (!fish || fish.id !== data.fishId) { reply('fish_changed'); return }
    const accepted = acceptedBoards.get(address)
    if (accepted && accepted.requestId === data.requestId && accepted.fishId === fish.id && fish.boardState === 0) {
      reply('request_expired'); return
    }
    // Retrying an accepted request must not restart or extend the boarding operation.
    if (fish.boardState === 1) { reply('accepted'); return }
    if (fish.boardState !== 0) { reply('fish_busy'); return }
    // The board message can arrive before the avatar's latest position. The client retries briefly.
    if (arena.time - (lastEnter.get(address) ?? -10) < 0.5) { reply('retry'); return }
    lastEnter.set(address, arena.time)
    if (!player) { reply('position_pending'); return }
    if (!withinBoardingRange(player, fish, 0.5)) { reply('too_far'); return }
    if (arena.beginBoarding(address, fish.id)) {
      acceptedBoards.set(address, { requestId: data.requestId, fishId: fish.id })
      reply('accepted')
    } else reply('fish_busy')
  })
  room.onMessage('seated', (data, context) => {
    if (!context || data.runId !== runId) return
    const address = context.from.toLowerCase()
    const fish = arena.getMount(address)
    if (!fish || fish.id !== data.fishId || fish.boardState !== 1) return
    refreshIdentities()
    const player = identities.get(address)?.position
    if (!player || Math.hypot(player.x - fish.x, player.z - fish.z) > 1.1
      || Math.abs(player.y - fishSeatY(fish)) > 0.7) return
    if (arena.finishBoarding(address, fish.id, store.needsFirstCatch(address))) {
      store.start(address, fish.mass)
      lesson(address, TUTORIAL_RIDE)
      sendProfile(address)
      void store.flush(address)
    }
  })
  room.onMessage('recoverRide', (data, context) => {
    if (!context || data.runId !== runId) return
    const address = context.from.toLowerCase(), fish = arena.getMount(address)
    if (!fish || fish.id !== data.fishId || fish.boardState !== 2) return
    refreshIdentities()
    const player = identities.get(address)?.position
    if (!player || !onPlatform(player) || player.y < SEA_Y + 0.45) return
    // A rejoined player can be on the island while their previous ride is still registered.
    store.park(address, fish.mass)
    arena.leave(address, 'Your fish is back at the dock.')
    boarding.join(address)
    console.log('[SERVER] Recovered a ride after rejoining the island.')
  })
  function sendDockReady(address: string): void {
    const fish = arena.getMount(address)
    if (fish?.boardState === 3 && fish.dockLanding) {
      void room.send('dockReady', { fishId: fish.id, ...fish.dockLanding }, { to: [address] })
    }
  }
  room.onMessage('dock', (data, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    const fish = arena.getMount(address)
    if (!fish || fish.id !== data.fishId) return
    if (fish.boardState === 3) { sendDockReady(address); return }
    if (fish.boardState !== 2) return
    refreshIdentities()
    const player = identities.get(address)?.position
    if (!player) return
    const landing = nearestDockLanding(player, 5)
    if (!landing || player.y < SEA_Y - 0.75 || player.y > SEA_Y + 4) {
      notice(address, 'Swim beside the dock and press E to step off.'); return
    }
    const slot = boarding.parkingSlot(address)
    if (slot === undefined) { notice(address, 'The dock is being updated. Please try again.'); return }
    if (arena.beginDocking(address, slot, landing)) sendDockReady(address)
  })
  room.onMessage('docked', (data, context) => {
    if (!context) return
    const address = context.from.toLowerCase(), fish = arena.getMount(address)
    if (!fish || fish.id !== data.fishId || fish.boardState !== 3 || !fish.dockLanding) return
    refreshIdentities()
    const p = identities.get(address)?.position, landing = fish.dockLanding
    if (!p || Math.hypot(p.x - landing.x, p.z - landing.z) > 1.25 || Math.abs(p.y - landing.y) > 0.8) return
    arena.finishDocking(address)
  })
  room.onMessage('leave', (data, context) => {
    if (!context) return
    const address = context.from.toLowerCase(), fish = arena.getMount(address)
    if (fish?.id === data.fishId && fish.boardState === 2) arena.leave(address)
  })

  room.onMessage('jump', (data, context) => {
    if (context) arena.jump(context.from.toLowerCase(), data.fishId)
  })

  room.onMessage('sharkTouch', (data, context) => {
    if (context) arena.confirmSharkContact(context.from.toLowerCase(), data)
  })

  engine.addSystem(dt => {
    refreshIdentities()
    for (const [address, player] of identities) if (player.position) arena.observe(address, player.position)
    accumulated = Math.min(accumulated + dt, 0.25)
    while (accumulated >= 0.05) { arena.step(0.05); accumulated -= 0.05 }
    for (const event of arena.events.splice(0)) {
      if (event.type === 'parked') {
        store.park(event.owner, event.mass)
        lesson(event.owner, TUTORIAL_DOCK)
        store.end(event.owner, 'Your fish is safely parked. Press E beside it to ride again.')
        sendProfile(event.owner)
        void store.flush(event.owner)
      }
      if (event.type === 'eaten') {
        store.lose(event.owner, event.eventId, event.mass, event.byShark, displayNames.get(event.eater))
        void store.flush(event.owner)
        void room.send('eaten', { eventId: event.eventId, byShark: event.byShark }, { to: [event.owner] })
      }
      if (event.type === 'growth') {
        store.grow(event.owner, event.mass)
        if (event.checkpoint) catchSaves.add(event.owner)
      }
      if (event.type === 'powerup') {
        lesson(event.owner, event.grant.kind === SPEED_POWERUP ? TUTORIAL_SPEED : TUTORIAL_SHIELD)
        void room.send('powerup', event.grant, { to: [event.owner] })
      }
      if (event.type === 'pickup') {
        if (event.pickup.kind === 0) lesson(event.owner, TUTORIAL_FOOD)
        const cashTotal = store.collectCash(event.owner, event.coins)
        void room.send('pickup', { ...event.pickup, cashTotal, cashRevision: store.cashRevision(event.owner) }, { to: [event.owner] })
      }
      if (event.type === 'catch') {
        const fresh = store.catch(event.owner, event.species, event.mass)
        lesson(event.owner, TUTORIAL_FISH)
        if (fresh) notice(event.owner, 'Discovered: ' + SPECIES[event.species].name + '!')
        sendProfile(event.owner)
      }
      if (event.type === 'end') {
        store.end(event.owner, event.reason)
        sendProfile(event.owner)
        void store.flush(event.owner)
        boarding.join(event.owner)
      }
    }
    // Save after the whole catch is applied, including its coins and Index entry.
    // Several catches in one tick produce one complete checkpoint per rider.
    for (const address of catchSaves) void store.flush(address)
    catchSaves.clear()
    boardingClock += dt
    if (boardingClock >= 0.1) { boardingClock %= 0.1; boarding.update() }
    snapshotClock += dt; profileClock += dt
    if (snapshotClock >= 0.1) {
      snapshotClock %= 0.1
      sendSnapshot()
    }
    if (profileClock >= 1) {
      profileClock = 0
      store.retryFailed()
      refreshIdentities()
      for (const address of loadRetries.keys()) if (!identities.has(address) && !joining.has(address)) loadRetries.delete(address)
      // Player identity is enough to load the profile and reserve a berth.
      // Movement and proximity use engine transforms or fresh, bounded rider reports.
      for (const [address, player] of identities) {
        if (!store.players.has(address) || missingSince.has(address)) void admitPlayer(address, player.guest)
      }
      playerPositions.retain(store.players)
      for (const address of store.players.keys()) {
        if (identities.has(address)) { missingSince.delete(address); sendProfile(address); sendDockReady(address) }
        else {
          if (!missingSince.has(address)) missingSince.set(address, arena.time)
          if (arena.time - missingSince.get(address)! > 3) {
            boarding.remove(address)
            const fish = arena.getMount(address)
            const hadFish = !!fish
            // Capture the server's final size before removing the mount, including undocked rides.
            if (fish) store.park(address, fish.mass)
            arena.leave(address, 'You left the sea.')
            void store.flush(address)
            // Process any final docking event before discarding a successfully saved profile.
            if (!hadFish && store.forget(address)) {
              missingSince.delete(address)
              lastEnter.delete(address)
              boardReplies.delete(address)
              acceptedBoards.delete(address)
              loadRetries.delete(address)
              displayNames.delete(address)
            }
          }
        }
      }
    }
  })
  console.log('[SERVER] Ride A Fish ready: no scene rider cap; 20 dock berths with shared overflow, 40 collectible NPCs, 1 roaming shark, ' + FOOD_COUNT + ' foods. Safe Zone food +1; Danger Zone food +5.')
}
