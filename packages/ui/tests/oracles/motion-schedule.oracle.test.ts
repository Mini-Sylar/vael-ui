/**
 * This oracle owns the promise that a choreography starts each element when its `after`, `delay`
 * and `stagger` say, checked on the moment each element's entrance or step begins. It owns
 * `runTargets`, `playTarget` and `startMoments` in `src/motion/schedule.ts`.
 *
 * ```ts
 * // title plays 400 ms; body overlaps its arrival by 100 ms, so it starts at 300 ms.
 * runTargets([{ name: 'title', … }, { name: 'body', motion: { after: 'title', delay: -0.1 }, … }])
 * ```
 *
 * A negative `delay` is where it goes wrong: the guide says "`delay` shifts a target (negative
 * overlaps)" and a step's `delay` "negative overlaps it", but both were clamped to 0, so a target
 * waited the whole moment. A step waiting on `'name:50%'` slept half the span from when it began
 * waiting, not from when the name started.
 *
 * For every set of targets (none to three elements each, their own or a shared `initial` and
 * delay, a stagger, an `after` on one or two moments of another target or of a name nothing has,
 * loops included, one or two steps with their own `after` and `delay`), each element begins at
 * the moment it waits on, plus its delay (negative pulls it before an arrival or a share, never
 * before the moment's start), plus its stagger; with no `after`, a delay is never negative. Each
 * element is pinned at its own `initial` before anything plays and plays in from it, a step holds
 * where the one before left it, and a loop or a name with nothing warns.
 *
 * The model computes every moment in milliseconds from the targets alone, on a controlled clock.
 *
 * Limits: the engine is replaced by one whose arrival is the timing's duration; `start` and
 * `settle` are not pulled earlier (nothing knows them ahead); no abort, no `enter` hook, no
 * elements already on the page or `layoutId` slides; waits never name a target with steps.
 */
import { vi } from 'vitest'
import fc from 'fast-check'
import { differs, oracleProperty, pass, useOracleClock } from '@tanstack/oracles'
import type { TargetMotion } from '../../src/motion/types'
import type { ScheduledTarget } from '../../src/motion/schedule'

// The engine is the part this oracle doesn't judge: each play logs when it begins and lasts its duration.
const log: { id: string; at: number }[] = []
const seen$ = {
  held: {} as Record<string, unknown>,
  plays: {} as Record<string, unknown>,
  events: [] as string[],
  warned: [] as string[],
}
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const idOf = (el: unknown) => (el as { id: string }).id
vi.mock('../../src/motion/engine', () => ({
  holdValues: (el: unknown, values: unknown) => {
    // Pinned before anything plays: a hold after a play would show it early.
    seen$.held[idOf(el)] = log.length ? 'after a play' : values
  },
  resolveTiming: (_el: unknown, timing: { duration?: number }) => ({
    duration: timing.duration ?? 300,
    arrival: timing.duration ?? 300,
    easing: 'linear',
  }),
  playValues: (
    el: unknown,
    values: unknown,
    options: { delay: number; direction: string; timing: { arrival: number } },
  ) => {
    log.push({ id: idOf(el), at: Date.now() + options.delay * 1000 })
    seen$.plays[idOf(el)] = { from: values, direction: options.direction }
    return wait(options.delay * 1000 + options.timing.arrival)
  },
  playBetween: (el: unknown, from: unknown, to: unknown, timing: { arrival: number }) => {
    const id = `${idOf(el)}.step${Object.keys(seen$.plays).filter((k) => k.startsWith(`${idOf(el)}.step`)).length}`
    log.push({ id, at: Date.now() })
    seen$.plays[id] = { from, to: to ?? 'its own' }
    return wait(timing.arrival)
  },
}))
vi.mock('../../src/motion/finish', () => ({
  entered: (el: unknown) => seen$.events.push(`${idOf(el)} entered at ${Date.now()}`),
  started: (el: unknown, ms = 0) => seen$.events.push(`${idOf(el)} started at ${Date.now() + ms}`),
}))
vi.mock('../../src/motion/hook', () => ({ runHook: () => Promise.resolve() }))
vi.mock('../../src/motion/warn', () => ({
  motionWarn: (message: string) =>
    seen$.warned.push(
      message.includes('circular')
        ? `circular: ${/between (.*);/.exec(message)?.[1]}`
        : 'nothing there',
    ),
}))
vi.mock('../../src/motion/presence', () => ({
  namedOnPage: () => [],
  slidingUnder: () => undefined,
}))
vi.mock('../../src/composables/dom', () => ({ prefersReducedMotion: () => false }))

