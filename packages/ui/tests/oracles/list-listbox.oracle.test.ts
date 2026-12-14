/**
 * This oracle owns `useListbox`'s keyboard promise, checked on the active option, its id, the
 * options chosen, the keys whose browser default is stopped, and the scroll requests after each
 * key, which Select and Combobox show as `aria-activedescendant` and the model. It owns
 * `src/composables/useListbox.ts#useListbox`.
 *
 * ```ts
 * // Apple, Banana (disabled), Éclair; nothing active
 * onKeydown('ArrowDown') // → active 0, activeId 'list-opt-0'
 * onKeydown('ArrowDown') // → active 2: the disabled option is passed over
 * onKeydown('e') // → active 2: É is an e, as the list's own search reads it
 * onKeydown('Enter') // → Éclair chosen
 * ```
 *
 * A letter with a diacritic is where it goes wrong. Typing "e" reached "Eagle" but not "Éclair",
 * though searching the same list for "e" finds both and Tree's typeahead reaches both.
 *
 * For every list of up to eight options, some disabled, and every run of keys, hovers, pauses and
 * a list that shrinks: ↓ and ↑ move to the next or previous enabled option, wrapping, from the
 * first or last when none is active (or the active one is gone); Home and End move to the first and
 * last enabled option; Enter chooses the active enabled option; a printable key without Ctrl, Alt
 * or ⌘ adds to what's been typed since a 500 ms pause after the last one and moves to the next
 * enabled option whose label starts with it, read as the list's search reads letters, starting
 * after the active option for one character and at it for more; arrows, Home, End and Enter stop
 * the browser's default, a typed letter only when it moves; hovering makes an option active without
 * asking to scroll; a key that moves asks to scroll to the option before it's active; the id is the
 * active option's, none when there's no active option; no timer is left behind once it's disposed.
 *
 * The model keeps the active index, the typed text and the clock itself, and compares letters with
 * the platform's root collator; it shares no code with production.
 *
 * Limits: labels from a fixed set without ligatures (ß, æ: the collator can't split them for a
 * prefix); hovers only land on enabled options, as the list body sends them.
 */
import fc from 'fast-check'
import { effectScope, shallowRef } from 'vue'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { useListbox } from '../../src/composables/useListbox'

const WORDS = [
  'Apple',
  'Avocado',
  'Éclair',
  'Eagle',
  'Øresund',
  'Oslo',
  'Łódź',
  'Lima',
  '  Agave',
  'Ångström',
] as const
const KEYS = [
  'ArrowDown',
  'ArrowUp',
  'Home',
  'End',
  'Enter',
  'a',
  'e',
  'o',
  'l',
  'v',
  'g',
  'x',
  'E',
  'ctrl+a',
  'alt+e',
  'meta+o',
  'Tab',
  'pause',
  'beat',
  'hover',
  'shrink',
] as const
type Key = (typeof KEYS)[number]

interface History {
  labels: number[]
  disabled: boolean[]
  start: number
  keys: Key[]
  hovers: number[]
}
interface Plan {
  labels: string[]
  disabled: boolean[]
  start: number
  keys: Key[]
  hovers: number[]
}

function resolve(h: History): Plan {
  const labels = h.labels.map((i) => WORDS[i]!)
  const disabled = labels.map((_, i) => h.disabled[i] ?? false)
  // Select starts on the selected option, which may be disabled.
  const start = h.start === 0 ? -1 : (h.start - 1) % labels.length
  return { labels, disabled, start, keys: h.keys, hovers: h.hovers }
}

// --- The model. ---------------------------------------------------------------------------------

const collator = new Intl.Collator('und', { sensitivity: 'base' })
const startsWith = (label: string, typed: string) => {
  const chars = [...label.trim()]
  for (let k = 1; k <= chars.length; k++)
    if (collator.compare(chars.slice(0, k).join(''), typed) === 0) return true
  return false
}

