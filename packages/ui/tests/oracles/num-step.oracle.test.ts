/**
 * This oracle owns the promise that a key on Slider, Knob or Dial (and a stepper press on
 * InputNumber) moves the value by whole steps, lands exactly on the decimal it names, and stays in
 * its bounds. It is checked on the model value after each key, driving `useSlider`, `useKnob` and
 * `useDial` through their keydown handlers, and `stepFrom` as InputNumber's steppers use it. It owns
 * those and `src/composables/stepMath.ts`.
 *
 * ```ts
 * useSlider({ min: 0.25, step: 0.5 }) // ArrowUp from 0.25 → 0.75, not 0.8
 * useDial({ min: 0.25, step: 0.1 }) // Home → 0.25, not 0.3; End at max 0.97 → 0.97, not 1
 * stepFrom(0.25, 1, 0.1) // → 0.35 (InputNumber's ArrowUp), not 0.4
 * ```
 *
 * The drift fix rounded every result to the step's decimals, forgetting the decimals of `min` (the
 * grid's origin) or of the value itself, and reading `1e-7` as no decimals at all.
 *
 * For any min, max, step (up to three decimals each, and a step as small as 1e-7), any starting
 * value and any run of Arrow, Page, Home and End keys: Slider and Knob land on min + k·step (or on
 * max, the one value off the grid End may reach), Arrow keys move one step and Page keys ten (WAI-ARIA
 * APG slider), Home and End go to min and max, a range's thumbs never cross, Dial adds steps to
 * whatever value it holds, and nothing leaves [min, max]. Each value is the double nearest its exact
 * decimal.
 *
 * The model works in exact integers of 10⁻⁹ and reads the result back as a decimal string.
 *
 * Limits: a tie (a value exactly half a step between two grid points, End on a max half a step off
 * the grid) may land either side.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { effectScope, ref, shallowRef } from 'vue'
import { stepFrom } from '../../src/composables/stepMath'
import { useDial } from '../../src/composables/useDial'
import { useKnob } from '../../src/composables/useKnob'
import { useSlider } from '../../src/composables/useSlider'

const KEYS = [
  'ArrowUp',
  'ArrowDown',
  'ArrowRight',
  'ArrowLeft',
  'PageUp',
  'PageDown',
  'Home',
  'End',
] as const
type Key = (typeof KEYS)[number]
type Control = 'slider' | 'range' | 'knob' | 'dial' | 'input number'

/** A decimal: `units` × 10^-`places`. */
interface Dec {
  units: number
  places: number
}
interface History {
  control: Control
  min: Dec
  /** max − min. */
  span: Dec
  step: Dec
  /** Steps from min to the start (Slider, Knob), or a free offset (Dial, InputNumber). */
  start: Dec
  /** The second thumb's steps above the first. */
  gap: number
  thumb: 0 | 1
  bounded: boolean
  keys: Key[]
}

// --- Exact decimals in units of 10^-9. ------------------------------------------------------------

const SCALE = 10n ** 9n
const big = (d: Dec) => BigInt(d.units) * 10n ** BigInt(9 - d.places)
const num = (b: bigint) => {
  const sign = b < 0n ? '-' : ''
  const a = b < 0n ? -b : b
  return Number(`${sign}${a / SCALE}.${String(a % SCALE).padStart(9, '0')}`)
}
// Nearest multiple of `step` from `origin`, ties either way.
function snaps(raw: bigint, origin: bigint, step: bigint): bigint[] {
  const off = raw - origin
  const k = off >= 0n ? off / step : -((-off + step - 1n) / step)
  const lo = origin + k * step
  const hi = lo + step
  const dl = raw - lo
  const dh = hi - raw
  return dl < dh ? [lo] : dh < dl ? [hi] : [lo, hi]
}

interface Plan {
  history: History
  min: bigint
  max: bigint
  step: bigint
  start: bigint[]
}
function resolve(h: History): Plan {
  const min = big(h.min)
  const step = big(h.step)
  let max = min + big(h.span)
  const grid = h.control === 'slider' || h.control === 'range' || h.control === 'knob'
  if (grid && max - min < step) max = min + step
  const first = grid
    ? min + (((BigInt(h.start.units) * step) % (max - min + 1n)) / step) * step
    : min + big(h.start)
  const startOk = h.bounded ? (first > max ? max : first) : first
  const second = startOk + BigInt(h.gap) * step > max ? max : startOk + BigInt(h.gap) * step
  return {
    history: h,
    min,
    max,
    step,
    start: h.control === 'range' ? [startOk, second] : [startOk],
  }
}

