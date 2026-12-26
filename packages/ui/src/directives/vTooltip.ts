import { watchEffect } from 'vue'
import type { Component, Directive, DirectiveBinding } from 'vue'
import type { Side } from '@floating-ui/dom'
import type { Align } from '../composables/useFloatingPosition'
import type { TooltipCloseReason } from '../composables/useTooltip'
import type { BeforeClose } from '../motion/types'
import type { UiPartValue } from '../classes'
// After the render, as vdom's `updated`: a `v-if` above stops this before a stale value is read.
const POST = { flush: 'post' } as const

export interface TooltipDirectiveOptions {
  /** The text, or a component for markup (a status dot, dates, a progress bar), given `props`. */
  content: string | Component
  /** Props for a `content` component. */
  props?: Record<string, unknown>
  /** While open, the tooltip tracks a mouse or pen along the target's edge, clamped to it: for
   * a wide target, such as a timeline bar. Touch keeps the long press. */
  follow?: boolean
  /** A shortcut's keys, shown after the text as `Kbd`s: `['⌘', 'K']`. */
  keys?: string[]
  side?: Side
  align?: Align
  /** Gap between the target and the tooltip, in px (default 8). A function is read each time the
   * tooltip is positioned, for a target whose size is still changing under it. */
  sideOffset?: number | (() => number)
  openDelay?: number
  closeDelay?: number
  /** This target's own `beforeClose`, in place of TooltipHost's: one TooltipHost serves every target. */
  beforeClose?: BeforeClose<TooltipCloseReason>
  /** Per-target override for TooltipHost's `forceMount` prop. */
  forceMount?: boolean
  /** Class and style for this target's tooltip, in place of TooltipHost's `ui` for a part you name: `{ panel: { style: { '--ui-tooltip-bg': 'crimson' } } }`. */
  ui?: Partial<{ positioner: UiPartValue; panel: UiPartValue }>
}

export type TooltipDirectiveValue = string | TooltipDirectiveOptions | null | undefined

// Backed by globalThis, not a plain module-scope WeakMap: the VDOM and Vapor
// builds are separate bundled files, so `new WeakMap()` here would give each
// its own copy, and a Vapor-compiled v-tooltip would never reach the app's
// (usually VDOM-sourced) <TooltipHost/>.
const TOOLTIP_TARGETS_KEY = Symbol.for('vael-ui.tooltipTargets')
const TOOLTIP_LISTENERS_KEY = Symbol.for('vael-ui.tooltipTargetListeners')
type TooltipTargetsGlobal = typeof globalThis & {
  [TOOLTIP_TARGETS_KEY]?: WeakMap<HTMLElement, TooltipDirectiveOptions>
  [TOOLTIP_LISTENERS_KEY]?: Set<(target: HTMLElement) => void>
}
const targetsGlobal = globalThis as TooltipTargetsGlobal
export const tooltipTargets: WeakMap<HTMLElement, TooltipDirectiveOptions> = (targetsGlobal[
  TOOLTIP_TARGETS_KEY
] ??= new WeakMap())
// Told about every value change so a visible tooltip can re-read its target's
// entry; the WeakMap itself isn't reactive.
export const tooltipTargetListeners: Set<(target: HTMLElement) => void> = (targetsGlobal[
  TOOLTIP_LISTENERS_KEY
] ??= new Set())

function notify(target: HTMLElement) {
  for (const listener of tooltipTargetListeners) listener(target)
}

export const TOOLTIP_ATTR = 'data-ui-tooltip'

const SIDES = ['top', 'bottom', 'left', 'right'] as const

function normalize(
  value: string | TooltipDirectiveOptions,
  modifiers: Partial<Record<string, boolean>>,
): TooltipDirectiveOptions {
  const options = typeof value === 'string' ? { content: value } : { ...value }
  if (!options.side) {
    options.side = SIDES.find((side) => modifiers[side])
  }
  return options
}

// A directive on a component binds to its ROOT element, and a
// `display: contents` root (e.g. Button's badge wrapper) has a zero rect —
// useless as a floating-ui reference and wrong for aria-describedby. Descend
// to the first element that actually generates a box.
function resolveTarget(el: HTMLElement): HTMLElement {
  let target = el
  while (
    target.firstElementChild instanceof HTMLElement &&
    getComputedStyle(target).display === 'contents'
  ) {
    target = target.firstElementChild
  }
  return target
}

