import { playGameSound } from './gameSounds'
import { formatGameNumber } from '../shared/formatNumber'
import { connectionMessage, progressMessage } from './connection'
import { MovementHints } from './movementHints'
import { TutorialClient } from './tutorial'
import { BOARDING_SPOTS, BOARDING_SPOT_NAMES, visibleDockFish, withinBoardingRange } from '../shared/boarding'
import { SnapshotAssembler } from '../shared/snapshots'
import { DockDisembark } from './dockDisembark'
import { DockBoarding } from './dockBoarding'
import { engine, Transform } from '@dcl/sdk/ecs'
import { getPlayer } from '@dcl/sdk/src/players'
import { isStateSyncronized } from '@dcl/sdk/network'
import { COLLECTIBLE_SPECIES, collectedSpeciesCount, onPlatform, SEA_Y, SPECIES } from '../shared/config'
import { ArenaSnapshot, PlayerProfile, room } from '../shared/messages'
import { setupUi } from '../ui'
import { actions } from './state'
import { state } from '../ui/RideHud'
import { FishForm } from './fishForm'
import { MobileRiderVisual } from './mobileRiderVisual'
import { ArenaView } from './view'
import { PickupEffects } from './pickupEffects'
import { FishDiscovery } from './fishDiscovery'
import { PowerupClient } from './powerups'
import { EatenSound } from './eatenSound'
import { IslandAudio } from './islandAudio'
import { setupIndex, updateIndexProfile } from './indexPanel'
import { SandFootprints } from './sandFootprints'
import { StoolSeating } from './stoolSeating'
import { OceanBoundarySigns } from './oceanBoundarySigns'
import { OceanZoneClient } from './oceanZoneClient'
import { setupIndexOverlay } from './indexOverlay'
import { setupTutorialOverlay } from './tutorialOverlay'
import { setupVisibleCursor } from './visibleCursor'
import { setupMobileControls } from './mobileControls'

const SNAPSHOT_TIMEOUT_MS = 3500
const BOARD_RETRY_MS = 750
const BOARD_REQUEST_TIMEOUT_MS = 7000
const BOARD_REPLY_MESSAGES: Record<string, string> = {
  position_pending: 'Your position is still syncing. Press E to try again.',
  too_far: 'Move closer to your fish and press E.',
  profile_pending: 'Your progress is still loading. Please try again shortly.',
  revival_pending: 'Choose whether to revive or restart your fish first.',
  fish_changed: 'Your fish is being updated. Please try again shortly.',
  fish_busy: 'Your fish is already boarding or returning to the dock.',
  request_expired: 'The previous boarding attempt ended. Press E to try again.',
  server_changed: 'Reconnecting to the sea server. Please try again shortly.',
  accepted: 'Boarding was approved, but the fish update is delayed. Press E to try again.'
}

