import { playGameSound } from './gameSounds'
import { formatGameNumber } from '../shared/formatNumber'
import { ARENA_TICK_SECONDS } from '../shared/fishJump'
import { connectionMessage, progressMessage } from './connection'
import { MovementHints } from './movementHints'
import { TutorialClient } from './tutorial'
import { BOARDING_SPOTS, BOARDING_SPOT_NAMES, visibleDockFish, withinBoardingRange } from '../shared/boarding'
import { mergeSwimmers, SnapshotAssembler } from '../shared/snapshots'
import { DockDisembark } from './dockDisembark'
import { DockBoarding } from './dockBoarding'
import { AvatarBase, AvatarEquippedData, engine, PlayerIdentityData, Transform } from '@dcl/sdk/ecs'
import { isStateSyncronized } from '@dcl/sdk/network'
import { onPlatform, SEA_Y } from '../shared/config'
import { ArenaSnapshot, PlayerProfile, room } from '../shared/messages'
import { getPlatform, isMobile } from '@dcl/sdk/platform'
import { setupGameHud } from './gameHud'
import { waitingForTextures } from './startupTextures'
import { MobileCameraControls } from './mobileCameraControls'
import { DesktopCameraControls } from './desktopCameraControls'
import { actions } from './state'
import { state } from '../ui/RideHud'
import { state as zoneHud } from '../ui/OceanZoneHud'
import { FishForm } from './fishForm'
import { ArenaView } from './view'
import { PickupEffects } from './pickupEffects'
import { FishDiscovery } from './fishDiscovery'
import { PowerupClient } from './powerups'
import { EatenSound } from './eatenSound'
import { IslandAudio } from './islandAudio'
import { setupIndex, markIndexDiscovery } from './indexPanel'
import { MythicEvent } from './mythicEvent'
import { SandFootprints } from './sandFootprints'
import { StoolSeating } from './stoolSeating'
import { OceanBoundarySigns } from './oceanBoundarySigns'
import { OceanZoneClient } from './oceanZoneClient'
import { FishShop } from './fishShop'
import { LeaderboardsClient } from './leaderboards'
import { setupShopOverlay } from './shopOverlay'
import { setupIndexOverlay } from './indexOverlay'
import { setupTutorialOverlay } from './tutorialOverlay'
import { setMobileRideJumpActive, setupMobileControls } from './mobileControls'

const SNAPSHOT_TIMEOUT_MS = 3500
// A dropped world update shouldn't cancel held input. Allow local steering
// through a brief outage, with no additional prediction or interaction time.
const STEERING_TIMEOUT_MS = 8000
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