interface Step {
  active: number
  id: string | null
  chosen: number | null
  prevented: boolean
  scrolled: number[]
}
function model(plan: Plan): { steps: Step[]; ids: string[]; leftover: number } {
  let labels = plan.labels
  let disabled = plan.disabled
  let active = plan.start
  let typed = ''
  let clock = 0
  let resetAt = Infinity
  let hover = 0
  const steps: Step[] = []
  for (const key of plan.keys) {
    const n = labels.length
    const enabled = labels.flatMap((_, i) => (disabled[i] ? [] : [i]))
    let chosen: number | null = null
    let prevented = false
    const scrolled: number[] = []
    const go = (i: number) => {
      if (i !== active) scrolled.push(i)
      active = i
    }
    const tick = (ms: number) => {
      clock += ms
      if (clock >= resetAt) {
        typed = ''
        resetAt = Infinity
      }
    }
    const valid = active >= 0 && active < n
    // APG: from any active option, disabled or not, to its neighbour.
    const from = valid
    if (key === 'pause') tick(600)
    else if (key === 'beat') tick(100)
    else if (key === 'shrink') {
      labels = labels.slice(0, Math.max(1, n - 2))
      disabled = disabled.slice(0, labels.length)
    } else if (key === 'hover') {
      const i = enabled.length
        ? enabled[plan.hovers[hover++ % Math.max(1, plan.hovers.length)]! % enabled.length]!
        : -1
      if (i >= 0) active = i
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      prevented = true
      if (enabled.length) {
        const d = key === 'ArrowDown' ? 1 : -1
        let i = from ? active : d > 0 ? -1 : n
        do i = (i + d + n) % n
        while (disabled[i])
        go(i)
      }
    } else if (key === 'Home' || key === 'End') {
      prevented = true
      if (enabled.length) go(key === 'Home' ? enabled[0]! : enabled.at(-1)!)
    } else if (key === 'Enter') {
      prevented = true
      if (valid && !disabled[active]) chosen = active
    } else if (key.length === 1) {
      typed += key
      resetAt = clock + 500
      const at = enabled.indexOf(active)
      const from = at === -1 ? 0 : typed.length > 1 ? at : at + 1
      const order = [...enabled.slice(from), ...enabled.slice(0, from)]
      const match = order.find((i) => startsWith(labels[i]!, typed))
      if (match !== undefined) {
        prevented = true
        go(match)
      }
    }
    // Modifier chords and Tab do nothing.
    const shown = active >= 0 && active < labels.length ? `list-opt-${active}` : null
    steps.push({ active, id: shown, chosen, prevented, scrolled })
  }
  return { steps, ids: plan.labels.map((_, i) => `list-opt-${i}`), leftover: 0 }
}