const { runTargets } = await import('../../src/motion/schedule')

const WHENS = ['arrive', 'start', 'settle', '50%'] as const
type When = (typeof WHENS)[number]
interface Wait {
  on: number
  when: When
}
interface Target {
  delays: number[]
  /** Each element carries its own `initial` and `delay`; otherwise the target's, the first delay. */
  own: boolean
  stagger: number
  duration: number
  after?: Wait
  /** A second moment: `after` is then a list, met when both are. */
  also?: Wait
  /** Two steps hold first, at `to` or where they are, then go to rest. */
  step?: { after?: Wait; delay: number; two?: boolean; firstTo?: boolean; lastTo?: boolean }
}
type History = Target[]

const wait$ = fc.record({ on: fc.nat(4), when: fc.constantFrom(...WHENS) })
const arbitrary: fc.Arbitrary<History> = fc.array(
  fc.record(
    {
      delays: fc.array(fc.constantFrom(-0.3, -0.1, 0, 0.1, 0.3), { maxLength: 3 }),
      own: fc.boolean(),
      stagger: fc.constantFrom(0, 0.05),
      duration: fc.constantFrom(200, 400),
      after: wait$,
      also: wait$,
      step: fc.record(
        {
          after: wait$,
          delay: fc.constantFrom(-0.15, 0, 0.1),
          two: fc.boolean(),
          firstTo: fc.boolean(),
          lastTo: fc.boolean(),
        },
        { requiredKeys: ['delay'] },
      ),
    },
    { requiredKeys: ['delays', 'own', 'stagger', 'duration'] },
  ),
  { minLength: 1, maxLength: 4 },
)
// A wait names any target without steps (itself and later ones too, so loops happen), or with
// `on` past the last, a name nothing on the page has (-1).
function resolve(h: History): History {
  const keep = (w?: Wait): Wait | undefined => {
    if (!w) return undefined
    const on = w.on % (h.length + 1)
    if (on === h.length) return { on: -1, when: w.when }
    return h[on]!.step ? undefined : { on, when: w.when }
  }
  return h.map((t) => {
    const after = keep(t.after)
    const also = after && keep(t.also)
    const stepAfter = keep(t.step?.after)
    const step = t.step && { ...t.step, after: stepAfter }
    if (step && !stepAfter) delete step.after
    // Without their own, every element takes the target's delay: the first one written.
    const delays = t.own ? t.delays : t.delays.map(() => t.delays[0]!)
    return {
      delays,
      own: t.own,
      stagger: t.stagger,
      duration: t.duration,
      ...(after ? { after } : {}),
      ...(also ? { also } : {}),
      ...(step ? { step } : {}),
    }
  })
}

// --- The model. ---------------------------------------------------------------------------------

interface Times {
  start: number
  span: number
}
// A target whose `after` chain comes back to itself starts with the component, its `after` unheard.
function inLoop(h: History, from: number): boolean {
  const seen = new Set<number>()
  const next = (i: number) =>
    [h[i]!.after, h[i]!.also].flatMap((w) => (w && w.on >= 0 ? [w.on] : []))
  const stack = next(from)
  while (stack.length) {
    const i = stack.pop()!
    if (i === from) return true
    if (seen.has(i)) continue
    seen.add(i)
    stack.push(...next(i))
  }
  return false
}
const initialOf = (t: Target, i: number, count: number) =>
  t.own ? { opacity: 0, y: i * 10 + i, n: count, d: 0 } : { opacity: 0.2, y: i, n: count, d: 0 }