export function startClient(_localPreview = false): void {
  setupMobileControls()
  setupVisibleCursor()
  setupIndex()
  setupUi()
  setupIndexOverlay()
  setupTutorialOverlay()
  const boundarySigns = new OceanBoundarySigns()
  const oceanZone = new OceanZoneClient()
  const pickups = new PickupEffects()
  const discoveries = new FishDiscovery()
  const powerups = new PowerupClient()
  const eatenSound = new EatenSound()
  const islandAudio = new IslandAudio()
  const view = new ArenaView(pickup => pickups.predict(pickup), landing => islandAudio.splash(landing))
  const form = new FishForm(view)
  const riderVisual = new MobileRiderVisual()
  let snapshot: ArenaSnapshot = { runId: '', tick: 0, fish: [], food: [] }
  const retiredRuns = new Set<string>()
  const snapshotAssembler = new SnapshotAssembler()
  let profile: PlayerProfile | undefined
  let loadStatus = 'loading'
  let address = '', lastSnapshot = 0, helloClock = 0, inputClock = 0, noticeUntil = 0
  let boardSequence = 0
  let boardRequest: { fishId: number; requestId: string; deadline: number; retryAt: number; reply?: string } | undefined
  let boardFeedback = '', boardFeedbackUntil = 0, recoverRideAt = 0
  let pendingReturn: number | undefined
  let seatAckClock = 0
  let dockPending = false, dockRequestedAt = 0, dockAckClock = 0
  let dockedFish: number | undefined
  let sceneReady = false
  let positionClock = 0
  let lastReportedPosition: { x: number; y: number; z: number } | undefined
  let lastRecovery = 0, strandedClock = 0, sharkContactClock = 0
  const tutorial = new TutorialClient(view)
  const movementHints = new MovementHints()
  const stools = new StoolSeating(() => form.phase === 'lobby' && !boardRequest && !tutorial.busy)
  new SandFootprints(() => form.phase === 'lobby' && !stools.busy)
  const requestBoarding = () => {
    const mine = snapshot.fish.find(f => f.owner === address)
    const position = Transform.getOrNull(engine.PlayerEntity)?.position
    if (form.phase !== 'lobby' || boardRequest || stools.busy || tutorial.interacting
      || state.indexDisplay === 'flex' || !mine || mine.boardState !== 0 || !position || !withinBoardingRange(position, mine)) return
    if (tutorial.introduceFish(mine, position)) return
    const now = Date.now()
    boardFeedbackUntil = 0
    boardRequest = { fishId: mine.id, requestId: now.toString(36) + '-' + (++boardSequence).toString(36),
      deadline: now + BOARD_REQUEST_TIMEOUT_MS, retryAt: now }
  }
  const dock = new DockBoarding(view, requestBoarding)

  const requestDocking = () => {
    const mine = snapshot.fish.find(f => f.owner === address)
    if (form.phase !== 'fish' || !mine || mine.boardState !== 2 || dockPending || state.indexDisplay === 'flex') return
    dockPending = true; dockRequestedAt = Date.now()
    void room.send('dock', { fishId: mine.id })
  }
  const dockExit = new DockDisembark(view, requestDocking)

  function notice(message: string): void {
    state.notice = message
    noticeUntil = Date.now() + 4500
  }
  function boardingFeedback(message: string): void {
    boardFeedback = message
    boardFeedbackUntil = Date.now() + 4500
  }
  actions.toggleIndex = () => { if (tutorial.busy && !tutorial.allowsIndex) return; state.indexDisplay = state.indexDisplay === 'flex' ? 'none' : 'flex' }
  actions.returnToLobby = () => {
    boardRequest = undefined
    tutorial.cancel()
    stools.cancel()
    if (form.phase === 'fish' && form.fishId !== undefined) {
      pendingReturn = form.fishId
      void room.send('leave', { fishId: pendingReturn })
    }
    void form.returnToLobby()
  }
  room.onMessage('boardResult', data => {
    if (!boardRequest || data.requestId !== boardRequest.requestId || data.fishId !== boardRequest.fishId
      || (data.runId !== snapshot.runId && data.status !== 'server_changed') || data.status === 'retry') return
    if (boardRequest.reply !== data.status) console.log('[CLIENT] Board reply:', data.status)
    boardRequest.reply = data.status
    if (['fish_changed', 'fish_busy', 'request_expired', 'server_changed', 'revival_pending'].includes(data.status)) {
      boardRequest = undefined
      boardingFeedback(BOARD_REPLY_MESSAGES[data.status])
    }
  })
  room.onMessage('eaten', data => {
    eatenSound.play(data.eventId)
  })
  room.onMessage('notice', data => { dockPending = false; notice(data.message) })
  room.onMessage('dockReady', data => {
    if (dockedFish === data.fishId) { void room.send('docked', { fishId: data.fishId }); return }
    if (form.phase !== 'fish' || form.fishId !== data.fishId) return
    dockPending = true
    state.indexDisplay = 'none'
    void form.disembark(data.fishId, { x: data.x, y: data.y, z: data.z }).then(ok => {
      if (ok) { dockedFish = data.fishId; playGameSound('dock'); void room.send('docked', { fishId: data.fishId }) }
      else dockPending = false
    })
  })
  room.onMessage('progressStatus', data => { loadStatus = data.status; profile = undefined })
  room.onMessage('profile', data => {
    loadStatus = 'ready'
    if (data.result && data.peak > 0 && data.result !== profile?.result) {
      notice(data.result)
      console.log('[CLIENT] Run result:', data.result)
    }
    profile = data
    tutorial.apply(data)
    updateIndexProfile(data)
    pickups.setCashBalance(data.cash, data.cashRevision)
    pickups.setCollection(data.counts)
    discoveries.applyProfile(data.counts)
    state.collection = 'Fish Index  ' + collectedSpeciesCount(data.counts) + ' / ' + COLLECTIBLE_SPECIES.length
    state.best = 'Personal best  ' + formatGameNumber(data.best)
    state.result = data.result ? data.result + (data.peak ? '  Peak: ' + formatGameNumber(data.peak) : '') : ''
    const labels = SPECIES.map((fish, i) => data.counts[i] > 0
      ? fish.name + '  ·  ' + formatGameNumber(data.counts[i]) + ' caught  ·  best ' + formatGameNumber(data.largest[i])
      : '???  ·  ' + fish.hint)
    state.lime = labels[0]; state.puffer = labels[1]; state.tuna = labels[2]; state.grouper = labels[3]; state.shark = labels[4]
  })
  room.onMessage('revivalResult', data => { pickups.setCashBalance(data.cash, data.cashRevision) })
  room.onMessage('powerup', data => {
    if (form.phase !== 'fish' || form.fishId !== data.eater) return
    powerups.confirm(data, snapshot.fish.find(f => f.id === data.eater))
  })
  room.onMessage('pickup', data => {
    pickups.setCashBalance(data.cashTotal, data.cashRevision)
    if (form.phase !== 'fish' || form.fishId !== data.eater || (data.kind !== 0 && data.kind !== 1 && data.kind !== 2)) return
    if (data.kind !== 2) view.confirmPickup(data.kind, data.target, data.tick, data.mass)
    pickups.pickup(data)
  })
  function applySnapshot(data: ArenaSnapshot): void {
    if (!data.runId || retiredRuns.has(data.runId)) return
    if (data.runId === snapshot.runId) {
      if (data.tick <= snapshot.tick) return
    } else if (snapshot.runId) {
      retiredRuns.add(snapshot.runId)
      boardRequest = undefined
      boardFeedbackUntil = 0
      pendingReturn = undefined
      dockPending = false; dockedFish = undefined
      recoverRideAt = 0; helloClock = 5
      if (form.phase !== 'lobby') void form.returnToLobby()
      view.resetSnapshotState()
      powerups.resetSnapshotState()
      tutorial.resetRevival()
      pickups.resetCashSequence()
      console.log('[CLIENT] Connected to a new sea server session.')
    }
    const mine = address ? data.fish.find(f => f.owner === address) : undefined
    if (!mine && form.phase === 'fish') console.log('[CLIENT] Fish removed:', JSON.stringify({
      snapshotGapMs: Date.now() - lastSnapshot, contact: view.sharkContactDiagnostics(form.fishId)
    }))
    snapshot = data; lastSnapshot = Date.now()
    view.apply({ ...data, fish: visibleDockFish(data.fish, address) }, form.fishId)
    powerups.apply(data.powerups ?? [], data.tick)
    if (mine?.id !== pendingReturn || mine?.boardState !== 2) pendingReturn = undefined
    if (!mine || (form.fishId !== undefined && form.fishId !== mine.id
      && (form.phase === 'fish' || form.phase === 'transforming' || form.phase === 'docking'))) {
      boardRequest = undefined
      dockPending = false; dockedFish = undefined
      if (form.phase === 'fish' || form.phase === 'transforming' || form.phase === 'docking') {
        void form.returnToLobby()
        state.indexDisplay = 'none'
      }
    } else if (mine.boardState === 0 && dockedFish === mine.id) {
      dockedFish = undefined; dockPending = false
    } else if (mine.boardState === 1 && form.phase === 'lobby' && boardRequest?.fishId === mine.id) {
      tutorial.cancel()
      boardRequest = undefined
      state.indexDisplay = 'none'
      void form.transform(mine.id).then(ok => {
        if (ok && snapshot.runId === data.runId && form.phase === 'transforming' && form.fishId === mine.id) {
          void room.send('seated', { fishId: mine.id, runId: data.runId })
        }
      })
    } else if (mine.boardState === 2) {
      form.activate(mine.id)
    } else if (mine.boardState === 0 && form.phase === 'transforming' && form.fishId === mine.id) {
      boardingFeedback('Boarding timed out. Try again at the dock.')
      actions.returnToLobby()
    }
  }
  room.onMessage('snapshot', applySnapshot)
  room.onMessage('snapshotPart', part => {
    if (retiredRuns.has(part.runId) || (part.runId === snapshot.runId && part.tick <= snapshot.tick)) return
    const complete = snapshotAssembler.add(part)
    if (complete) applySnapshot(complete)
  })

  engine.addSystem(dt => {
    const player = getPlayer()
    if (!player || !Transform.has(engine.PlayerEntity)) {
      tutorial.cancel(); oceanZone.update(0, undefined, undefined, false); return
    }
    address = player.userId.toLowerCase()
    // Static scene authoring is a separate editor operation; never fake missing layout in runtime code.
    sceneReady = BOARDING_SPOTS.length === BOARDING_SPOT_NAMES.length
    const now = Date.now()
    const alive = now - lastSnapshot < SNAPSHOT_TIMEOUT_MS && lastSnapshot > 0
    const serverReady = alive && room.isReady()
    const mine = snapshot.fish.find(f => f.owner === address)
    const playerPosition = Transform.get(engine.PlayerEntity).position
    helloClock += dt; inputClock += dt
    // Publish the avatar's local motion in preview and production; persistence stays at checkpoints.
    positionClock += dt
    if (isStateSyncronized() && room.isReady()) {
      const moved = !lastReportedPosition || Math.hypot(playerPosition.x - lastReportedPosition.x,
        playerPosition.y - lastReportedPosition.y, playerPosition.z - lastReportedPosition.z) > 0.04
      if (positionClock >= (moved ? 0.1 : 0.5)) {
        positionClock = 0
        lastReportedPosition = { x: playerPosition.x, y: playerPosition.y, z: playerPosition.z }
        void room.send('riderPosition', lastReportedPosition)
      }
    }
    if (isStateSyncronized() && helloClock >= (profile && alive ? 5 : 1)) {
      helloClock = 0; void room.send('hello', { displayName: player.name })
    }
    const connectionStatus = connectionMessage(room.isReady(), alive, lastSnapshot > 0, profile, loadStatus)
    state.save = connectionStatus || (profile ? progressMessage(profile) : 'Loading your progress…')
    if (!sceneReady) { state.phase = 'Scene setup pending'; state.mass = 'Lobby and sea are being connected.'; return }
    const riding = form.phase === 'fish' && mine?.boardState === 2
    if (riding && mine) {
      state.phase = mine.shield > 0 ? 'Spawn protection  ' + Math.ceil(mine.shield) + 's' : (mine.powerShield ?? 0) > 0 ? 'Shield active · Keep collecting fish.' : 'Collect fish. Avoid the shark and bigger players.'
      state.mass = 'Fish size  ' + formatGameNumber(mine.mass)
    } else {
      state.phase = form.phase === 'lobby' ? 'Island dock' : form.phase === 'transforming' ? 'Boarding your Clownfish…' : form.phase === 'docking' ? 'Stepping onto the dock…' : 'Returning to the island…'
      state.mass = 'Walk to your fish and press E to ride'
    }
    if (boardRequest) {
      if (form.phase !== 'lobby' || !mine || mine.id !== boardRequest.fishId || mine.boardState !== 0
        || stools.busy || state.indexDisplay === 'flex' || !withinBoardingRange(playerPosition, mine)) {
        boardRequest = undefined
      } else if (now >= boardRequest.deadline) {
        const message = BOARD_REPLY_MESSAGES[boardRequest.reply ?? '']
        boardRequest = undefined
        boardingFeedback(message ?? 'No reply from the sea server. Press E to try again.')
      } else if (serverReady && now >= boardRequest.retryAt) {
        boardRequest.retryAt = now + BOARD_RETRY_MS
        void room.send('board', { fishId: mine.id, runId: snapshot.runId, requestId: boardRequest.requestId })
      }
    }
    const orphanedRide = form.phase === 'lobby' && mine?.boardState === 2 && onPlatform(playerPosition)
      && playerPosition.y >= SEA_Y + 0.45
    if (serverReady && orphanedRide && now >= recoverRideAt) {
      recoverRideAt = now + 1000
      void room.send('recoverRide', { fishId: mine.id, runId: snapshot.runId })
    }
    if (dockPending && form.phase === 'fish' && mine?.boardState === 2 && Date.now() - dockRequestedAt > 3000) dockPending = false
    dockAckClock += dt
    if (dockedFish !== undefined && mine?.boardState === 3 && dockAckClock >= 0.5) {
      dockAckClock = 0; void room.send('docked', { fishId: dockedFish })
    }
    seatAckClock += dt
    if (serverReady && form.phase === 'transforming' && form.readyToRide && mine?.boardState === 1 && seatAckClock >= 0.5) {
      seatAckClock = 0; void room.send('seated', { fishId: mine.id, runId: snapshot.runId })
    }
    // The avatar's feet cross the sea level regardless of the shape of the sand or rocks.
    const inWaterOnFoot = form.phase === 'lobby' && playerPosition.y < SEA_Y
    // A mounted player only needs recovery if they sink below normal riding height.
    const riderLostSupport = form.phase === 'fish' && playerPosition.y < SEA_Y - 0.75
    strandedClock = inWaterOnFoot || riderLostSupport ? strandedClock + dt : 0
    if (strandedClock >= 0.45 && Date.now() - lastRecovery > 3000) {
      strandedClock = 0; lastRecovery = Date.now()
      console.log('[CLIENT] Recovering stranded rider:', JSON.stringify({ phase: form.phase, position: playerPosition }))
      notice('Returning you to the island…')
      actions.returnToLobby()
    }
    if (pendingReturn !== undefined && alive && inputClock >= 1) {
      inputClock = 0; void room.send('leave', { fishId: pendingReturn })
    }
    const canInteract = serverReady && !!profile
    tutorial.update(dt, !!profile && form.phase === 'lobby' && !boardRequest && !dockPending && !stools.busy, state.indexDisplay === 'flex', serverReady)
    powerups.updateControl(dt, mine, riding, alive, state.indexDisplay === 'flex')
    view.update(dt, mine?.mass ?? 1, mine?.id, riding, riding && alive && !dockPending, powerups.controls, state.indexDisplay === 'flex')
    form.updateRiderPose()
    riderVisual.update(dt, player, form.phase === 'transforming', riding && alive,
      view.localMountRoot, view.localSeatHeight)
    const fishPosition = view.localFishPosition
    const airborne = view.localFishAirborne
    tutorial.updateRecoverySound(form.phase === 'lobby' && !!mine && mine.boardState === 0
      && view.fish.has(mine.id) && !dockPending)
    const activeRider = riding && alive && !dockPending && view.localRiderSeated
    oceanZone.update(dt, mine, fishPosition, activeRider && canInteract && !tutorial.busy && state.indexDisplay !== 'flex')
    boundarySigns.update(dt, riding && alive && fishPosition ? fishPosition : playerPosition,
      !canInteract || tutorial.busy || stools.busy || state.indexDisplay === 'flex')
    islandAudio.update(dt, playerPosition, activeRider ? fishPosition : undefined, airborne, powerups.controls.boosting, tutorial.busy)
    tutorial.navigate(dt, snapshot, mine, fishPosition, riding && alive,
      (kind, id) => kind === 'food' || kind === 'fish' ? view.tutorialAvailable(kind, id) : powerups.tutorialAvailable(id))
    let boardingStatus = ''
    if (state.indexDisplay !== 'flex' && !tutorial.busy) {
      if (!serverReady && (form.phase === 'lobby' || form.phase === 'transforming')) {
        boardingStatus = connectionStatus
      } else if (orphanedRide) boardingStatus = 'Returning your fish to the dock…'
      else if (boardRequest?.reply === 'position_pending' || boardRequest?.reply === 'too_far') boardingStatus = 'Syncing your position…'
      else if (!profile) boardingStatus = connectionStatus
      else if (boardRequest?.reply === 'profile_pending') boardingStatus = 'Loading your progress…'
      else if (boardRequest || form.phase === 'transforming') boardingStatus = 'Boarding your fish…'
      else if (form.phase === 'lobby' && now < boardFeedbackUntil) boardingStatus = boardFeedback
    }
    dock.update(dt, mine, form.phase, form.readyToRide, canInteract, !!boardRequest || dockPending || tutorial.interacting,
      tutorial.fishArrowUnlocked, boardingStatus, tutorial.showingFishIntroduction)
    dockExit.update(dt, mine, riding && alive && state.indexDisplay !== 'flex', dockPending)
    const interaction = tutorial.canTalk ? 'Talk' : canInteract && dock.canRide ? 'Ride' : canInteract && dockExit.canDock ? 'Dock' : ''
    const interactionPosition = tutorial.canTalk ? tutorial.talkPosition : dock.canRide ? dock.promptPosition : dockExit.promptPosition
    movementHints.update(canInteract, form.phase, riding, view.localRiderSeated && !view.awaitingMovementRelease,
      tutorial.busy || stools.busy || !!boardRequest || dockPending || state.indexDisplay === 'flex', playerPosition, fishPosition, airborne, interaction, interactionPosition)
    sharkContactClock += dt
    if (riding && alive && sharkContactClock >= 0.05) {
      const touching = view.localSharkContact(mine?.id)
      if (touching) {
        sharkContactClock = 0
        void room.send('sharkTouch', { ...touching, tick: snapshot.tick })
      }
    }
    if (form.phase === 'fish' && view.mountFailed) {
      notice('Unable to reseat your avatar. Please enter the arena again.')
      actions.returnToLobby()
    }
    powerups.updateContact(mine, fishPosition, activeRider)
    eatenSound.update()
    pickups.update(dt, form.phase === 'fish', tutorial.highlightIndex)
    discoveries.update(dt, serverReady && !!profile && state.indexDisplay !== 'flex' && !tutorial.busy)
    if (Date.now() > noticeUntil) state.notice = form.phase === 'fish'
      ? view.awaitingMovementRelease ? 'Release WASD, then press again to swim.'
        : 'WASD to ride · Drag to look · Scroll to zoom · Bigger players and sharks are dangerous'
      : 'Find your Clownfish at the dock and press E. Discoveries survive each run.'
  })
  console.log('[CLIENT] Ride A Fish client ready; waiting for the sea server.')
}
