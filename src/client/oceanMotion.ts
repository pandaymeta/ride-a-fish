import { engine, Entity, Tween, TweenLoop, TweenSequence, TweenState, TweenStateStatus } from '@dcl/sdk/ecs'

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

// Preserve the authored five-layer motion using plain tweens on both clients.
// Mobile does not implement the sequence component, including empty yoyo loops.
export function startOceanMotion(): void {
  const pending: string[] = []
  for (let i = 1; i <= 5; i++) pending.push(`Reference Ocean Layer ${i}`, `Reference Ocean Swell ${i}`)
  const loops: Loop[] = []
  let retry = 0
  engine.addSystem(dt => {
    retry -= dt
    if (pending.length && retry <= 0) {
      retry = 0.25
      for (let i = pending.length - 1; i >= 0; i--) {
        const entity = engine.getEntityOrNullByName(pending[i])
        if (entity === null) continue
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