const HALF = { opacity: 0.5 }
const REST = { opacity: 1 }
interface Expected {
  begins: Record<string, number>
  held: Record<string, unknown>
  plays: Record<string, unknown>
  events: string[]
  warned: string[]
}
function model(h: History): Expected {
  const memo = new Map<number, Times>()
  // When a wait is met, `lead` ms early where the moment is known ahead (an arrival or a share);
  // a name with nothing on the page is met at once.
  const met = (w: Wait, lead: number): number => {
    if (w.on < 0) return 0
    const { start, span } = times(w.on)
    if (w.when === 'start') return start
    if (w.when === 'settle') return start + span
    const share = w.when === '50%' ? 0.5 : 1
    return start + Math.max(0, span * share + lead)
  }
  const plan = (ti: number) => {
    const t = h[ti]!
    const after = t.after && !inLoop(h, ti) ? t.after : undefined
    const ms = t.delays.map((d) => Math.round(d * 1000))
    const delays = after ? ms : ms.map((d) => Math.max(0, d))
    const shared = delays.length ? Math.min(...delays) : 0
    const lead = Math.min(0, shared)
    const base = after ? Math.max(met(after, lead), t.also ? met(t.also, lead) : 0) : 0
    const start = base + Math.max(0, shared)
    const at = delays.map((d, i) => Math.round(i * t.stagger * 1000) + d - shared)
    return { start, at, span: delays.length ? Math.max(0, ...at) + t.duration : 0 }
  }
  function times(ti: number): Times {
    if (!memo.has(ti)) memo.set(ti, plan(ti))
    return memo.get(ti)!
  }
  const out: Expected = { begins: {}, held: {}, plays: {}, events: [], warned: [] }
  const looped = h.some((_, i) => inLoop(h, i))
  if (looped)
    out.warned.push(`circular: ${h.flatMap((_, i) => (inLoop(h, i) ? [`t${i}`] : [])).join(', ')}`)
  h.forEach((t, ti) => {
    const { start, at } = plan(ti)
    if (!inLoop(h, ti))
      for (const w of [t.after, t.also]) if (w?.on === -1) out.warned.push('nothing there')
    at.forEach((a, i) => {
      const id = `t${ti}e${i}`
      const begins = start + a
      const initial = initialOf(t, i, at.length)
      out.held[id] = initial
      if (!t.step) {
        out.begins[id] = begins
        out.plays[id] = { from: initial, direction: 'in' }
        out.events.push(`${id} started at ${begins}`, `${id} entered at ${begins + t.duration}`)
        return
      }
      out.events.push(`${id} started at ${begins}`)
      if (t.step.after?.on === -1) out.warned.push('nothing there')
      const sd = Math.round(t.step.delay * 1000)
      const ready = t.step.after ? Math.max(begins, met(t.step.after, Math.min(0, sd))) : begins
      let when = ready + Math.max(0, sd)
      let from: object = initial
      if (t.step.two) {
        const to = t.step.firstTo ? HALF : from
        out.begins[`${id}.step0`] = when
        out.plays[`${id}.step0`] = { from, to }
        from = to
        when += t.duration
      }
      const last = `${id}.step${t.step.two ? 1 : 0}`
      out.begins[last] = when
      out.plays[last] = { from, to: t.step.lastTo === false ? 'its own' : REST }
      out.events.push(`${id} entered at ${when + t.duration}`)
    })
  })
  return out
}

// --- The driver. --------------------------------------------------------------------------------

