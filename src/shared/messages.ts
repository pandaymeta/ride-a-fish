import type { TutorialProgress } from './tutorial'
import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'
import type { ContactPose } from './fishContactGeometry'
import type { PowerupState } from './powerups'

// Registered during module load, before the ECS engine seals its schema registry.
const fish = Schemas.Map({
  id: Schemas.Int, owner: Schemas.String, species: Schemas.Int, skin: Schemas.Int, slot: Schemas.Int,
  x: Schemas.Float, z: Schemas.Float, yaw: Schemas.Float,
  mass: Schemas.Int, shield: Schemas.Float, powerShield: Schemas.Float, boost: Schemas.Float, motion: Schemas.Int, jumpTick: Schemas.Int, boardState: Schemas.Int, boardSlot: Schemas.Int
})
const contactPose = Schemas.Map({ x: Schemas.Float, y: Schemas.Float, z: Schemas.Float,
  qx: Schemas.Float, qy: Schemas.Float, qz: Schemas.Float, qw: Schemas.Float })
const food = Schemas.Array(Schemas.Map({ id: Schemas.Int, x: Schemas.Float, z: Schemas.Float }))
const powerups = Schemas.Array(Schemas.Map({ id: Schemas.Int, kind: Schemas.Int, x: Schemas.Float, z: Schemas.Float }))
const sizeRows = Schemas.Array(Schemas.Map({ name: Schemas.String, size: Schemas.Int }))
const chaseTarget = Schemas.Optional(Schemas.Map({
  address: Schemas.String, x: Schemas.Float, y: Schemas.Float, z: Schemas.Float
}))
const mythicResult = Schemas.Optional(Schemas.Map({
  second: Schemas.Int64, winner: Schemas.String, winnerName: Schemas.Optional(Schemas.String),
  species: Schemas.Optional(Schemas.Int)
}))
export const room = registerMessages({
  hello: Schemas.Map({ displayName: Schemas.String, previewSession: Schemas.Optional(Schemas.String) }),
  progressStatus: Schemas.Map({ status: Schemas.String }),
  leaderboardRefresh: Schemas.Map({ runId: Schemas.String, request: Schemas.String, displayName: Schemas.String }),
  leaderboardResult: Schemas.Map({ runId: Schemas.String, request: Schemas.String, available: Schemas.Boolean, rows: sizeRows }),
  onlineSizeRanks: Schemas.Map({ runId: Schemas.String, revision: Schemas.Int, placement: Schemas.Int, rows: sizeRows }),
  guideTalk: Schemas.Map({}),
  guideAcknowledge: Schemas.Map({ kind: Schemas.Int }),
  guideDialogue: Schemas.Map({ kind: Schemas.Int }),
  guideResult: Schemas.Map({ kind: Schemas.Int, status: Schemas.String }),
  board: Schemas.Map({ fishId: Schemas.Int, runId: Schemas.String, requestId: Schemas.String }),
  boardResult: Schemas.Map({ fishId: Schemas.Int, runId: Schemas.String,
    requestId: Schemas.String, status: Schemas.String }),
  recoverRide: Schemas.Map({ fishId: Schemas.Int, runId: Schemas.String }),
  dock: Schemas.Map({ fishId: Schemas.Int }),
  docked: Schemas.Map({ fishId: Schemas.Int }),
  dockReady: Schemas.Map({ fishId: Schemas.Int, x: Schemas.Float, y: Schemas.Float, z: Schemas.Float }),
  seated: Schemas.Map({ fishId: Schemas.Int, runId: Schemas.String }),
  mountAction: Schemas.Map({ skin: Schemas.Int, buy: Schemas.Boolean, runId: Schemas.String,
    revision: Schemas.Int, request: Schemas.Int }),
  mountResult: Schemas.Map({ request: Schemas.Int, status: Schemas.String, runId: Schemas.String }),
  leave: Schemas.Map({ fishId: Schemas.Int }),
  jump: Schemas.Map({ fishId: Schemas.Int }),
  toggleChaseCrown: Schemas.Map({ runId: Schemas.String, fishId: Schemas.Int, requestId: Schemas.String }),
  eaten: Schemas.Map({
    runId: Schemas.String, tick: Schemas.Int, fishId: Schemas.Int, owner: Schemas.String, eventId: Schemas.String, byShark: Schemas.Boolean
  }),
  resolveRevival: Schemas.Map({ eventId: Schemas.String, choice: Schemas.Int }),
  revivalResult: Schemas.Map({ eventId: Schemas.String, status: Schemas.String,
    cash: Schemas.Int, cashRevision: Schemas.Int, mass: Schemas.Int }),
  roamingTouch: Schemas.Map({
    runId: Schemas.String, eater: Schemas.Int, prey: Schemas.Int, tick: Schemas.Float,
    rider: Schemas.Optional(Schemas.Map({ x: Schemas.Float, y: Schemas.Float, z: Schemas.Float, seenTick: Schemas.Int }))
  }),
  sharkTouch: Schemas.Map({ eater: Schemas.Int, prey: Schemas.Int, tick: Schemas.Int, sharkPose: contactPose, riderPose: contactPose }),
  powerup: Schemas.Map({
    eventId: Schemas.String, eater: Schemas.Int, tick: Schemas.Int, target: Schemas.Int, kind: Schemas.Int,
    powerShield: Schemas.Float, boost: Schemas.Float
  }),
  pickup: Schemas.Map({
    eventId: Schemas.String, eater: Schemas.Int, tick: Schemas.Int, kind: Schemas.Int,
    target: Schemas.Int, species: Schemas.Int, x: Schemas.Float, z: Schemas.Float,
    mass: Schemas.Int, value: Schemas.Int, cashTotal: Schemas.Int, cashRevision: Schemas.Int
  }),
  snapshot: Schemas.Map({
    runId: Schemas.String, tick: Schemas.Int, serverSecond: Schemas.Int64, fish: Schemas.Array(fish),
    food, powerups, mythicResult, chaseTarget
  }),
  swimmerUpdate: Schemas.Map({
    runId: Schemas.String, tick: Schemas.Int, serverSecond: Schemas.Int64, baseTick: Schemas.Int,
    fish: Schemas.Array(fish), mythicResult, chaseTarget
  }),
  snapshotPart: Schemas.Map({
    runId: Schemas.String, tick: Schemas.Int, serverSecond: Schemas.Int64, index: Schemas.Int, total: Schemas.Int,
    fish: Schemas.Array(fish), food, powerups, mythicResult, chaseTarget
  }),
  profile: Schemas.Map({
    mountSizes: Schemas.Array(Schemas.Int), equippedMount: Schemas.Int, mountRevision: Schemas.Int,
    tutorialSteps: Schemas.Int, tutorialDialogues: Schemas.Int,
    cash: Schemas.Int, cashRevision: Schemas.Int,
    revivalId: Schemas.String, revivalMass: Schemas.Int, revivalByShark: Schemas.Boolean, revivalByMythic: Schemas.Boolean,
    revivalPending: Schemas.Boolean, revivalEaterName: Schemas.String,
    counts: Schemas.Array(Schemas.Int), largest: Schemas.Array(Schemas.Int),
    best: Schemas.Int, peak: Schemas.Int, guest: Schemas.Boolean,
    saved: Schemas.Boolean, saveStatus: Schemas.String, result: Schemas.String
  }),
  notice: Schemas.Map({ message: Schemas.String }),
  riderPosition: Schemas.Map({
    x: Schemas.Float, y: Schemas.Float, z: Schemas.Float, seenTick: Schemas.Optional(Schemas.Int),
    swim: Schemas.Optional(Schemas.Map({ fishId: Schemas.Int, moving: Schemas.Boolean })),
    powerup: Schemas.Optional(Schemas.Map({ runId: Schemas.String, eater: Schemas.Int, target: Schemas.Int }))
  }),
  sharkChase: Schemas.Map({ runId: Schemas.String, fishId: Schemas.Int, tick: Schemas.Int })
})

