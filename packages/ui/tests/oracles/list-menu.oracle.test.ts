/**
 * This oracle owns `useMenu`'s keyboard promise, checked on the item that has focus, the one Tab
 * stop, the item activated and the keys whose browser default is stopped, after each key or click,
 * which Menu, MenuList, ContextMenu and SplitButton
 * build on. It owns `src/composables/useMenu.ts#useMenu`.
 *
 * ```ts
 * // Copy, Paste (disabled), Éditer; focus on Copy
 * onKeydown('ArrowDown') // → Éditer focused, the only tabindex 0
 * onKeydown('e') // → Éditer: É is an e, as vael-ui's searches read it
 * onKeydown('Enter') // → onSelect(Éditer)
 * ```
 *
 * A letter with a diacritic is where it goes wrong: "e" passed over "Éditer" to reach "Export".
 *
 * For every menu of up to eight items, some disabled (by `disabled` or `aria-disabled`), some
 * opening a submenu, some with only an aria-label, left to right or right to left, with or without
 * a collapse handler and roving tabindex, attached or not, and every run of keys, clicks and pauses:
 * ↓ and ↑ move focus to the next or previous enabled item, wrapping, from the first or last when
 * focus is outside; Home and End to the first and last enabled; Enter and Space activate the
 * focused item, opening its submenu when it has one; → (← right to left) opens the focused item's
 * submenu; ← (→ right to left) collapses when there's a handler; a printable key without Ctrl, Alt
 * or ⌘ adds to what's been typed since a 500 ms pause and moves to the next enabled item whose text
 * (or aria-label) starts with it, read as vael-ui's searches read letters; a click on an enabled
 * item activates it, anywhere else does nothing; those keys stop the browser's default only when
 * they act; `focusFirst` focuses the first enabled item; the focused item is the only Tab stop, or
 * every item stays one with roving off; a menu not in the page ignores it all; no timer outlives it.
 *
 * The model keeps the focused index, the typed text and the clock, and compares letters with the
 * platform's root collator; it shares no code with production. Items are stand-in elements in
 * node: attributes, text, tabIndex, focus and a click that bubbles to the list.
 *
 * Limits: labels without ligatures; the page's direction is stubbed, not laid out.
 */
import fc from 'fast-check'
import { effectScope, shallowRef } from 'vue'
import { differs, oracleProperty, pass } from '@tanstack/oracles'

const WORDS = [
  'Copy',
  'Cut',
  'Éditer',
  'Export',
  'Øresund',
  'Open',
  'Łącze',
  'Link',
  '  Archive',
  'Ångström',
] as const
const KEYS = [
  'ArrowDown',
  'ArrowUp',
  'Home',
  'End',
  'Enter',
  ' ',
  'ArrowLeft',
  'ArrowRight',
  'c',
  'e',
  'o',
  'l',
  'x',
  'p',
  'E',
  'ctrl+c',
  'alt+e',
  'meta+o',
  'pause',
  'beat',
  'click',
  'click list',
  'click text',
  'click outer',
] as const
type Key = (typeof KEYS)[number]

interface History {
  labels: number[]
  disabled: boolean[]
  submenu: boolean[]
  iconOnly: boolean[]
  disabledAttr: boolean[]
  start: number
  keys: Key[]
  clicks: number[]
  rtl: boolean
  collapse: boolean
  roving: boolean
  focusFirst: boolean
  detached: boolean
  outside: boolean
}
interface Plan {
  labels: string[]
  disabled: boolean[]
  submenu: boolean[]
  iconOnly: boolean[]
  disabledAttr: boolean[]
  start: number
  keys: Key[]
  clicks: number[]
  rtl: boolean
  collapse: boolean
  roving: boolean
  focusFirst: boolean
  detached: boolean
  outside: boolean
}