const momentOf = (_h: History, w: Wait) => {
  const name = w.on < 0 ? 'gone' : `t${w.on}`
  return w.when === 'arrive' ? name : `${name}:${w.when}`
}
function targets(h: History): ScheduledTarget[] {
  return h.map((t, ti) => {
    const motion: TargetMotion = {
      initial: ({
        index,
        count,
        direction,
      }: {
        index: number
        count: number
        direction: number
      }) => ({ opacity: 0.2, y: index, n: count, d: direction }),
      duration: t.duration,
      ...(t.own ? {} : { delay: t.delays[0] }),
      ...(t.stagger ? { stagger: t.stagger } : {}),
      ...(t.after
        ? { after: t.also ? [momentOf(h, t.after), momentOf(h, t.also)] : momentOf(h, t.after) }
        : {}),
      ...(t.step
        ? {
            steps: [
              ...(t.step.two
                ? [
                    {
                      duration: t.duration,
                      ...(t.step.firstTo ? { to: HALF } : {}),
                      delay: t.step.delay,
                      ...(t.step.after ? { after: momentOf(h, t.step.after) } : {}),
                    },
                  ]
                : []),
              {
                ...(t.step.lastTo === false ? {} : { to: REST }),
                duration: t.duration,
                ...(t.step.two
                  ? {}
                  : {
                      delay: t.step.delay,
                      ...(t.step.after ? { after: momentOf(h, t.step.after) } : {}),
                    }),
              },
            ],
          }
        : {}),
    } as unknown as TargetMotion
    const els = t.delays.map((_, i) => ({ id: `t${ti}e${i}` }) as unknown as Element)
    const each = t.delays.map((delay, i) => ({
      ...motion,
      delay,
      initial: ({
        index,
        count,
        direction,
      }: {
        index: number
        count: number
        direction: number
      }) => ({ opacity: 0, y: i * 10 + index, n: count, d: direction }),
    }))
    return {
      name: `t${ti}`,
      els,
      motion,
      ...(t.own ? { each: each as unknown as TargetMotion[] } : {}),
    }
  })
}
async function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  const clock = useOracleClock({ maxTimers: 400 })
  try {
    log.length = 0
    Object.assign(seen$, { held: {}, plays: {}, events: [], warned: [] })
    const t0 = Date.now()
    let ended: string | undefined
    void runTargets(targets(h), new Map(), { signal: new AbortController().signal }).then(
      () => (ended = 'settled'),
      (error) => (ended = `threw ${String(error)}`),
    )
    // The clock moves only when told: run every timer, in order, until nothing is left.
    await vi.runAllTimersAsync()
    // Everything has settled once the last timer has run: a throw or a wait never met shows here.
    observe('ended', ended ?? 'still waiting')
    // To 25 ms, the grain of every owed time: a timer floors a float's last fraction of a ms.
    const grain = (ms: number) => Math.round((ms - t0) / 25) * 25
    observe('begins', Object.fromEntries(log.map((e) => [e.id, grain(e.at)])))
    observe('held', seen$.held)
    observe('plays', seen$.plays)
    observe(
      'events',
      seen$.events.map((e) => e.replace(/\d+(\.\d+)?$/, (ms) => String(grain(Number(ms))))).sort(),
    )
    observe('warned', seen$.warned)
  } finally {
    clock.release()
  }
}

// --- Histories. ---------------------------------------------------------------------------------

const one = (o: Partial<Target>): Target => ({
  delays: [0],
  own: true,
  stagger: 0,
  duration: 400,
  ...o,
})
const constructed = [
  {
    name: 'two that wait on each other',
    enters: ['loop'],
    build: (): History => [
      one({ after: { on: 1, when: 'arrive' } }),
      one({ delays: [-0.1, 0.1], after: { on: 0, when: 'start' } }),
    ],
  },
  {
    name: 'waits on nothing there, and on an empty name',
    enters: ['nothing to wait on'],
    build: (): History => [
      one({ delays: [] }),
      one({ delays: [-0.1], after: { on: 3, when: 'arrive' } }),
      one({ after: { on: 0, when: '50%' } }),
    ],
  },
  {
    name: 'body overlaps the title by 100 ms',
    enters: ['overlaps an arrival'],
    build: (): History => [one({}), one({ delays: [-0.1], after: { on: 0, when: 'arrive' } })],
  },
  {
    name: 'a step overlaps the title by 150 ms',
    enters: ['step overlaps'],
    build: (): History => [
      one({}),
      one({ step: { delay: -0.15, after: { on: 0, when: 'arrive' } } }),
    ],
  },
  {
    name: 'after two moments, the last step to rest',
    enters: ['two moments'],
    build: (): History => [
      one({}),
      one({ duration: 200 }),
      one({
        after: { on: 0, when: '50%' },
        also: { on: 1, when: 'arrive' },
        step: { delay: 0, lastTo: false },
      }),
    ],
  },
  {
    name: 'two steps, the first holding',
    enters: ['two steps'],
    build: (): History => [
      one({
        delays: [0, 0],
        own: false,
        stagger: 0.05,
        step: { delay: 0, two: true, firstTo: false },
      }),
    ],
  },
  {
    name: 'a late step waits on half the title',
    enters: ['late share'],
    build: (): History => [
      one({}),
      one({ delays: [0.3], step: { delay: 0, after: { on: 0, when: '50%' } } }),
    ],
  },
]
function reached(h: History) {
  return [
    ...(h.some(
      (t) =>
        t.after &&
        t.after.when !== 'start' &&
        t.after.when !== 'settle' &&
        Math.min(...t.delays) < 0,
    )
      ? ['overlaps an arrival']
      : []),
    ...(h.some((t) => t.step?.after && t.step.delay < 0) ? ['step overlaps'] : []),
    ...(h.some((t) => t.step?.after?.when === '50%' && Math.min(...t.delays) > 0)
      ? ['late share']
      : []),
    ...(h.some((_, i) => inLoop(h, i)) ? ['loop'] : []),
    ...(h.some((t) => t.step?.two) ? ['two steps'] : []),
    ...(h.some((t) => t.also) ? ['two moments'] : []),
    ...(h.some((t) => t.after?.on === -1 || (t.after && !h[t.after.on]!.delays.length))
      ? ['nothing to wait on']
      : []),
  ]
}

