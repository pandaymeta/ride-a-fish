import { engine, Entity, Transform, Tween, TweenLoop, TweenSequence, TweenState, TweenStateStatus, VisibilityComponent } from '@dcl/sdk/ecs'
import { getPlatform } from '@dcl/sdk/platform'

type Motion = NonNullable<Parameters<typeof Tween.createOrReplace>[1]>
interface Loop { entity: Entity; steps: Motion[]; index: number; active: boolean }

function reverse(motion: Motion): Motion {
  const result: Motion = JSON.parse(JSON.stringify(motion))
  const mode = result.mode
  if (mode?.$case === 'move' || mode?.$case === 'scale') {
    const values = mode.$case === 'move' ? mode.move : mode.scale
    const start = values.start; values.start = values.end; values.end = start
  }
  result.currentTime = 0
  return result
}

// Leave the authored motion alone if a visible comparison surface or another child uses it.
function pauseUnusedOceanBranch(index: number, skipped: Set<Entity>): void {
  const [layer, turn, swell, surface] = ['Layer', 'Turn', 'Swell', 'Surface']
    .map(part => engine.getEntityOrNullByName('Reference Ocean ' + part + ' ' + index))
  if (layer === null || turn === null || swell === null || surface === null ||
      VisibilityComponent.getOrNull(surface)?.visible !== false) return
  if (Transform.getOrNull(turn)?.parent !== layer || Transform.getOrNull(swell)?.parent !== turn ||
      Transform.getOrNull(surface)?.parent !== swell) return
  for (const [entity, transform] of engine.getEntitiesWith(Transform)) {
    if ((transform.parent === layer && entity !== turn) || (transform.parent === turn && entity !== swell) ||
        (transform.parent === swell && entity !== surface) || transform.parent === surface) return
  }
  for (const entity of [layer, turn, swell]) {
    if (TweenSequence.has(entity)) TweenSequence.deleteFrom(entity)
    if (Tween.has(entity)) Tween.getMutable(entity).playing = false
    skipped.add(entity)
  }
}

// Keep the working plain-tween loop for all visible ocean layers.
export function startOceanMotion(): void {
  const pending: string[] = []
  for (let i = 1; i <= 5; i++) pending.push(`Reference Ocean Layer ${i}`, `Reference Ocean Swell ${i}`)
  const loops: Loop[] = []
  let checkedPlatform = false
  const skipped = new Set<Entity>()
  let retry = 0
  engine.addSystem(dt => {
    if (!checkedPlatform) {
      const platform = getPlatform()
      checkedPlatform = platform !== null
      if (platform === 'mobile') {
        pauseUnusedOceanBranch(4, skipped)
        pauseUnusedOceanBranch(5, skipped)
        for (let i = loops.length - 1; i >= 0; i--) if (skipped.has(loops[i].entity)) loops.splice(i, 1)
      }
    }
    retry -= dt
    if (pending.length && retry <= 0) {
      retry = 0.25
      for (let i = pending.length - 1; i >= 0; i--) {
        const entity = engine.getEntityOrNullByName(pending[i])
        if (entity === null) continue
        if (skipped.has(entity)) { pending.splice(i, 1); continue }
        const authored = Tween.getOrNull(entity)
        const sequence = TweenSequence.getOrNull(entity)
        if (!authored || !sequence) continue
        const base: Motion = JSON.parse(JSON.stringify(authored))
        const steps: Motion[] = [base, ...JSON.parse(JSON.stringify(sequence.sequence))]
        if (sequence.loop === TweenLoop.TL_YOYO && steps.length === 1) steps.push(reverse(base))
        TweenSequence.deleteFrom(entity)
        Tween.createOrReplace(entity, base)
        loops.push({ entity, steps, index: 0, active: false })
        pending.splice(i, 1)
      }
    }
    for (const loop of loops) {
      const state = TweenState.getOrNull(loop.entity)?.state
      if (state === TweenStateStatus.TS_ACTIVE) loop.active = true
      // A completed state can linger after a restart. Wait for this leg to run.
      if (!loop.active || state !== TweenStateStatus.TS_COMPLETED) continue
      loop.index = (loop.index + 1) % loop.steps.length
      loop.active = false
      Tween.createOrReplace(loop.entity, { ...loop.steps[loop.index], playing: true, currentTime: 0 })
    }
  }, undefined, 'ocean-compatible-loops')
}