// Targets whose aria-label this directive set, so only those are updated or removed.
const ownedLabels = new WeakSet<HTMLElement>()
// Controls that can take a name from aria-label; form fields usually have a <label>.
const NAMEABLE =
  'button, a[href], summary, [tabindex], [role]:not([role="none"], [role="presentation"], [role="generic"])'

function unnamed(el: HTMLElement): boolean {
  if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby') || el.title) return false
  if (el.textContent?.trim()) return false
  return !el.querySelector('img[alt]:not([alt=""]), [aria-label]')
}

// A text tooltip names a control that has no name of its own, such as an icon-only button.
function syncLabel(target: HTMLElement, content: TooltipDirectiveOptions['content']) {
  const text = typeof content === 'string' ? content.trim() : ''
  if (ownedLabels.has(target)) {
    if (text) target.setAttribute('aria-label', text)
    else dropLabel(target)
  } else if (text && target.matches(NAMEABLE) && unnamed(target)) {
    target.setAttribute('aria-label', text)
    ownedLabels.add(target)
  }
}

function dropLabel(target: HTMLElement) {
  if (!ownedLabels.delete(target)) return
  target.removeAttribute('aria-label')
}

// mounted's resolution reused verbatim on update/unmount — re-resolving there
// could pick a different node if styles changed in between.
const resolvedTargets = new WeakMap<HTMLElement, HTMLElement>()

// Shared by both the VDOM directive object below and vTooltipVapor — apply
// (or update) the current value against whatever target `el` last resolved
// to, registering a fresh target the first time a real value shows up.
// `null`, or an empty text with no keys: no tooltip.
const isNone = (value: TooltipDirectiveValue): value is null | undefined | '' => {
  if (value == null) return true
  const content = typeof value === 'string' ? value : value.content
  return (
    typeof content === 'string' &&
    !content.trim() &&
    !(value as TooltipDirectiveOptions).keys?.length
  )
}

function apply(
  el: HTMLElement,
  value: string | TooltipDirectiveOptions,
  modifiers: Partial<Record<string, boolean>>,
) {
  let target = resolvedTargets.get(el)
  if (!target) {
    target = resolveTarget(el)
    resolvedTargets.set(el, target)
    target.setAttribute(TOOLTIP_ATTR, '')
  }
  const options = normalize(value, modifiers)
  tooltipTargets.set(target, options)
  syncLabel(target, options.content)
  notify(target)
}

function teardown(el: HTMLElement) {
  const target = resolvedTargets.get(el) ?? el
  target.removeAttribute(TOOLTIP_ATTR)
  dropLabel(target)
  tooltipTargets.delete(target)
  resolvedTargets.delete(el)
  notify(target)
}

// v-tooltip="'text'" for plain content, or v-tooltip="{ content, side, ... }"
// for options. Modifiers .top/.bottom/.left/.right set the side shorthand:
// v-tooltip.bottom="'text'".
export const vTooltip: Directive<HTMLElement, TooltipDirectiveValue> = {
  mounted(el, binding) {
    if (isNone(binding.value)) return
    apply(el, binding.value, binding.modifiers)
  },
  // `undefined`/`null` means "no tooltip" — the common case is a computed
  // label that's conditionally absent (`v-tooltip="hint || undefined"`), so
  // this both tears an existing target down and lets one start being bound
  // later (mount-time absence isn't final either way).
  updated(el, binding) {
    if (isNone(binding.value)) {
      if (resolvedTargets.has(el)) teardown(el)
      return
    }
    apply(el, binding.value, binding.modifiers)
  },
  unmounted(el) {
    teardown(el)
  },
}

export function vTooltipVapor(
  el: HTMLElement,
  binding: DirectiveBinding<TooltipDirectiveValue>,
): void
export function vTooltipVapor(
  el: HTMLElement,
  value?: () => TooltipDirectiveValue,
  argument?: unknown,
  modifiers?: Partial<Record<string, boolean>>,
): () => void
export function vTooltipVapor(
  el: HTMLElement,
  value?: (() => TooltipDirectiveValue) | DirectiveBinding<TooltipDirectiveValue>,
  _argument?: unknown,
  modifiers: Partial<Record<string, boolean>> = {},
): (() => void) | void {
  // Called with a binding (a VDOM template), its value and modifiers come from it.
  const picked = typeof value === 'object' && value ? value.modifiers : modifiers
  watchEffect(() => {
    const current = typeof value === 'function' ? value() : value?.value
    if (isNone(current)) {
      if (resolvedTargets.has(el)) teardown(el)
      return
    }
    apply(el, current, picked)
  }, POST)
  return () => teardown(el)
}
