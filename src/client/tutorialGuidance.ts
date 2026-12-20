import { Animator, AssetLoad, Billboard, engine, Entity, getWorldPosition, GltfContainer, GltfNodeModifiers, Transform, VisibilityComponent } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { GuideFacing } from './guideFacing'
import { BOARDING_ARROW } from '../shared/boarding'
import { DOCK_RANGE, nearestDockLanding } from '../shared/dockSurfaces'
import { fishBodyScale, riderShoreRadius } from '../shared/fishGeometry'
import { lobbySurfaceY, routeAroundLobbyIsland } from '../shared/lobbyIsland'
import { SEA_Y } from '../shared/config'
import { segmentCrossesSand } from '../shared/sandCollision'
import type { ArenaSnapshot, FishState, PlayerProfile } from '../shared/messages'
import { TUTORIAL_COMPLETE, TUTORIAL_RIDE, tutorialDialogue } from '../shared/tutorial'
import { chooseTutorialTarget, TutorialPoint, TutorialTarget } from '../shared/tutorialTargets'
import { TutorialTrail } from './tutorialTrail'
import { DOCK_APPROACH_STOP, dockRouteStartClearance, findDockTutorialRoute } from './dockTutorialRoute'

// Each client owns its guide facing, marker and route; none are replicated to other players.
export class TutorialGuidance {
  private readonly arrow = engine.addEntity()
  private readonly trail = new TutorialTrail()
  private timer = 1
  private markerTimer = 0
  private readonly facing: GuideFacing
  private previousSteps = -1
  private target?: TutorialTarget
  private path: TutorialPoint[] = []
  private dockRouteRadius = 0
  private visible = false
  private footGoal?: number | 'boarding'
  private guideStart?: Vector3
  private guideEnd?: Vector3
  private readonly guideHeight = (point: TutorialPoint): number => {
    const from = this.guideStart, to = this.guideEnd
    if (!from || !to) return SEA_Y + .24
    const dx = to.x - from.x, dz = to.z - from.z
    const lengthSquared = dx * dx + dz * dz
    const fraction = lengthSquared > .001
      ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.z - from.z) * dz) / lengthSquared)) : 1
    // Connect the player's feet to Rean's lower body, without dipping to terrain or water.
    return from.y + .24 + (to.y + .8 - from.y - .24) * fraction
  }
  private readonly footHeight = (point: TutorialPoint): number => {
    const deck = nearestDockLanding({ ...point, y: SEA_Y }, .65)
    return Math.max(SEA_Y, lobbySurfaceY(point.x, point.z), deck?.y ?? SEA_Y) + .24
  }

  constructor(private guide: Entity | null) {
    this.facing = new GuideFacing(guide)
    Transform.create(this.arrow, { scale: Vector3.create(5.5, 5.5, 5.5) })
    GltfContainer.create(this.arrow, { src: BOARDING_ARROW, visibleMeshesCollisionMask: 0, invisibleMeshesCollisionMask: 0 })
    Animator.create(this.arrow, { states: [{ clip: 'ArmatureAction', playing: true, loop: true, speed: 1, weight: 1 }] })
    GltfNodeModifiers.create(this.arrow, { modifiers: [{ path: '', castShadows: false }] })
    Billboard.create(this.arrow, { billboardMode: 7 })
    VisibilityComponent.create(this.arrow, { visible: false })
    AssetLoad.create(this.arrow, { assets: ['assets/Images/ui/rean/tutorial-arrow-rounded-proportional.png'] })
  }

  update(dt: number, profile: PlayerProfile | undefined, snapshot: ArenaSnapshot, mine: FishState | undefined,
    position: Vector3 | undefined, riding: boolean, hidden: boolean,
    available: (kind: TutorialTarget['kind'], id: number) => boolean, dialogueCamera?: Vector3): TutorialTarget | undefined {
    this.timer += dt; this.markerTimer += dt
    const g = this.guide === null ? undefined : getWorldPosition(engine, this.guide)
    const p = Transform.getOrNull(engine.PlayerEntity)?.position
    this.facing.update(dt, dialogueCamera ?? p)
    if (g && this.markerTimer >= .1) {
      Transform.getMutable(this.arrow).position = Vector3.create(g.x, g.y + 1.35, g.z)
      this.markerTimer = 0
    }
    const progress = profile ? {
      version: 1, steps: profile.tutorialSteps, dialogues: profile.tutorialDialogues
    } : undefined
    const dialogue = progress ? tutorialDialogue(progress) : undefined
    const show = !!g && dialogue !== undefined && !hidden && !riding
    if (show !== this.visible) { VisibilityComponent.getMutable(this.arrow).visible = show; this.visible = show }
    // A parked fish has no mount position yet; use the player's own reserved fish.
    const boardingFish = progress && mine && !(progress.steps & TUTORIAL_RIDE)
      && mine.boardState === 0 && mine.boardSlot >= 0 && !hidden && !riding && available('fish', mine.id) ? mine : undefined
    const footTarget = show ? g : boardingFish
    const footGoal = show ? dialogue : 'boarding'
    if (footTarget && p) {
      if (this.footGoal !== footGoal) {
        this.path = []; this.trail.resetPath()
        if (show) console.log('[TUTORIAL] Trail target: guide', dialogue === 0 ? 'welcome' : 'complete')
        else console.log('[TUTORIAL] Trail target: boarding fish', boardingFish!.id)
      }
      this.footGoal = footGoal; this.target = undefined
      const distance = Math.hypot(p.x - footTarget.x, p.z - footTarget.z)
      if (this.timer >= .15 || !this.path.length) {
        this.timer = 0; this.path = []
        if (show) this.path.push({ x: footTarget.x, z: footTarget.z })
        else {
          const segments = Math.min(8, Math.max(1, Math.ceil(distance / 2)))
          for (let n = 1; n <= segments; n++) {
            const fraction = n / segments
            this.path.push({ x: p.x + (footTarget.x - p.x) * fraction, z: p.z + (footTarget.z - p.z) * fraction })
          }
        }
      }
      this.guideStart = p; this.guideEnd = g
      this.trail.update(dt, distance > 1.2 ? p : undefined, this.path, show ? this.guideHeight : this.footHeight)
      return
    }
    if (this.footGoal !== undefined) {
      this.footGoal = undefined; this.path = []; this.trail.resetPath()
    }
    if (!profile || !mine || !position || !riding || hidden || profile.tutorialSteps === TUTORIAL_COMPLETE) {
      this.trail.hide(); this.target = undefined; this.path = []; return
    }
    if (this.timer >= .15 || profile.tutorialSteps !== this.previousSteps || (this.target && this.target.kind !== 'dock' && !available(this.target.kind, this.target.id))) {
      this.timer = 0; this.previousSteps = profile.tutorialSteps
      const next = chooseTutorialTarget(profile.tutorialSteps, snapshot, mine, position,
        from => nearestDockLanding({ ...from, y: position.y }, Infinity), available, this.target)
      const changed = next?.kind !== this.target?.kind || next?.id !== this.target?.id
      if (changed) {
        if (isMobile()) this.trail.resetMobileRoute()
        console.log('[TUTORIAL] Trail target:', next?.kind ?? 'waiting', next?.id ?? '')
      }
      this.target = next
      if (next?.kind === 'dock') this.updateDockPath(position, riderShoreRadius(fishBodyScale(mine)), changed)
      else {
        const blocked = this.path.length > 0 && segmentCrossesSand(position, this.path[0], .2)
        if (changed || blocked || !this.path.length) {
          this.path = []
          this.trail.resetPath()
        }
        if (next && !this.path.length) {
          let from: TutorialPoint = position
          for (let n = 0; n < 8; n++) {
            const point = routeAroundLobbyIsland(from, next, 0, .75)
            if (Math.hypot(point.x - from.x, point.z - from.z) < .2) break
            this.path.push(point)
            if (point === next) break
            from = point
          }
        } else if (next) {
          this.path[this.path.length - 1] = { x: next.x, z: next.z }
        }
      }
    }
    const docking = this.target?.kind === 'dock'
    while (!docking && this.path.length > 1 && Math.hypot(position.x - this.path[0].x, position.z - this.path[0].z) < 1.2) {
      this.path.shift(); this.trail.resetPath()
    }
    const goal = docking ? this.path[this.path.length - 1] : this.target
    const distance = goal ? Math.hypot(position.x - goal.x, position.z - goal.z) : 0
    const stop = docking ? DOCK_APPROACH_STOP : this.target?.kind === 'food' ? .4 : .8
    const mobile = isMobile()
    const from = mobile && !docking ? p ?? position : position
    const canDock = docking && this.target && Math.hypot(position.x - this.target.x, position.z - this.target.z) <= DOCK_RANGE
    const source = distance > stop && !canDock ? from : undefined
    if (mobile) this.trail.updateMobileRide(dt, source, this.path)
    else this.trail.update(dt, source, this.path)
    return this.target
  }

  private updateDockPath(position: TutorialPoint, radius: number, changed: boolean): void {
    // Keep the chosen side stable and drop old bends once the fish can see
    // a later waypoint. Recalculate if the fish swims off the route.
    const clearance = dockRouteStartClearance(position, radius)
    let visible = changed || radius > this.dockRouteRadius + .15 ? -1 : this.path.length - 1
    while (visible >= 0 && segmentCrossesSand(position, this.path[visible], clearance)) visible--
    if (visible < 0) {
      this.path = findDockTutorialRoute(position, radius)
      this.dockRouteRadius = radius
      this.trail.resetPath()
      if (isMobile() && !changed) this.trail.resetMobileRoute()
    } else if (visible > 0) {
      this.path.splice(0, visible)
      this.trail.resetPath()
    }
  }
}