export function startClient(localPreview = false): void {
  setupMobileControls()
  setupIndex(() => ({ profile, frame: snapshot.runId ? snapshot : undefined }))
  setupGameHud()
  setupIndexOverlay()
  setupTutorialOverlay()
  const shop = new FishShop()
  const previewSession = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  const leaderboards = new LeaderboardsClient(previewSession)
  setupShopOverlay(shop)
  const boundarySigns = new OceanBoundarySigns()
  const oceanZone = new OceanZoneClient()
  const mythic = new MythicEvent()
  const pickups = new PickupEffects()
  const discoveries = new FishDiscovery(markIndexDiscovery)
  const powerups = new PowerupClient()
  const eatenSound = new EatenSound()
  const islandAudio = new IslandAudio()
  const view = new ArenaView(pickup => pickups.predict(pickup), landing => islandAudio.splash(landing))
  const form = new FishForm(view)
  const mobileCamera = new MobileCameraControls()
  const desktopCamera = new DesktopCameraControls()
  function updateCamera(dt: number, mode?: 'lobby' | 'fish') {
    if (getPlatform() === 'desktop') desktopCamera.update(dt, mode)
    else mobileCamera.update(dt, mode)
  }
  let snapshot: ArenaSnapshot = { runId: '', tick: 0, serverSecond: 0, fish: [], food: [] }
  const retiredRuns = new Set<string>()
  const snapshotAssembler = new SnapshotAssembler()
  let profile: PlayerProfile | undefined
  let loadStatus = 'loading'
  let address = '', lastSnapshot = 0, helloClock = 0, inputClock = 0, noticeUntil = 0
  let sentReadyHello = false
  let boardSequence = 0
  let boardRequest: { fishId: number; requestId: string; deadline: number; retryAt: number; reply?: string } | undefined
  let boardFeedback = '', boardFeedbackUntil = 0, recoverRideAt = 0
  let pendingReturn: number | undefined
  let seatAckClock = 0
  let dockPending = false, dockRequestedAt = 0, dockAckClock = 0
  let sceneReady = false
  let positionClock = 0
  let lastReportedPosition: { x: number; y: number; z: number; seenTick?: number
    swim?: { fishId: number; moving: boolean } } | undefined
  let lastRecovery = 0, strandedClock = 0, sharkContactClock = 0
  let nextRideDiagnostic = 0, nextGapDiagnostic = 0
  let lastProfile = 0
  const tutorial = new TutorialClient(view)
  const movementHints = new MovementHints()
  const stools = new StoolSeating(() => !shop.open && state.indexDisplay !== 'flex' && form.phase === 'lobby' && !boardRequest && !tutorial.busy)
  new SandFootprints(() => form.phase === 'lobby' && !stools.busy)
  const requestBoarding = () => {
    const mine = address ? snapshot.fish.find(f => f.owner === address) : undefined
    const position = Transform.getOrNull(engine.PlayerEntity)?.position
    if (form.phase !== 'lobby' || boardRequest || shop.open || shop.waiting || stools.busy || tutorial.interacting
      || state.indexDisplay === 'flex' || !mine || mine.boardState !== 0 || !position || !withinBoardingRange(position, mine)) return
    if (tutorial.introduceFish(mine, position)) return
    const now = Date.now()
    boardFeedbackUntil = 0
    boardRequest = { fishId: mine.id, requestId: now.toString(36) + '-' + (++boardSequence).toString(36),
      deadline: now + BOARD_REQUEST_TIMEOUT_MS, retryAt: now }
  }
  const dock = new DockBoarding(view, requestBoarding)

  const requestDocking = () => {
    const mine = address ? snapshot.fish.find(f => f.owner === address) : undefined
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
  actions.toggleIndex = () => {
    if (state.indexDisplay === 'flex') return actions.closeIndex()
    if (tutorial.busy && !tutorial.allowsIndex) return
    if (shop.open) shop.close()
    state.indexDisplay = 'flex'
  }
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
    if (data.runId !== snapshot.runId) return
    if (data.owner === address) {
      eatenSound.play(data.eventId)
      if (form.fishId === data.fishId) returnAfterFishLoss()
    }
    view.confirmRiderDefeat(data.fishId, data.tick)
  })
  room.onMessage('notice', data => { dockPending = false; notice(data.message) })
  room.onMessage('dockReady', data => {
    if (form.phase !== 'fish' || form.fishId !== data.fishId) return
    // The same mount ID survives another ride. Ignore late replies from a previous dismount.
    if (!dockPending && !snapshot.fish.some(f => f.owner === address && f.id === data.fishId && f.boardState === 3)) return
    dockPending = true
    state.indexDisplay = 'none'
    void form.disembark(data.fishId, { x: data.x, y: data.y, z: data.z }).then(ok => {
      if (ok) { dockAckClock = 0; playGameSound('dock'); void room.send('docked', { fishId: data.fishId }) }
      else dockPending = false
    })
  })
  room.onMessage('progressStatus', data => { loadStatus = data.status; profile = undefined })
  room.onMessage('profile', data => {
    if (profile && data.mountRevision < profile.mountRevision) return
    loadStatus = 'ready'
    if (data.result && data.peak > 0 && data.result !== profile?.result) {
      notice(data.result)
      console.log('[CLIENT] Run result:', data.result)
    }
    profile = data
    if (localPreview) lastProfile = Date.now()
    tutorial.apply(data)
    pickups.setCashBalance(data.cash, data.cashRevision)
    pickups.setCollection(data.counts)
    discoveries.applyProfile(data.counts)
    state.best = 'Personal best  ' + formatGameNumber(data.best)
    state.result = data.result ? data.result + (data.peak ? '  Peak: ' + formatGameNumber(data.peak) : '') : ''
  })
  room.onMessage('revivalResult', data => { pickups.setCashBalance(data.cash, data.cashRevision) })
  room.onMessage('sharkChase', data => {
    if (data.runId !== snapshot.runId || form.phase !== 'fish' || form.fishId !== data.fishId
      || dockPending || powerups.controls.shielded || (snapshot.tick - data.tick) * ARENA_TICK_SECONDS > 1) return
    playGameSound('sharkWarning')
  })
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
  function returnAfterFishLoss(): void {
    boardRequest = undefined
    dockPending = false; dockAckClock = 0
    if (form.phase === 'fish' || form.phase === 'transforming' || form.phase === 'docking') {
      void form.returnToLobby()
      state.indexDisplay = 'none'
    }
  }
  function applySnapshot(data: ArenaSnapshot, fullRoster = true): void {
    if (!data.runId || retiredRuns.has(data.runId)) return
    if (data.runId === snapshot.runId) {
      if (data.tick <= snapshot.tick) return
    } else if (snapshot.runId) {
      retiredRuns.add(snapshot.runId)
      profile = undefined
      shop.update(data.runId)
      boardRequest = undefined
      boardFeedbackUntil = 0
      pendingReturn = undefined
      dockPending = false; dockAckClock = 0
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
    const receivedAt = Date.now()
    if (localPreview && lastSnapshot && snapshot.runId === data.runId && receivedAt - lastSnapshot >= 350
      && receivedAt >= nextGapDiagnostic) {
      nextGapDiagnostic = receivedAt + 3000
      console.log('[RIDE] Updates resumed', JSON.stringify({ gapMs: receivedAt - lastSnapshot,
        serverTicks: data.tick - snapshot.tick, riding: form.phase === 'fish' }))
    }
    snapshot = data; lastSnapshot = receivedAt
    mythic.apply(data, address)
    view.apply({ ...data, fish: visibleDockFish(data.fish, address) }, form.fishId, fullRoster)
    powerups.apply(data.powerups ?? [], data.tick, mine)
    if (mine?.id !== pendingReturn || mine?.boardState !== 2) pendingReturn = undefined
    if (!mine || (form.fishId !== undefined && form.fishId !== mine.id
      && (form.phase === 'fish' || form.phase === 'transforming' || form.phase === 'docking'))) {
      returnAfterFishLoss()
    } else if (mine.boardState === 0) {
      // A parked snapshot is authoritative, even after a missed dockReady or a new revival ID.
      dockPending = false; dockAckClock = 0
      if (boardRequest && boardRequest.fishId !== mine.id) boardRequest = undefined
      if (form.phase === 'transforming') {
        boardingFeedback('Boarding timed out. Try again at the dock.')
        actions.returnToLobby()
      } else if (form.phase === 'fish' || form.phase === 'docking') {
        // The server finished parking before the local step could finish.
        void form.returnToLobby()
      }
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
    }
  }
  room.onMessage('snapshot', data => applySnapshot(data))
  room.onMessage('swimmerUpdate', update => {
    const complete = mergeSwimmers(snapshot, update)
    if (complete) applySnapshot(complete, false)
  })
  room.onMessage('snapshotPart', part => {
    if (retiredRuns.has(part.runId) || (part.runId === snapshot.runId && part.tick <= snapshot.tick)) return
    const complete = snapshotAssembler.add(part)
    if (complete) applySnapshot(complete)
  })

  engine.addSystem(dt => {
    const identity = PlayerIdentityData.getOrNull(engine.PlayerEntity)
    if ((!identity && !AvatarBase.has(engine.PlayerEntity) && !AvatarEquippedData.has(engine.PlayerEntity))
      || !Transform.has(engine.PlayerEntity)) {
      view.chaseCrown.hide()
      updateCamera(dt)
      mythic.display(false, false)
      dock.setPromptVisible(false)
      shop.update(snapshot.runId)
      leaderboards.update(snapshot.runId, false)
      tutorial.cancel(); oceanZone.update(0, undefined, undefined, false); return
    }
    address = identity?.address.toLowerCase() ?? ''
    // Static scene authoring is a separate editor operation; never fake missing layout in runtime code.
    sceneReady = BOARDING_SPOTS.length === BOARDING_SPOT_NAMES.length
    const now = Date.now()
    const alive = now - lastSnapshot < SNAPSHOT_TIMEOUT_MS && lastSnapshot > 0
    const serverReady = alive && room.isReady()
    const mine = address ? snapshot.fish.find(f => f.owner === address) : undefined
    const playerPosition = Transform.get(engine.PlayerEntity).position
    leaderboards.update(snapshot.runId, serverReady && !!profile, playerPosition)
    helloClock += dt; inputClock += dt
    // Publish the avatar's local motion in preview and production; persistence stays at checkpoints.
    positionClock += dt
    if (isStateSyncronized() && room.isReady()) {
      const mountedFishId = form.phase === 'fish' && mine?.boardState === 2 ? mine.id : undefined
      const moving = mountedFishId !== undefined && view.localFishMoving
      const moved = !lastReportedPosition || Math.hypot(playerPosition.x - lastReportedPosition.x,
        playerPosition.y - lastReportedPosition.y, playerPosition.z - lastReportedPosition.z) > 0.04
        || mountedFishId !== lastReportedPosition.swim?.fishId
        || moving !== (lastReportedPosition.swim?.moving ?? false)
      if (positionClock >= (moved ? 0.1 : 0.5)) {
        positionClock = 0
        // Acknowledge the last world update on the existing movement stream.
        lastReportedPosition = { x: playerPosition.x, y: playerPosition.y, z: playerPosition.z,
          swim: mountedFishId === undefined ? undefined : { fishId: mountedFishId, moving },
          seenTick: form.phase === 'fish' && mine?.boardState === 2 ? snapshot.tick : undefined }
        void room.send('riderPosition', lastReportedPosition)
      }
    }
    const hudReady = sceneReady && serverReady && !!profile && !waitingForTextures()
      && state.indexDisplay !== 'flex' && !tutorial.busy
    if (isStateSyncronized() && ((hudReady && !sentReadyHello) || helloClock >= (profile && alive ? 5 : 1))) {
      helloClock = 0
      sentReadyHello ||= hudReady
      void room.send('hello', { displayName: AvatarBase.getOrNull(engine.PlayerEntity)?.name ?? '',
        previewSession: hudReady ? previewSession : undefined })
    }
    const connectionStatus = connectionMessage(room.isReady(), alive, lastSnapshot > 0, profile, loadStatus)
    state.save = connectionStatus || (profile ? progressMessage(profile) : 'Loading your progress…')
    // The nearby stall remains clickable outside the open Index.
    const atRest = sceneReady && serverReady && form.phase === 'lobby' && mine?.boardState === 0 &&
      !boardRequest && !dockPending && !stools.busy && !tutorial.busy && !waitingForTextures()
    shop.update(snapshot.runId, profile, atRest ? playerPosition : undefined)
    if (!sceneReady) {
      view.chaseCrown.hide()
      updateCamera(dt); mythic.display(false, false); dock.setPromptVisible(false)
      state.phase = 'Scene setup pending'; state.mass = 'Lobby and sea are being connected.'; return
    }
    const riding = form.phase === 'fish' && mine?.boardState === 2
    const steering = riding && !dockPending && state.indexDisplay !== 'flex'
      && (alive || (lastSnapshot > 0 && room.isReady() && now - lastSnapshot < STEERING_TIMEOUT_MS))
    if (riding && mine) {
      state.phase = mine.shield > 0 ? 'Spawn protection  ' + Math.ceil(mine.shield) + 's' : (mine.powerShield ?? 0) > 0 ? 'Shield active · Keep collecting fish.' : 'Collect fish. Avoid the shark and bigger players.'
      state.mass = 'Fish size  ' + formatGameNumber(mine.mass)
    } else {
      state.phase = form.phase === 'lobby' ? 'Island dock' : form.phase === 'transforming' ? 'Boarding your fish…' : form.phase === 'docking' ? 'Stepping onto the dock…' : 'Returning to the island…'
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
    // Retry from the actual landed state, including a return through lobby recovery.
    if (form.phase === 'lobby' && mine?.boardState === 3 && (dockAckClock += dt) >= .5) {
      dockAckClock = 0; void room.send('docked', { fishId: mine.id })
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
    tutorial.update(dt, !!profile && form.phase === 'lobby' && !boardRequest && !dockPending && !stools.busy, state.indexDisplay === 'flex' || shop.open, serverReady)
    // Rean and a player's nearby mount have first use of E.
    const shopPrompt = atRest && !tutorial.interacting && mine && !withinBoardingRange(playerPosition, mine)
      ? shop.interact() : undefined
    const canInteract = serverReady && !!profile && !shop.open
    const freeCamera = (canInteract || steering) && !tutorial.busy && !stools.busy && !boardRequest && !dockPending && state.indexDisplay !== 'flex'
    updateCamera(dt, freeCamera ?
      (form.phase === 'lobby' ? 'lobby' : steering ? 'fish' : undefined) : undefined)
    powerups.updateControl(dt, mine, riding, alive, state.indexDisplay === 'flex')
    setMobileRideJumpActive(isMobile() && riding && alive && !dockPending && state.indexDisplay !== 'flex')
    if (mine && steering && serverReady && freeCamera && view.localRiderSeated) {
      view.chaseCrown.pollToggle(address, snapshot.runId, mine.id, previewSession)
    }
    view.update(dt, mine?.mass ?? 1, mine?.id, riding, riding && alive && !dockPending, powerups.controls,
      !steering, !tutorial.hidesPlayerLabels, alive ? snapshot.chaseTarget : undefined)
    if (localPreview && riding && !dockPending && state.indexDisplay !== 'flex' && now >= nextRideDiagnostic
      && (dt >= .05 || now - lastSnapshot >= 350 || !view.localRiderSeated)) {
      nextRideDiagnostic = now + 3000
      console.log('[RIDE] Timing', JSON.stringify({ frameMs: Math.round(dt * 1000), snapshotAgeMs: now - lastSnapshot,
        profileAgeMs: lastProfile ? now - lastProfile : undefined, transportReady: room.isReady(),
        steering, seated: view.localRiderSeated, waitingForRelease: view.awaitingMovementRelease }))
    }
    form.updateRiderPose()
    const fishPosition = view.localFishPosition
    const airborne = view.localFishAirborne
    tutorial.updateRecoverySound(form.phase === 'lobby' && !!mine && mine.boardState === 0
      && view.fish.has(mine.id) && !dockPending)
    const activeRider = riding && alive && !dockPending && view.localRiderSeated
    // During a short snapshot gap the rider keeps steering. Keep the last
    // confirmed HUD for that same window without extending contact or input checks.
    const hudConnected = lastSnapshot > 0 && now - lastSnapshot < STEERING_TIMEOUT_MS
    const hudAllowed = !!profile && !shop.open && state.indexDisplay !== 'flex' && !tutorial.busy
    mythic.display(hudConnected && !waitingForTextures(), hudAllowed)
    oceanZone.update(dt, mine, fishPosition, hudConnected && hudAllowed && riding && !dockPending)
    boundarySigns.update(dt, riding && alive && fishPosition ? fishPosition : playerPosition,
      !canInteract || tutorial.busy || stools.busy || state.indexDisplay === 'flex')
    islandAudio.update(dt, playerPosition, activeRider ? fishPosition : undefined, airborne, powerups.controls.boosting, tutorial.busy)
    tutorial.navigate(dt, snapshot, mine, fishPosition, riding && alive,
      (kind, id) => kind === 'food' || kind === 'fish' ? view.tutorialAvailable(kind, id) : powerups.tutorialAvailable(id))
    let boardingStatus = ''
    if (state.indexDisplay !== 'flex' && !tutorial.busy) {
      if (!serverReady && (form.phase === 'lobby' || form.phase === 'transforming')) {
        boardingStatus = connectionStatus
      } else if (orphanedRide || (form.phase === 'lobby' && mine?.boardState === 3)) boardingStatus = 'Returning your fish to the dock…'
      else if (boardRequest?.reply === 'position_pending' || boardRequest?.reply === 'too_far') boardingStatus = 'Syncing your position…'
      else if (!profile) boardingStatus = connectionStatus
      else if (boardRequest?.reply === 'profile_pending') boardingStatus = 'Loading your progress…'
      else if (boardRequest || form.phase === 'transforming') boardingStatus = 'Boarding your fish…'
      else if (form.phase === 'lobby' && now < boardFeedbackUntil) boardingStatus = boardFeedback
    }
    // Let a nearby player start a request during a brief snapshot gap.
    // The existing boarding retry loop submits it when the server is ready.
    const canBoard = hudConnected && !!profile && !shop.open && !shop.waiting && !stools.busy
    dock.update(dt, mine, form.phase, form.readyToRide, canBoard, !!boardRequest || dockPending || tutorial.interacting,
      tutorial.fishArrowUnlocked, boardingStatus)
    dockExit.update(dt, mine, riding && alive && state.indexDisplay !== 'flex', dockPending)
    const interaction = tutorial.canTalk ? 'Talk' : shopPrompt ? 'Shop' : canInteract && dockExit.canDock ? 'Dock' : ''
    const interactionPosition = tutorial.canTalk ? tutorial.talkPosition : shopPrompt ?? dockExit.promptPosition
    movementHints.update(canInteract, form.phase, riding, view.localRiderSeated && !view.awaitingMovementRelease,
      tutorial.busy || stools.busy || !!boardRequest || dockPending || state.indexDisplay === 'flex', playerPosition, fishPosition, airborne, interaction, interactionPosition)
    // Send the contact position before any shark report instead of waiting
    // for the next periodic avatar sample. The server resolves the pickup.
    const target = powerups.updateContact(mine, fishPosition, activeRider)
    if (target !== undefined && mine && fishPosition && isStateSyncronized() && room.isReady()) {
      positionClock = 0
      lastReportedPosition = { x: fishPosition.x, y: playerPosition.y, z: fishPosition.z, seenTick: snapshot.tick,
        swim: { fishId: mine.id, moving: view.localFishMoving } }
      void room.send('riderPosition', { ...lastReportedPosition, powerup: { runId: snapshot.runId, eater: mine.id, target } })
    }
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
    eatenSound.update()
    pickups.update(dt, form.phase === 'fish', tutorial.highlightIndex)
    // Pause discovery popups while the spawn or catch banner occupies the same spot.
    discoveries.update(dt, canInteract && state.indexDisplay !== 'flex' && !tutorial.busy
      && zoneHud.mythicNoticeDisplay !== 'flex')
    if (Date.now() > noticeUntil) state.notice = form.phase === 'fish'
      ? view.awaitingMovementRelease ? (isMobile() ? 'Release the joystick, then move it again to swim.' : 'Release WASD, then press again to swim.')
        : isMobile() ? 'Joystick to swim · Drag to look · Pinch to zoom · Hold 1/2 to zoom or 3/4 to orbit'
        : getPlatform() === 'desktop' ? 'WASD to ride · Scroll to zoom · 2 for wide view · 1 to return'
          : 'WASD to ride · Right-click to toggle mouse look · Scroll to zoom · Bigger players and sharks are dangerous'
      : 'Find your fish at the dock and press E. Discoveries survive each run.'
  })
  console.log('[CLIENT] Ride A Fish client ready; waiting for the sea server.')
}