// --- The model. -----------------------------------------------------------------------------------

function model(plan: Plan): { values: number[][][] } {
  const { history: h, min, max, step } = plan
  const bounded = h.control !== 'dial' || h.bounded
  const clamp = (b: bigint) => (bounded ? (b < min ? min : b > max ? max : b) : b)
  let states: bigint[][] = [plan.start]
  const out: number[][][] = []
  for (const key of h.keys) {
    const next: bigint[][] = []
    for (const s of states) {
      const v = s[h.thumb === 1 && h.control === 'range' ? 1 : 0]!
      const delta = {
        ArrowUp: 1n,
        ArrowRight: 1n,
        ArrowDown: -1n,
        ArrowLeft: -1n,
        PageUp: 10n,
        PageDown: -10n,
      }[key as string]
      let targets: bigint[]
      if (h.control === 'dial' || h.control === 'input number') {
        if (delta !== undefined) targets = [v + delta * step]
        else if (!bounded) targets = [v]
        else targets = [key === 'Home' ? min : max]
        targets = targets.map(clamp)
      } else {
        const raw = delta !== undefined ? v + delta * step : key === 'Home' ? min : max
        targets = snaps(raw, min, step).map(clamp)
      }
      for (const t of targets) {
        if (h.control !== 'range') next.push([t])
        else if (h.thumb === 0) next.push([t > s[1]! ? s[1]! : t, s[1]!])
        else next.push([s[0]!, t < s[0]! ? s[0]! : t])
      }
    }
    states = next
    out.push(states.map((s) => s.map(num)))
  }
  return { values: out }
}

// --- The driver. ----------------------------------------------------------------------------------

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const { history: h } = plan
  const [min, max, step] = [num(plan.min), num(plan.max), num(plan.step)]
  const event = (key: string) =>
    ({ key, preventDefault() {}, currentTarget: null }) as unknown as KeyboardEvent
  const scope = effectScope()
  scope.run(() => {
    const seen: number[][] = []
    if (h.control === 'input number') {
      // InputNumber's keys: stepFrom then its min/max clamp; Home and End set min and max.
      let v = num(plan.start[0]!)
      for (const key of h.keys) {
        const delta = {
          ArrowUp: 1,
          ArrowRight: 1,
          ArrowDown: -1,
          ArrowLeft: -1,
          PageUp: 10,
          PageDown: -10,
        }[key as string]
        if (delta !== undefined) v = Math.min(max, Math.max(min, stepFrom(v, delta, step)))
        else v = key === 'Home' ? min : max
        seen.push([v])
      }
    } else if (h.control === 'dial') {
      const model = ref(num(plan.start[0]!))
      const bounds = h.bounded ? { min, max } : {}
      const dial = useDial(model, { dialEl: shallowRef(null), step, ...bounds })
      for (const key of h.keys) {
        dial.onDialKeydown(event(key))
        seen.push([model.value])
      }
    } else if (h.control === 'knob') {
      const model = ref(num(plan.start[0]!))
      const knob = useKnob(model, { dialEl: shallowRef(null), min, max, step })
      for (const key of h.keys) {
        knob.onDialKeydown(event(key))
        seen.push([model.value])
      }
    } else {
      const model = ref<number | [number, number]>(
        h.control === 'range' ? [num(plan.start[0]!), num(plan.start[1]!)] : num(plan.start[0]!),
      )
      const slider = useSlider(model, {
        trackEl: shallowRef(null),
        min,
        max,
        step,
        orientation: 'vertical',
      })
      const thumb = h.control === 'range' ? h.thumb : 0
      for (const key of h.keys) {
        slider.onThumbKeydown(thumb, event(key))
        seen.push(Array.isArray(model.value) ? [...model.value] : [model.value])
      }
    }
    observe('values', seen)
  })
  scope.stop()
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. -----------------------------------------------------------------------------------

const dec = (maxUnits: number, minUnits = -maxUnits) =>
  fc.record({
    units: fc.integer({ min: minUnits, max: maxUnits }),
    places: fc.integer({ min: 0, max: 3 }),
  })