// --- The driver. --------------------------------------------------------------------------------

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  // A controlled clock for the typeahead's reset timer.
  let now = 0
  let timers: { at: number; run: () => void; id: number }[] = []
  let nextId = 1
  const realSet = globalThis.setTimeout
  const realClear = globalThis.clearTimeout
  globalThis.setTimeout = ((run: () => void, ms: number) => {
    const id = nextId++
    timers.push({ at: now + ms, run, id })
    return id
  }) as unknown as typeof setTimeout
  globalThis.clearTimeout = ((id: number) => {
    timers = timers.filter((t) => t.id !== id)
  }) as typeof clearTimeout
  const advance = (ms: number) => {
    now += ms
    for (const t of timers.filter((t) => t.at <= now)) t.run()
    timers = timers.filter((t) => t.at > now)
  }
  const scope = effectScope()
  try {
    const items = shallowRef(plan.labels.map((label, i) => ({ label, disabled: plan.disabled[i] })))
    let chosen: number | null = null
    let scrolled: number[] = []
    let hover = 0
    type Item = { label: string; disabled?: boolean }
    const listbox: ReturnType<typeof useListbox<Item>> = scope.run(() =>
      useListbox({
        items: () => items.value,
        getLabel: (item) => item.label,
        // Left out when nothing is disabled, as a plain list does.
        isDisabled: plan.disabled.some(Boolean) ? (item) => item.disabled ?? false : undefined,
        onSelect: (_item, index) => (chosen = index),
        // Asked before the active option changes, so it records the one it's leaving too.
        onActiveChange: (index) => scrolled.push(listbox ? index : -99),
        listboxId: 'list',
      }),
    )!
    if (plan.start >= 0) listbox.setActive(plan.start)
    const steps: unknown[] = []
    for (const key of plan.keys) {
      chosen = null
      scrolled = []
      let prevented = false
      const before = listbox.activeIndex.value
      try {
        if (key === 'pause') advance(600)
        else if (key === 'beat') advance(100)
        else if (key === 'shrink') {
          const kept = Math.max(1, items.value.length - 2)
          items.value = items.value.slice(0, kept)
        } else if (key === 'hover') {
          const enabled = items.value.flatMap((item, i) => (item.disabled ? [] : [i]))
          if (enabled.length)
            listbox.point(
              enabled[plan.hovers[hover++ % Math.max(1, plan.hovers.length)]! % enabled.length]!,
            )
          else hover++
        } else {
          const [mod, name] = key.includes('+') ? key.split('+') : ['', key]
          listbox.onKeydown({
            key: name,
            ctrlKey: mod === 'ctrl',
            metaKey: mod === 'meta',
            altKey: mod === 'alt',
            preventDefault() {
              prevented = true
            },
          } as KeyboardEvent)
        }
        // A scroll request must come while the old option is still active.
        if (
          scrolled.length &&
          listbox.activeIndex.value === before &&
          scrolled.some((i) => i !== before)
        )
          scrolled.push(-1)
        steps.push({
          active: listbox.activeIndex.value,
          id: listbox.activeId.value ?? null,
          chosen,
          prevented,
          scrolled,
        })
      } catch (error) {
        steps.push({ threw: String(error) })
      }
    }
    observe('steps', steps)
    observe(
      'ids',
      plan.labels.map((_, i) => listbox.optionId(i)),
    )
    scope.stop()
    observe('leftover', timers.length)
  } catch (error) {
    observe('steps', { threw: String(error) })
  } finally {
    scope.stop()
    globalThis.setTimeout = realSet
    globalThis.clearTimeout = realClear
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ---------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  labels: fc.array(fc.integer({ min: 0, max: WORDS.length - 1 }), { minLength: 1, maxLength: 8 }),
  disabled: fc.array(fc.boolean(), { minLength: 8, maxLength: 8 }),
  start: fc.nat({ max: 7 }),
  keys: fc.array(fc.constantFrom(...KEYS), { minLength: 1, maxLength: 12 }),
  hovers: fc.array(fc.nat({ max: 7 }), { minLength: 1, maxLength: 3 }),
})
const w = (word: (typeof WORDS)[number]) => WORDS.indexOf(word)
const off = [false, false, false, false, false, false, false, false]
const constructed = [
  {
    name: 'e reaches Éclair',
    enters: ['diacritic'],
    build: (): History => ({
      labels: [w('Apple'), w('Éclair')],
      disabled: off,
      start: 0,
      keys: ['e'],
      hovers: [0],
    }),
  },
  {
    name: 'past a disabled option',
    enters: ['disabled'],
    build: (): History => ({
      labels: [w('Apple'), w('Oslo'), w('Lima')],
      disabled: [false, true, false, false, false, false, false, false],
      start: 0,
      keys: ['ArrowDown', 'ArrowDown', 'Enter'],
      hovers: [0],
    }),
  },
  {
    name: 'two letters, then a pause',
    enters: ['refined', 'reset'],
    build: (): History => ({
      labels: [w('Apple'), w('Avocado'), w('  Agave')],
      disabled: off,
      start: 0,
      keys: ['a', 'v', 'pause', 'a'],
      hovers: [0],
    }),
  },
  {
    name: 'the pause counts from the last letter',
    enters: ['refined', 'spaced letters'],
    build: (): History => ({
      labels: [w('Apple'), w('Avocado'), w('  Agave')],
      disabled: off,
      start: 0,
      keys: ['a', 'beat', 'beat', 'beat', 'beat', 'g', 'beat', 'beat', 'a'],
      hovers: [0],
    }),
  },
  {
    name: 'from a disabled selected option',
    enters: ['disabled active'],
    build: (): History => ({
      labels: [w('Apple'), w('Oslo'), w('Lima'), w('Eagle')],
      disabled: [false, false, true, false, false, false, false, false],
      // Lima, which is disabled.
      start: 3,
      keys: ['Enter', 'ArrowDown'],
      hovers: [0],
    }),
  },
  {
    name: 'every option disabled',
    enters: ['all disabled'],
    build: (): History => ({
      labels: [w('Apple'), w('Oslo')],
      disabled: [true, true, false, false, false, false, false, false],
      start: 0,
      keys: ['ArrowDown', 'Home', 'Enter', 'a'],
      hovers: [0],
    }),
  },
  {
    name: 'the active option shrinks away',
    enters: ['gone'],
    build: (): History => ({
      labels: [w('Apple'), w('Oslo'), w('Lima'), w('Eagle')],
      disabled: off,
      start: 3,
      keys: ['shrink', 'Enter', 'ArrowDown'],
      hovers: [0],
    }),
  },
  {
    name: 'hover, then a chord and Tab',
    enters: ['hover', 'chord'],
    build: (): History => ({
      labels: [w('Apple'), w('Oslo')],
      disabled: off,
      start: 0,
      keys: ['hover', 'ctrl+a', 'Tab', 'ArrowDown'],
      hovers: [1],
    }),
  },
]
const histories = {
  arbitrary,
  states: [
    'diacritic',
    'disabled',
    'disabled active',
    'refined',
    'reset',
    'spaced letters',
    'all disabled',
    'gone',
    'hover',
    'chord',
  ],
  runs: 400,
  fixedSeeds: [20261204],
  constructed,
}
function reached(plan: Plan) {
  const letters = plan.keys.filter((k) => k.length === 1)
  const typedRun = plan.keys.some((k, i) => k.length === 1 && plan.keys[i + 1]?.length === 1)
  const spaced = plan.keys.some(
    (k, i) =>
      k.length === 1 &&
      plan.keys.slice(i + 1, i + 6).join() === 'beat,beat,beat,beat,' + (plan.keys[i + 5] ?? ''),
  )
  return [
    ...(letters.length && plan.labels.some((l) => /^\s*[ÉØŁÅ]/.test(l)) ? ['diacritic'] : []),
    ...(plan.disabled.some(Boolean) && plan.keys.some((k) => k.startsWith('Arrow'))
      ? ['disabled']
      : []),
    ...(plan.start >= 0 && plan.disabled[plan.start] ? ['disabled active'] : []),
    ...(typedRun || spaced ? ['refined'] : []),
    ...(plan.keys.includes('pause') && letters.length ? ['reset'] : []),
    ...(spaced && plan.keys.filter((k) => k.length === 1).length > 2 ? ['spaced letters'] : []),
    ...(plan.disabled.every(Boolean) && plan.keys.some((k) => k !== 'pause' && k !== 'beat')
      ? ['all disabled']
      : []),
    ...(plan.keys.includes('shrink') && plan.start >= Math.max(1, plan.labels.length - 2)
      ? ['gone']
      : []),
    ...(plan.keys.includes('hover') ? ['hover'] : []),
    ...(plan.keys.some((k) => k.includes('+') || k === 'Tab') ? ['chord'] : []),
  ]
}