function resolve(h: History): Plan {
  const labels = h.labels.map((i) => WORDS[i]!)
  const pick = (flags: boolean[]) => labels.map((_, i) => flags[i] ?? false)
  const disabled = pick(h.disabled)
  const enabled = labels.flatMap((_, i) => (disabled[i] ? [] : [i]))
  const start = h.start === 0 || !enabled.length ? -1 : enabled[h.start % enabled.length]!
  return {
    ...h,
    labels,
    disabled,
    submenu: pick(h.submenu),
    iconOnly: pick(h.iconOnly),
    disabledAttr: pick(h.disabledAttr),
    start: h.detached ? -1 : start,
  }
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
  focused: number
  stop: number[]
  activated: string | null
  prevented: boolean
}
function model(plan: Plan): { steps: Step[]; leftover: number } {
  const all = plan.labels.map((_, i) => i)
  // A menu not in the page has no items to reach.
  const enabled = plan.detached ? [] : plan.labels.flatMap((_, i) => (plan.disabled[i] ? [] : [i]))
  let focused = plan.focusFirst && plan.start < 0 ? (enabled[0] ?? -1) : plan.start
  let stop = enabled.length ? (focused >= 0 ? focused : enabled[0]!) : -1
  let typed = ''
  let clock = 0
  let lastChar = -Infinity
  const steps: Step[] = []
  let click = 0
  const move = (i: number) => {
    focused = i
    stop = i
  }
  const activate = (i: number) =>
    plan.disabled[i] ? null : `${plan.submenu[i] ? 'expand' : 'select'} ${i}`
  const inline = (key: string) =>
    plan.rtl ? (key === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft') : key
  for (const key of plan.keys) {
    let activated: string | null = null
    let prevented = false
    if (key === 'pause') clock += 600
    else if (key === 'beat') clock += 100
    else if (key === 'click') {
      const i = plan.clicks[click++ % plan.clicks.length]! % plan.labels.length
      if (!plan.detached) activated = activate(i)
    } else if (key === 'click list' || key === 'click text' || key === 'click outer') {
      // Nothing to activate.
    } else if (!enabled.length) {
      // An empty menu ignores every key.
    } else if (key.includes('+')) {
      // A chord isn't typeahead.
    } else if (key === 'ArrowRight' || key === 'ArrowLeft') {
      if (inline(key) === 'ArrowRight') {
        if (focused >= 0 && plan.submenu[focused]) {
          prevented = true
          activated = activate(focused)
        }
      } else if (plan.collapse) {
        prevented = true
        activated = 'collapse'
      }
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      prevented = true
      const d = key === 'ArrowDown' ? 1 : -1
      const at = enabled.indexOf(focused)
      const from = at === -1 ? (d > 0 ? -1 : 0) : at
      move(enabled[(((from + d) % enabled.length) + enabled.length) % enabled.length]!)
    } else if (key === 'Home' || key === 'End') {
      prevented = true
      move(key === 'Home' ? enabled[0]! : enabled.at(-1)!)
    } else if (key === 'Enter' || key === ' ') {
      if (focused >= 0 && !plan.disabled[focused]) {
        prevented = true
        activated = activate(focused)
      }
    } else {
      if (clock - lastChar >= 500) typed = ''
      lastChar = clock
      typed += key
      const at = enabled.indexOf(focused)
      const from = at === -1 ? 0 : typed.length > 1 ? at : at + 1
      const order = [...enabled.slice(from), ...enabled.slice(0, from)]
      const match = order.find((i) => startsWith(plan.labels[i]!, typed))
      if (match !== undefined) {
        prevented = true
        move(match)
      }
    }
    // Roving off, or no list, leaves every tabindex alone.
    const untouched = !plan.roving || plan.detached
    steps.push({ focused, stop: untouched ? all : stop >= 0 ? [stop] : [], activated, prevented })
  }
  return { steps, leftover: 0 }
}

// --- The driver: stand-in elements in node. ----------------------------------------------------

class FakeElement {
  tabIndex = -1
  textContent = ''
  attrs = new Map<string, string>()
  list: FakeList | null = null
  hasAttribute(name: string) {
    return this.attrs.has(name)
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value)
  }
  focus() {
    ;(globalThis as { document?: { activeElement: unknown } }).document!.activeElement = this
  }
  closest(): FakeElement | null {
    return this
  }
  click() {
    this.list?.dispatch('click', { target: this })
  }
}
class FakeList extends FakeElement {
  items: FakeElement[] = []
  override closest() {
    return null
  }
  listeners = new Map<string, ((event: unknown) => void)[]>()
  querySelectorAll() {
    return this.items
  }
  contains(el: unknown) {
    return this.items.includes(el as FakeElement)
  }
  addEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn])
  }
  removeEventListener(type: string, fn: (event: unknown) => void) {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((f) => f !== fn),
    )
  }
  dispatch(type: string, event: unknown) {
    for (const fn of this.listeners.get(type) ?? []) fn(event)
  }
}

