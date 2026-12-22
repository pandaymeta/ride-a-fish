import { cleanDisplayName } from '../shared/defeatDialogue'
import { TUTORIAL_RIDE, TUTORIAL_FOOD, TUTORIAL_FISH, TUTORIAL_SPEED, TUTORIAL_SHIELD, TUTORIAL_DOCK } from '../shared/tutorial'
import { SPEED_POWERUP } from '../shared/powerups'
import { registerGuide } from './guide'
import { atPort, nearShop, SHOP_EXIT_RANGE, SHOP_TARGET_NAME } from '../shared/fishShop'
import { engine, getWorldPosition, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { fishSeatY } from '../shared/fishGeometry'
import { SHARK_SPECIES } from '../shared/shark'
import { CHASE_TARGET_ADDRESS, FOOD_COUNT, onPlatform, SEA_Y, SPECIES } from '../shared/config'
import { readNpcAnchors } from '../shared/npcs'
import { ArenaSnapshot, room } from '../shared/messages'
import { FULL_SNAPSHOT_INTERVAL_TICKS, SNAPSHOT_FISH_PER_PART, splitSnapshot, swimmerUpdate } from '../shared/snapshots'
import { Arena } from './arena'
import { WILD_FISH_LIMIT } from './fishSpawns'
import { MYTHIC_INTERVAL, MYTHIC_RESULT_SECONDS, MYTHIC_WARNING } from '../shared/mythic'
import { nearestDockLanding } from '../shared/dockSurfaces'
import { BOARDING_SPOTS, withinBoardingRange } from '../shared/boarding'
import { DockReservations } from './dockReservations'
import { ProgressStore } from './progress'
import { PlayerPositions } from './playerPositions'
import { Storage } from '@dcl/sdk/server'
import { leaderboardName, ONLINE_SIZE_LIMIT, publicSizeRows, rankSizeScores, sameSizeRows, SizeRow, SizeScore } from '../shared/leaderboard'
import { GlobalSizeBoard } from './leaderboard'

async function reserveMythicWindow(window: number): Promise<boolean> {
  // Use a separate key for each UTC window so a delayed write cannot reopen a later hunt.
  const key = 'ride-a-fish-mythic-window-' + window
  if (await Storage.get(key, { fresh: true }) !== null) return false
  if (!await Storage.set(key, true)) throw new Error('Storage did not confirm the hunt window')
  return true
}

export function startServer(localPreview = false): void {
  const intervalMs = MYTHIC_INTERVAL * 1000
  const warningMs = MYTHIC_WARNING * 1000
  let previewStartMs = (Math.floor(Date.now() / intervalMs) + 1) * intervalMs - warningMs
  let previewJoinedAt: number | undefined
  let previewPlayer: { address: string; session: string } | undefined
  const previewNow = () => {
    const now = Date.now()
    return previewStartMs + (now - (previewJoinedAt ?? now))
  }
  const identities = new Map<string, { guest: boolean; position?: { x: number; y: number; z: number } }>()
  const arena = new Arena(readNpcAnchors(), localPreview ? previewNow : Date.now, identities,
    localPreview ? undefined : reserveMythicWindow)
  const store = new ProgressStore(!localPreview)
  if (localPreview) console.log('[SERVER] Preview progress is temporary; each preview session starts fresh.')
  const runId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  const globalSizes = new GlobalSizeBoard(runId, localPreview ? undefined : Storage)
  const lastLeaderboardRequest = new Map<string, number>()
  let onlineRevision = 0
  let lastRanks = new Map<string, { placement: number; rows: SizeRow[] }>()
  const playerPositions = new PlayerPositions()
  const displayNames = new Map<string, string>()
  let crownVisible = true
  let lastCrownRequest = ''
  const boarding = new DockReservations(arena, address => store.parkedMass(address),
    address => store.players.has(address) && identities.has(address) && !store.hasPendingRevival(address),
    address => store.equippedMount(address))
  const shopTarget = engine.getEntityOrNullByName(SHOP_TARGET_NAME)
  const lastMountAction = new Map<string, { time: number; revision: number }>()
  const lastEnter = new Map<string, number>()
  const boardReplies = new Map<string, { status: string; at: number }>()
  const acceptedBoards = new Map<string, { requestId: string; fishId: number }>()
  const joining = new Set<string>()
  const loadRetries = new Map<string, { failures: number; at: number }>()
  const missingSince = new Map<string, number>()
  const catchSaves = new Set<string>()
  let accumulated = 0, snapshotClock = 0, profileClock = 0, boardingClock = 0
  let urgentSnapshot = false
  let mythicWinnerName: string | undefined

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
  function rememberName(address: string, displayName: string): void {
    const name = cleanDisplayName(displayName)
    if (name) displayNames.set(address, name)
  }
  function notice(address: string, message: string): void {
    void room.send('notice', { message }, { to: [address] })
  }
  function sendProfile(address: string): void {
    const profile = store.profile(address)
    if (profile) void room.send('profile', profile, { to: [address] })
  }

  function updateLeaderboards(refreshAddress?: string): void {
    const online: SizeScore[] = [], historical: SizeScore[] = []
    for (const [address, identity] of identities) {
      if (!store.players.has(address)) continue
      const name = leaderboardName(displayNames.get(address))
      const mass = arena.getMount(address)?.mass ?? store.parkedMass(address)
      online.push({ address, name: name || 'Rider ' + address.slice(-4), size: mass })
      const best = Math.max(store.bestSize(address), mass)
      if (name && (localPreview || !identity.guest)) historical.push({ address, name, size: best })
    }
    globalSizes.observe(historical)
    // Rank once by identity. Send at most four public rows, even in a crowded room.
    const ranked = rankSizeScores(online, online.length)
    const leaders = publicSizeRows(ranked.slice(0, ONLINE_SIZE_LIMIT))
    const next = new Map<string, { placement: number; rows: SizeRow[] }>()
    onlineRevision++
    ranked.forEach(({ address, name, size }, index) => {
      const placement = index + 1
      const extra = placement > ONLINE_SIZE_LIMIT && ranked.length > ONLINE_SIZE_LIMIT + 1
      const rows = extra ? [...leaders, { name, size }] : leaders
      const previous = lastRanks.get(address)
      next.set(address, { placement, rows })
      if (refreshAddress !== address && previous?.placement === placement && sameSizeRows(previous.rows, rows)) return
      void room.send('onlineSizeRanks', { runId, revision: onlineRevision, placement, rows }, { to: [address] })
    })
    lastRanks = next
  }

  room.onMessage('leaderboardRefresh', (data, context) => {
    if (!context || data.runId !== runId || !/^[a-z0-9-]{1,64}$/.test(data.request)) return
    const address = context.from.toLowerCase()
    refreshIdentities()
    if (!identities.has(address) || !store.players.has(address)) return
    const now = Date.now()
    if (now - (lastLeaderboardRequest.get(address) ?? 0) < 2_000) return
    lastLeaderboardRequest.set(address, now)
    // An identity and its profile can be ready before the first hello reaches the server.
    if (!displayNames.has(address)) rememberName(address, data.displayName)
    updateLeaderboards(address)
    void globalSizes.read().then(scores => {
      if (identities.has(address)) void room.send('leaderboardResult', {
        runId, request: data.request, available: true, rows: publicSizeRows(scores)
      }, { to: [address] })
    }, () => {
      if (identities.has(address)) void room.send('leaderboardResult', {
        runId, request: data.request, available: false, rows: []
      }, { to: [address] })
    })
  })

  let layout: ArenaSnapshot | undefined
  let lastFullTick = 0
  function sendSnapshot(address?: string): void {
    // Only a confirmed ride carries the crown. Docking ends it immediately.
    const mount = crownVisible && CHASE_TARGET_ADDRESS ? arena.getMount(CHASE_TARGET_ADDRESS) : undefined
    const position = mount?.boardState === 2 && mount.tracking ? identities.get(mount.owner)?.position : undefined
    const chaseTarget = mount && position
      ? { address: mount.owner, x: position.x, y: position.y, z: position.z } : undefined
    const snapshot = { ...arena.snapshot(), runId, chaseTarget }
    const result = snapshot.mythicResult
    // Repeat the result only while visible, so a lost packet cannot swallow the announcement.
    if (result && snapshot.serverSecond - result.second >= MYTHIC_RESULT_SECONDS) snapshot.mythicResult = undefined
    else if (result?.winner) snapshot.mythicResult = { ...result, winnerName: mythicWinnerName }
    // Keep the 10 Hz swimmer cadence. A targeted reply must never change
    // the baseline used by the other players.
    if (!address) {
      const update = layout && snapshot.fish.length <= SNAPSHOT_FISH_PER_PART
        ? swimmerUpdate(layout, snapshot) : undefined
      if (update && snapshot.tick - lastFullTick < FULL_SNAPSHOT_INTERVAL_TICKS) {
        void room.send('swimmerUpdate', update)
        return
      }
      // A lost periodic refresh is harmless when the world hasn't changed.
      if (!update) layout = snapshot
      lastFullTick = snapshot.tick
    }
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
    const rider = arena.getMount(address)
    const touch = position.powerup
    if (touch && (touch.runId !== runId || rider?.id !== touch.eater || !rider.tracking || rider.boardState !== 2)) return
    if (!playerPositions.report(address, position, arena.time, rider)) return
    if (position.swim) arena.reportSwim(address, position.swim.fishId, position.swim.moving)
    if (position.seenTick !== undefined) arena.acknowledgeFrame(address, position.seenTick)
    if (touch) arena.reportPowerupTouch(address, touch.target, position)
  })

  room.onMessage('hello', (data, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    refreshIdentities()
    const identity = identities.get(address)
    if (identity) {
      rememberName(address, data.displayName)
      const session = data.previewSession
      if (localPreview && session && session !== previewPlayer?.session && store.players.has(address)
        && (!previewPlayer || previewPlayer.address === address || !identities.has(previewPlayer.address))) {
        // Reload Scene can keep this server alive. Advance to the next warning
        // on a fresh client session, while preserving the arena's monotonic clock.
        const current = previewNow()
        const warningStart = (Math.floor(current / intervalMs) + 1) * intervalMs - warningMs
        previewStartMs = warningStart < current ? warningStart + intervalMs : warningStart
        previewJoinedAt = Date.now()
        previewPlayer = { address, session }
        console.log('[SERVER] Preview Mythic Hunt countdown started at 1:00.')
      }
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
    if (result.changed || result.status === 'already_resolved') {
      boarding.join(address)
      if (result.changed) urgentSnapshot = true
    }
    const profile = store.profile(address)!
    void room.send('revivalResult', { eventId: data.eventId, status: result.status,
      cash: profile.cash, cashRevision: profile.cashRevision, mass: store.parkedMass(address) }, { to: [address] })
    sendProfile(address)
    if (result.changed) void store.flush(address)
  })
  room.onMessage('mountAction', (data, context) => {
    if (!context || data.runId !== runId) return
    const address = context.from.toLowerCase()
    const record = store.players.get(address), last = lastMountAction.get(address)
    if (!record) return
    // A fresh revision lets a player equip immediately after a confirmed purchase.
    if (last && last.revision === record.progress.mountRevision && arena.time - last.time < .18) return
    lastMountAction.set(address, { time: arena.time, revision: record.progress.mountRevision })
    refreshIdentities()
    const position = identities.get(address)?.position, fish = arena.getMount(address)
    let status = 'unavailable'
    if (fish?.boardState === 0 && position && atPort(position) && !store.hasPendingRevival(address)) {
      if (data.buy && (shopTarget === null || !nearShop(position, getWorldPosition(engine, shopTarget), SHOP_EXIT_RANGE))) status = 'too_far'
      else {
        // Keep the same lease and entity. A change only replaces the parked model and its size.
        store.park(address, fish.mass, fish.skin)
        status = store.mountAction(address, data.skin, data.buy, data.revision)
        if (status === 'equipped') {
          fish.skin = store.equippedMount(address)
          fish.mass = store.parkedMass(address)
          fish.boost = 0
          fish.powerShield = 0
        }
        if (status === 'purchased' || status === 'equipped') void store.flush(address)
      }
    }
    sendProfile(address)
    void room.send('mountResult', { request: data.request, runId, status }, { to: [address] })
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
    // A grown mount can put a seated rider above the usual four-metre dock gate.
    if (!landing || player.y < SEA_Y - 0.75 || player.y > Math.max(SEA_Y + 4, fishSeatY(fish) + 0.7)) {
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
    const p = identities.get(address)?.position
    if (!p) return
    arena.observe(address, p)
    // A failed dock step can also have sent the avatar safely back to the island.
    if (!fish.dockArrivalSeen && !(p.y >= SEA_Y + .45 && onPlatform(p))) return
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

  room.onMessage('toggleChaseCrown', (data, context) => {
    if (!CHASE_TARGET_ADDRESS || context?.from.toLowerCase() !== CHASE_TARGET_ADDRESS || data.runId !== runId) return
    if (!data.requestId || data.requestId.length > 64 || data.requestId === lastCrownRequest) return
    const mount = arena.getMount(CHASE_TARGET_ADDRESS)
    if (!mount?.tracking || mount.boardState !== 2 || mount.id !== data.fishId || !identities.has(CHASE_TARGET_ADDRESS)) return
    lastCrownRequest = data.requestId
    crownVisible = !crownVisible
  })

  room.onMessage('roamingTouch', (data, context) => {
    if (!context || data.runId !== runId) return
    const address = context.from.toLowerCase(), rider = arena.getMount(address)
    if (!rider?.tracking || rider.id !== data.eater || rider.boardState !== 2) return
    if (!Number.isFinite(data.tick) || data.tick < 0 || data.tick > arena.tick || !arena.fish.get(data.prey)?.trail) return
    // Pair the bite with the mount's position on that frame. Use the same movement
    // budget as riderPosition. A late sample can still use the server's own history.
    const sample = data.rider
    const valid = sample && sample.seenTick >= 0 && sample.seenTick <= arena.tick
      && playerPositions.report(address, sample, arena.time, rider)
    if (valid) arena.acknowledgeFrame(address, sample.seenTick)
    arena.reportRoamingTouch(address, data, valid ? sample : undefined)
  })

  room.onMessage('sharkTouch', (data, context) => {
    if (context) arena.confirmSharkContact(context.from.toLowerCase(), data)
  })

  let previousTickAt = 0, nextTimingLog = 0
  engine.addSystem(dt => {
    const startedAt = localPreview ? Date.now() : 0
    refreshIdentities()
    for (const [address, player] of identities) if (player.position) arena.observe(address, player.position)
    const previousTick = arena.tick
    accumulated = Math.min(accumulated + dt, 0.25)
    while (accumulated >= 0.05) { arena.step(0.05); accumulated -= 0.05 }
    for (const event of arena.events.splice(0)) {
      if (event.type === 'sharkChase') {
        // A bite, shield or docking can resolve in the same batch of arena steps.
        const rider = arena.getMount(event.owner)
        if (rider?.id === event.fishId && rider.boardState === 2 && rider.tracking && rider.shield <= 0 && rider.powerShield <= 0) {
          void room.send('sharkChase', { runId, fishId: event.fishId, tick: arena.tick }, { to: [event.owner] })
        }
      }
      if (event.type === 'parked') {
        urgentSnapshot = true
        store.park(event.owner, event.mass, event.skin)
        lesson(event.owner, TUTORIAL_DOCK)
        store.end(event.owner, 'Your fish is safely parked. Press E beside it to ride again.')
        sendProfile(event.owner)
        void store.flush(event.owner)
      }
      if (event.type === 'eaten') {
        urgentSnapshot = true
        store.lose(event.owner, event.eventId, event.mass, event.byShark, displayNames.get(event.eater), event.byMythic)
        void store.flush(event.owner)
        // The compact notice lets clients remove the fish even if a split roster is delayed.
        void room.send('eaten', { runId, tick: arena.tick, fishId: event.fishId, owner: event.owner,
          eventId: event.eventId, byShark: event.byShark })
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
        const mythic = SPECIES[event.species].rarity === 'Mythic'
        if (mythic) mythicWinnerName = displayNames.get(event.owner)
        if (mythic || event.species === SHARK_SPECIES) urgentSnapshot = true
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
    // Clients discard a second snapshot with the same tick. Hold urgent returns
    // until the simulation advances, then publish once for the entire room.
    if (arena.tick !== previousTick && (urgentSnapshot || snapshotClock >= 0.1)) {
      snapshotClock = urgentSnapshot ? 0 : snapshotClock % 0.1
      urgentSnapshot = false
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
            if (address === CHASE_TARGET_ADDRESS) {
              crownVisible = true
              lastCrownRequest = ''
            }
            boarding.remove(address)
            const fish = arena.getMount(address)
            const hadFish = !!fish
            // Capture the server's final size before removing the mount, including undocked rides.
            if (fish) store.park(address, fish.mass)
            const name = leaderboardName(displayNames.get(address))
            if (name && (localPreview || !store.players.get(address)?.guest)) {
              globalSizes.observe([{ address, name, size: store.bestSize(address) }])
            }
            arena.leave(address, 'You left the sea.')
            void store.flush(address)
            // Process any final docking event before discarding a successfully saved profile.
            if (!hadFish && store.forget(address)) {
              missingSince.delete(address)
              lastEnter.delete(address)
              lastLeaderboardRequest.delete(address)
              lastMountAction.delete(address)
              boardReplies.delete(address)
              acceptedBoards.delete(address)
              loadRetries.delete(address)
              displayNames.delete(address)
            }
          }
        }
      }
      updateLeaderboards()
      void globalSizes.checkpoint()
    }
    if (localPreview) {
      const gapMs = previousTickAt ? startedAt - previousTickAt : 0
      const workMs = Date.now() - startedAt
      previousTickAt = startedAt
      if (startedAt >= nextTimingLog && (gapMs >= 250 || workMs >= 50)) {
        nextTimingLog = startedAt + 3000
        console.log('[SERVER] Tick timing', JSON.stringify({ gapMs, workMs, tick: arena.tick }))
      }
    }
  })
  console.log('[SERVER] Ride A Fish ready: no scene rider cap; 20 dock berths with shared overflow, up to ' + WILD_FISH_LIMIT + ' wild fish, ' + FOOD_COUNT + ' foods. Safe Zone food +1; Danger Zone food +5.')
}