export interface FishState {
  id: number; owner: string; species: number; skin: number; slot: number
  x: number; z: number; yaw: number; mass: number; shield: number
  powerShield?: number; boost?: number; motion?: number; jumpTick?: number
  boardState: number; boardSlot: number
}
export interface FoodState { id: number; x: number; z: number }
// Winner matches the rider's owner ID. Only winnerName is for display. An empty ID means escape.
export interface MythicResult { second: number; winner: string; winnerName?: string; species?: number }
export interface ChaseTarget { address: string; x: number; y: number; z: number }
export interface ArenaSnapshot {
  runId: string; tick: number; serverSecond: number
  fish: FishState[]; food: FoodState[]; powerups?: PowerupState[]; mythicResult?: MythicResult
  chaseTarget?: ChaseTarget
}
export interface SnapshotPart extends ArenaSnapshot { index: number; total: number }
export interface Progress {
  version: number; tutorial?: TutorialProgress; counts: number[]; largest: number[]; best: number; cash?: number; food?: number
  mountSizes?: number[]; equippedMount?: number; mountRevision?: number
  parkedMass?: number; cashRevision?: number; revival?: RevivalState
}
export interface RevivalState { id: string; mass: number; byShark: boolean; byMythic?: boolean; pending: boolean; eaterName?: string }
export interface PlayerProfile {
  mountSizes: number[]; equippedMount: number; mountRevision: number
  tutorialSteps: number; tutorialDialogues: number
  cash: number; cashRevision: number
  revivalId: string; revivalMass: number; revivalByShark: boolean; revivalByMythic: boolean; revivalPending: boolean; revivalEaterName: string
  counts: number[]; largest: number[]; best: number; peak: number
  guest: boolean; saved: boolean; saveStatus: string; result: string
}

export interface PickupNotice {
  eventId: string; eater: number; tick: number; kind: number; target: number; species: number
  x: number; z: number; mass: number; value: number; cashTotal: number; cashRevision: number
}

export interface SharkTouch { eater: number; prey: number; tick: number; sharkPose: ContactPose; riderPose: ContactPose }