const attempt = (run: () => void) => {
  try {
    run()
  } catch {
    // The steps that follow show what a failed setup left.
  }
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const g = globalThis as Record<string, unknown>
  const saved = {
    HTMLElement: g.HTMLElement,
    Element: g.Element,
    document: g.document,
    window: g.window,
    setTimeout: g.setTimeout,
    clearTimeout: g.clearTimeout,
    getComputedStyle: g.getComputedStyle,
  }
  g.HTMLElement = FakeElement
  g.Element = FakeElement
  g.document = { activeElement: null }
  // Listeners are skipped where there's no window (a server render).
  g.window = g
  g.getComputedStyle = () => ({ direction: plan.rtl ? 'rtl' : 'ltr' })
  let now = 0
  let timers: { at: number; run: () => void; id: number }[] = []
  let nextId = 1
  g.setTimeout = (run: () => void, ms: number) => {
    const id = nextId++
    timers.push({ at: now + ms, run, id })
    return id
  }
  g.clearTimeout = (id: number) => {
    timers = timers.filter((t) => t.id !== id)
  }
  const advance = (ms: number) => {
    now += ms
    for (const t of timers.filter((t) => t.at <= now)) t.run()
    timers = timers.filter((t) => t.at > now)
  }
  const scope = effectScope()
  try {
    // Loaded with the stand-ins in place, as the module reads them.
    const { useMenu } = await import('../../src/composables/useMenu')
    const list = new FakeList()
    list.items = plan.labels.map((label, i) => {
      const el = new FakeElement()
      el.list = list
      el.setAttribute('role', 'menuitem')
      // Every item a Tab stop until roving says otherwise.
      el.tabIndex = 0
      if (plan.iconOnly[i]) el.setAttribute('aria-label', label)
      else el.textContent = label
      if (plan.disabled[i]) {
        if (plan.disabledAttr[i]) el.setAttribute('disabled', '')
        else el.setAttribute('aria-disabled', 'true')
      }
      if (plan.submenu[i]) el.setAttribute('aria-haspopup', 'menu')
      return el
    })
    let activated: string | null = null
    const outer = new FakeElement()
    outer.setAttribute('role', 'menuitem')
    // Focus on something outside the menu, a trigger say.
    if (plan.outside) (g.document as { activeElement: unknown }).activeElement = new FakeElement()
    const listEl = shallowRef((plan.detached ? null : list) as unknown as HTMLElement | null)
    const menu = scope.run(() =>
      useMenu({
        listEl,
        onSelect: (el) =>
          (activated = `select ${list.items.indexOf(el as unknown as FakeElement)}`),
        onExpand: (el) =>
          (activated = `expand ${list.items.indexOf(el as unknown as FakeElement)}`),
        onCollapse: plan.collapse ? () => (activated = 'collapse') : undefined,
        roving: plan.roving ? undefined : false,
      }),
    )!
    // Vue's watcher attaches the click listener on the next tick.
    await Promise.resolve()
    attempt(() => {
      if (plan.focusFirst && plan.start < 0) menu.focusFirst()
      else menu.initRoving()
      if (plan.start >= 0) menu.focusItem(list.items[plan.start] as unknown as HTMLElement)
    })
    const steps: unknown[] = []
    let click = 0
    for (const key of plan.keys) {
      activated = null
      let prevented = false
      try {
        if (key === 'pause') advance(600)
        else if (key === 'beat') advance(100)
        else if (key === 'click')
          list.items[plan.clicks[click++ % plan.clicks.length]! % list.items.length]!.click()
        else if (key === 'click list') list.dispatch('click', { target: list })
        else if (key === 'click text') list.dispatch('click', { target: { nodeType: 3 } })
        // An item of a nested menu that bubbles up but isn't this menu's.
        else if (key === 'click outer') list.dispatch('click', { target: outer })
        else {
          const [mod, name] = key.includes('+') ? key.split('+') : ['', key]
          menu.onKeydown({
            key: name,
            ctrlKey: mod === 'ctrl',
            metaKey: mod === 'meta',
            altKey: mod === 'alt',
            currentTarget: list,
            preventDefault() {
              prevented = true
            },
          } as unknown as KeyboardEvent)
        }
        const active = (g.document as { activeElement: unknown }).activeElement
        steps.push({
          focused: list.items.indexOf(active as FakeElement),
          stop: list.items.flatMap((el, i) => (el.tabIndex === 0 ? [i] : [])),
          activated,
          prevented,
        })
      } catch (error) {
        steps.push({ threw: String(error) })
      }
    }
    observe('steps', steps)
    scope.stop()
    observe('leftover', timers.length)
  } finally {
    scope.stop()
    Object.assign(g, saved)
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ---------------------------------------------------------------------------------

const flags = fc.array(fc.boolean(), { minLength: 8, maxLength: 8 })
const arbitrary: fc.Arbitrary<History> = fc.record({
  labels: fc.array(fc.integer({ min: 0, max: WORDS.length - 1 }), { minLength: 1, maxLength: 8 }),
  disabled: flags,
  submenu: flags,
  iconOnly: flags,
  disabledAttr: flags,
  start: fc.nat({ max: 7 }),
  keys: fc.array(fc.constantFrom(...KEYS), { minLength: 1, maxLength: 10 }),
  clicks: fc.array(fc.nat({ max: 7 }), { minLength: 1, maxLength: 3 }),
  rtl: fc.boolean(),
  collapse: fc.boolean(),
  roving: fc.boolean(),
  focusFirst: fc.boolean(),
  // Detached one time in five.
  detached: fc.constantFrom(false, false, false, false, true),
  outside: fc.boolean(),
})
const plain = {
  disabledAttr: [false, false, false, false, false, false, false, false],
  clicks: [0],
  rtl: false,
  collapse: false,
  roving: true,
  focusFirst: false,
  detached: false,
  outside: false,
}
const w = (word: (typeof WORDS)[number]) => WORDS.indexOf(word)
const off = [false, false, false, false, false, false, false, false]
const constructed = [
  {
    name: 'e reaches Éditer',
    enters: ['diacritic'],
    build: (): History => ({
      labels: [w('Copy'), w('Éditer'), w('Export')],
      disabled: off,
      submenu: off,
      iconOnly: off,
      ...plain,
      // Focus on Copy: enabled[3 % 3].
      start: 3,
      keys: ['e'],
    }),
  },
  {
    name: 'Space opens a submenu past a disabled item',
    enters: ['disabled', 'submenu'],
    build: (): History => ({
      labels: [w('Copy'), w('Cut'), w('Open')],
      disabled: [false, true, false, false, false, false, false, false],
      submenu: [false, false, true, false, false, false, false, false],
      iconOnly: off,
      ...plain,
      start: 1,
      keys: ['ArrowDown', ' '],
    }),
  },
  {
    name: 'an icon-only item by its label',
    enters: ['aria-label'],
    build: (): History => ({
      labels: [w('Copy'), w('Link')],
      disabled: off,
      submenu: off,
      iconOnly: [false, true, false, false, false, false, false, false],
      ...plain,
      start: 1,
      keys: ['l'],
    }),
  },
  {
    name: 'right to left, → collapses and ← opens',
    enters: ['rtl', 'collapse'],
    build: (): History => ({
      labels: [w('Copy'), w('Open')],
      disabled: off,
      submenu: [false, true, false, false, false, false, false, false],
      iconOnly: off,
      ...plain,
      rtl: true,
      collapse: true,
      start: 2,
      keys: ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowLeft'],
    }),
  },
  {
    name: 'clicks on an item, a disabled one, the list and text',
    enters: ['clicks', 'disabled attribute'],
    build: (): History => ({
      labels: [w('Copy'), w('Cut'), w('Open')],
      disabled: [false, true, false, false, false, false, false, false],
      submenu: [false, false, true, false, false, false, false, false],
      iconOnly: off,
      ...plain,
      disabledAttr: [false, true, false, false, false, false, false, false],
      clicks: [0, 1, 2],
      start: 1,
      keys: ['click', 'click', 'click', 'click list', 'click text', 'ArrowDown'],
    }),
  },
  {
    name: 'roving off, focusFirst, a chord',
    enters: ['roving off', 'focusFirst', 'chord'],
    build: (): History => ({
      labels: [w('Cut'), w('Copy')],
      disabled: [true, false, false, false, false, false, false, false],
      submenu: off,
      iconOnly: off,
      ...plain,
      roving: false,
      focusFirst: true,
      start: 0,
      keys: ['ctrl+c', 'End', 'c'],
    }),
  },
  {
    name: 'focus outside the menu',
    enters: ['focus outside'],
    build: (): History => ({
      labels: [w('Copy'), w('Open')],
      disabled: off,
      submenu: [false, true, false, false, false, false, false, false],
      iconOnly: off,
      ...plain,
      outside: true,
      start: 0,
      keys: ['ArrowRight', 'Enter', 'click outer', 'ArrowUp'],
    }),
  },
  {
    name: 'nothing focused',
    enters: ['focus outside'],
    build: (): History => ({
      labels: [w('Open'), w('Copy')],
      disabled: off,
      submenu: [true, false, false, false, false, false, false, false],
      iconOnly: off,
      ...plain,
      start: 0,
      keys: ['ArrowRight', ' ', 'ArrowDown'],
    }),
  },
  {
    name: 'c moves past the focused Copy',
    enters: ['same letter'],
    build: (): History => ({
      labels: [w('Copy'), w('Cut')],
      disabled: off,
      submenu: off,
      iconOnly: off,
      ...plain,
      start: 1,
      keys: ['c', 'c'],
    }),
  },
  {
    name: 'focusFirst with every item disabled',
    enters: ['focusFirst', 'nothing enabled'],
    build: (): History => ({
      labels: [w('Cut'), w('Copy')],
      disabled: [true, true, false, false, false, false, false, false],
      submenu: off,
      iconOnly: off,
      ...plain,
      focusFirst: true,
      start: 0,
      keys: ['ArrowDown'],
    }),
  },
  {
    name: 'a menu not in the page',
    enters: ['detached'],
    build: (): History => ({
      labels: [w('Copy'), w('Open')],
      disabled: off,
      submenu: off,
      iconOnly: off,
      ...plain,
      detached: true,
      start: 1,
      keys: ['ArrowDown', 'c', 'click', 'Enter'],
    }),
  },
]
const histories = {
  arbitrary,
  states: [
    'diacritic',
    'disabled',
    'submenu',
    'aria-label',
    'rtl',
    'collapse',
    'clicks',
    'disabled attribute',
    'roving off',
    'focusFirst',
    'chord',
    'detached',
    'focus outside',
    'same letter',
    'nothing enabled',
  ],
  runs: 300,
  fixedSeeds: [20261204],
  constructed,
}
function reached(plan: Plan) {
  const letters = plan.keys.filter((k) => k.length === 1 && k !== ' ')
  const activates = plan.keys.some((k) => k === 'Enter' || k === ' ')
  return [
    ...(letters.length && plan.labels.some((l) => /^\s*[ÉØŁÅ]/.test(l)) ? ['diacritic'] : []),
    ...(plan.disabled.some(Boolean) && plan.keys.some((k) => k.startsWith('Arrow'))
      ? ['disabled']
      : []),
    ...(activates && plan.submenu.some(Boolean) ? ['submenu'] : []),
    ...(letters.length && plan.iconOnly.some(Boolean) ? ['aria-label'] : []),
    ...(plan.rtl && plan.keys.some((k) => k === 'ArrowLeft' || k === 'ArrowRight') ? ['rtl'] : []),
    ...(plan.collapse && plan.keys.some((k) => k === 'ArrowLeft' || k === 'ArrowRight')
      ? ['collapse']
      : []),
    ...(plan.keys.some((k) => k.startsWith('click')) ? ['clicks'] : []),
    ...(plan.disabled.some((d, i) => d && plan.disabledAttr[i]) ? ['disabled attribute'] : []),
    ...(!plan.roving ? ['roving off'] : []),
    ...(plan.focusFirst && plan.start < 0 ? ['focusFirst'] : []),
    ...(plan.keys.some((k) => k.includes('+')) ? ['chord'] : []),
    ...(plan.detached ? ['detached'] : []),
    ...(plan.disabled.every(Boolean) ? ['nothing enabled'] : []),
    ...(plan.start < 0 && !plan.focusFirst ? ['focus outside'] : []),
    ...(plan.start >= 0 &&
    plan.keys.some((k) => k.length === 1 && startsWith(plan.labels[plan.start]!, k)) &&
    plan.labels.filter((l) => startsWith(l, plan.labels[plan.start]!.trim()[0]!)).length > 1
      ? ['same letter']
      : []),
  ]
}

// --- The law. -----------------------------------------------------------------------------------

oracleProperty({
  id: 'menu-keyboard',
  law: {
    statement:
      'For every menu of up to eight items, either direction, and every run of keys, clicks and pauses: arrows move focus to the next or previous enabled item, wrapping; Home and End to the first and last enabled; Enter and Space activate the focused item, opening its submenu when it has one; the inline-forward arrow opens the focused submenu, the inline-back arrow collapses when there is a handler; typed letters without Ctrl, Alt or ⌘, reset 500 ms after the last, move to the next enabled item whose text or aria-label starts with them, read as vael-ui’s searches read letters; a click activates an enabled item and nothing else; keys stop the default only when they act; the focused item is the only Tab stop (every item with roving off); a detached menu ignores it all; no timer outlives it.',
    authority:
      'WAI-ARIA APG menu keyboard interaction (arrows wrap, Home/End, Enter/Space activate, type-ahead "moves focus to the next item with a label that starts with the typed character"); useMenu.ts JSDoc (roving tabindex and roving: false, onSelect/onExpand/onCollapse, ArrowLeft right to left, focusFirst); normalizeText.ts, which vael-ui’s searches and Tree’s typeahead use.',
    limits: 'Labels without ligatures; the direction is stubbed.',
  },
  owns: ['src/composables/useMenu.ts#useMenu'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('steps', 'keyboard', seen(obs, 'steps'), expected.steps) ??
    differs('leftover', 'keyboard', seen(obs, 'leftover'), expected.leftover) ??
    pass,
  calibrations: [
    {
      name: 'e passes over Éditer',
      law: 'keyboard',
      history: { constructed: 'e reaches Éditer' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'steps'
            ? { ...o, value: [{ focused: 2, stop: [2], activated: null, prevented: true }] }
            : o,
        ),
    },
  ],
})