oracleProperty({
  id: 'motion-schedule-begins',
  law: {
    statement:
      "For every set of targets, each element begins at the moment it waits on (an earlier target's arrival, start, settle, or a share of the way from its start to its arrival), plus its delay, plus its stagger; a negative delay begins it that much before an arrival or a share, never before the moment's start; with nothing to wait on, a delay is never negative. A step begins once its element has begun and its own `after` and `delay` are met the same way, from where the step before left it. Every element is pinned at its own `initial` before anything plays; a loop of `after` and a name with nothing warn.",
    authority:
      'motion guide, v-animate: "`delay` shifts a target (negative overlaps)", "`after` … `\'title:60%\'`"; types.ts MotionStep.delay: "Seconds after `after`; negative overlaps it"; MotionMoment: "a share of the way there in time (measured from its start to its arrival, stagger included)".',
    limits:
      'Up to four targets of up to three elements; delays from -0.3 to 0.3 s; no abort, no `enter` hook, nothing already on the page; waits never name a target with steps.',
  },
  owns: [
    'src/motion/schedule.ts#runTargets',
    'src/motion/schedule.ts#playTarget',
    'src/motion/schedule.ts#startMoments',
  ],
  histories: {
    arbitrary,
    states: [
      'overlaps an arrival',
      'step overlaps',
      'late share',
      'loop',
      'nothing to wait on',
      'two steps',
      'two moments',
    ],
    runs: 200,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve,
  model,
  reached,
  driver,
  check: (_h, obs, expected) => {
    const at = (c: string) => obs.find((o) => o.checkpoint === c)?.value
    return (
      differs('ended', 'begins', at('ended'), 'settled') ??
      differs('begins', 'begins', at('begins'), expected.begins) ??
      differs('held', 'pinned', at('held'), expected.held) ??
      differs('plays', 'pinned', at('plays'), expected.plays) ??
      differs('events', 'pinned', at('events'), [...expected.events].sort()) ??
      differs('warned', 'warned', at('warned'), expected.warned) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the overlap clamped to 0',
      law: 'begins',
      history: { constructed: 'body overlaps the title by 100 ms' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'begins' ? { ...o, value: { t0e0: 0, t1e0: 400 } } : o)),
    },
    {
      name: 'the hold of the step forgotten',
      law: 'pinned',
      history: { constructed: 'two steps, the first holding' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'plays'
            ? {
                ...o,
                value: {
                  ...(o.value as object),
                  't0e0.step0': { from: { opacity: 0.2, y: 0, n: 2, d: 0 }, to: 'its own' },
                },
              }
            : o,
        ),
    },
    {
      name: 'a loop not warned',
      law: 'warned',
      history: { constructed: 'two that wait on each other' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'warned' ? { ...o, value: [] } : o)),
    },
  ],
})