// --- The law. -----------------------------------------------------------------------------------

oracleProperty({
  id: 'listbox-keyboard',
  law: {
    statement:
      'For every list of up to eight options and every run of keys, hovers, pauses and shrinks: arrows move to the next or previous enabled option, wrapping, from the first or last when none is active; Home and End to the first and last enabled; Enter chooses the active enabled option; letters without Ctrl, Alt or ⌘, reset 500 ms after the last one, move to the next enabled option whose label starts with them, read as the list’s search reads letters; those keys stop the browser default (a letter only when it moves); a move asks to scroll first, a hover doesn’t; the id is the active option’s; no timer outlives it.',
    authority:
      'WAI-ARIA APG listbox keyboard interaction (arrows, Home/End, type-ahead "next item with a name that starts with the string of characters typed"); useListbox.ts JSDoc (activeIndex -1 = none; onActiveChange "Called BEFORE activeIndex itself flips"; point "without scrolling the list"); normalizeText.ts, which the list’s search and Tree’s typeahead use.',
    limits: 'Labels without ligatures; hovers land on enabled options.',
  },
  owns: ['src/composables/useListbox.ts#useListbox'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('steps', 'keyboard', seen(obs, 'steps'), expected.steps) ??
    differs('ids', 'keyboard', seen(obs, 'ids'), expected.ids) ??
    differs('leftover', 'keyboard', seen(obs, 'leftover'), expected.leftover) ??
    pass,
  calibrations: [
    {
      name: 'an id for an option that is gone',
      law: 'keyboard',
      history: { constructed: 'the active option shrinks away' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'steps'
            ? {
                ...o,
                value: (o.value as { id: unknown }[]).map((s) => ({ ...s, id: 'list-opt-3' })),
              }
            : o,
        ),
    },
    {
      name: 'e stops short of Éclair',
      law: 'keyboard',
      history: { constructed: 'e reaches Éclair' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'steps'
            ? {
                ...o,
                value: [
                  { active: 0, id: 'list-opt-0', chosen: null, prevented: false, scrolled: [] },
                ],
              }
            : o,
        ),
    },
  ],
})