const arbitrary: fc.Arbitrary<History> = fc.record({
  control: fc.constantFrom<Control>('slider', 'range', 'knob', 'dial', 'input number'),
  min: dec(2000),
  span: dec(5000, 1),
  step: fc.oneof(
    dec(50, 1),
    fc.record({ units: fc.integer({ min: 1, max: 9 }), places: fc.constant(7) }),
  ),
  start: dec(400, 0),
  gap: fc.integer({ min: 0, max: 20 }),
  thumb: fc.constantFrom<0 | 1>(0, 1),
  bounded: fc.boolean(),
  keys: fc.array(fc.constantFrom(...KEYS), { minLength: 1, maxLength: 6 }),
})
const d = (units: number, places = 0): Dec => ({ units, places })
const make = (over: Partial<History>): History => ({
  control: 'slider',
  min: d(0),
  span: d(100),
  step: d(1),
  start: d(0),
  gap: 0,
  thumb: 0,
  bounded: true,
  keys: ['ArrowUp'],
  ...over,
})
const constructed = [
  {
    name: 'slider, min 0.25 step 0.5',
    enters: ['decimal origin'],
    build: () => make({ min: d(25, 2), span: d(5), step: d(5, 1), keys: ['ArrowUp', 'ArrowUp'] }),
  },
  {
    name: 'knob, min 0.25 step 0.5',
    enters: ['decimal origin'],
    build: () =>
      make({ control: 'knob', min: d(25, 2), span: d(5), step: d(5, 1), keys: ['PageUp', 'Home'] }),
  },
  {
    name: 'range, thumbs meet',
    enters: [],
    build: () => make({ control: 'range', gap: 2, keys: ['ArrowUp', 'ArrowUp', 'ArrowUp'] }),
  },
  {
    name: 'dial, Home on min 0.25 step 0.1',
    enters: ['decimal origin'],
    build: () =>
      make({
        control: 'dial',
        min: d(25, 2),
        span: d(72, 2),
        step: d(1, 1),
        start: d(3, 1),
        keys: ['Home', 'ArrowUp', 'End'],
      }),
  },
  {
    name: 'slider, step 1e-7',
    enters: ['tiny step'],
    build: () => make({ step: d(1, 7), span: d(1, 3), keys: ['ArrowUp', 'PageUp'] }),
  },
  {
    name: 'input number, 0.25 + 0.1',
    enters: ['decimal origin'],
    build: () =>
      make({
        control: 'input number',
        start: d(25, 2),
        step: d(1, 1),
        keys: ['ArrowUp', 'ArrowUp'],
      }),
  },
]
const reached = (plan: Plan) => [
  ...(plan.history.min.places > plan.history.step.places ||
  plan.history.start.places > plan.history.step.places
    ? ['decimal origin']
    : []),
  ...(plan.history.step.places === 7 ? ['tiny step'] : []),
]

oracleProperty({
  id: 'num-step-lands-exactly',
  law: {
    statement:
      'Arrow keys move one step, Page keys ten, Home and End go to min and max; Slider and Knob land on min + k·step (or max), Dial and InputNumber add whole steps to their value, a range never crosses, nothing leaves [min, max], and each value is the double nearest its exact decimal.',
    authority:
      'WAI-ARIA APG slider pattern (Arrow one step, Page Up/Down a larger step, Home/End min/max); useSlider/useKnob clampToStep "Fix float drift (0.1 + 0.2)"; InputNumber `step`: "Amount the steppers and the arrow keys add or remove"; `min`/`max`: "clamp the value to it".',
    limits: 'Ties exactly half a step between grid points may land either side.',
  },
  owns: [
    'src/composables/stepMath.ts#decimalsOf',
    'src/composables/stepMath.ts#snapToStep',
    'src/composables/stepMath.ts#stepFrom',
    'src/composables/useSlider.ts#useSlider',
    'src/composables/useKnob.ts#useKnob',
    'src/composables/useDial.ts#useDial',
  ],
  histories: {
    arbitrary,
    states: ['decimal origin', 'tiny step'],
    runs: 600,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) => {
    const got = seen(obs, 'values') as number[][]
    for (let i = 0; i < expected.values.length; i++) {
      const allowed = expected.values[i]!
      if (
        !allowed.some(
          (a) =>
            a.length === got[i]?.length && a.every((v, j) => Object.is(v + 0, got[i]![j]! + 0)),
        )
      )
        return differs('values', 'lands on the step', got[i], allowed[0]) ?? pass
    }
    return pass
  },
  calibrations: [
    {
      name: 'rounded to the step only',
      law: 'lands on the step',
      history: { constructed: 'slider, min 0.25 step 0.5' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'values' ? { ...o, value: [[0.8], [1.3]] } : o)),
    },
  ],
})
