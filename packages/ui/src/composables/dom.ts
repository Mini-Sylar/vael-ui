import { nextTick, onBeforeUpdate, onMounted, shallowRef, toValue, watch } from 'vue'
import type { Ref, ShallowRef, MaybeRefOrGetter, Slots } from 'vue'
import { isClient, tryOnMounted } from '@vueuse/core'
import { watchRendered } from './watchRendered'

/** @internal Safari's engine, on any device. */
export const WEBKIT = typeof CSS !== 'undefined' && !!CSS.supports?.('font', '-apple-system-body')
/** @internal Virtual lists swap this many rows at a time. Safari's scroll misses a refresh whenever
 * rows change, so one row at a time drops it to about 60 a second. */
export const ROW_BATCH = WEBKIT ? 4 : 1
/** @internal A window of rows, from `start` up to but not including `end`, widened to whole batches. */
export const inBatches = (start: number, end: number, total: number) => ({
  start: Math.floor(start / ROW_BATCH) * ROW_BATCH,
  end: Math.min(total, Math.ceil(end / ROW_BATCH) * ROW_BATCH),
})

/** An element, a component that exposes `el` (every vael-ui component with a root), or a selector. */
export type DOMTarget = HTMLElement | { el: HTMLElement | null } | string | null

/**
 * What a DOM-element option should accept instead of a plain `Ref<T>` — every consumer here only
 * ever reads `.value`, and the overwhelmingly common caller is `useTemplateRef()`, which returns
 * `Readonly<ShallowRef<T>>`, not a full writable `Ref<T>`. A plain `Ref<T>` parameter type rejects
 * that at the type level even though it works fine at runtime.
 */
export type ElRef<T> = Ref<T> | Readonly<ShallowRef<T>>

export function resolveDOMTarget(target: undefined): undefined
export function resolveDOMTarget(target: DOMTarget): HTMLElement | null
export function resolveDOMTarget(target: DOMTarget | undefined): HTMLElement | null | undefined

export function resolveDOMTarget(target: DOMTarget | undefined): HTMLElement | null | undefined {
  if (target === undefined) return undefined
  if (target === null) return null
  if (!isClient) return null
  if (typeof target === 'string') {
    try {
      return document.querySelector<HTMLElement>(target)
    } catch {
      // for invalid selector
      return null
    }
  }
  return 'nodeType' in target ? target : elementOf(target)
}

function hasZeroRect(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect()
  return rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0
}

/**
 * A `display: contents` element has a zero rect — useless as a floating-ui reference and wrong
 * for aria-describedby/positioning generally. Descends to the first element that actually
 * generates a box, same logic vTooltip's directive uses for the same reason.
 *
 * Also descends past a wrapper that isn't `display: contents` but still measures a zero rect at
 * `(0, 0)` - the exact shape of a `#trigger`-slot wrapper caught before its first real layout
 * (Menu's own trigger-anchoring resolves this at the same point in the render cycle every other
 * `display: contents` check runs, and a not-yet-measured wrapper is indistinguishable from a
 * `display: contents` one by rect alone). Without this, `computePosition` was handed that zero
 * rect as the reference element and fell back to floating-ui's `top: 0px; left: 0px` default,
 * anchoring the menu/popover to the viewport's top-left corner instead of the real trigger.
 *
 * That zero-rect fallback only applies to `el` itself. Below it, only `display: contents` is
 * skipped: a real element that measures zero is hidden (e.g. inside a closed BottomSheet), and
 * descending into it lands on internals like a Button's spinning loader.
 */
export function resolvePastDisplayContents(el: HTMLElement): HTMLElement {
  let target = el
  while (target.firstElementChild instanceof HTMLElement) {
    const isDisplayContents = getComputedStyle(target).display === 'contents'
    if (!isDisplayContents && (target !== el || !hasZeroRect(target))) break
    target = target.firstElementChild
  }
  return target
}

export interface UseDOMTargetReturn {
  /** The resolved element, or `null` while unresolved. */
  el: Readonly<ShallowRef<HTMLElement | null>>
  /** Manual refresh. Only useful for selectors, whose match can change silently. */
  refresh: () => void
}

/**
 * Normalises any `DOMTarget` — element, component ref, ref, `useTemplateRef`, getter, or selector —
 * into a plain element ref.
 *
 * This is the only place selectors are understood. The primitives downstream
 * (`useScrollLock`, `useLayer`) take elements, so a selector resolves once here and
 * every consumer sees the same node rather than each running its own query.
 *
 * A selector has no reactive dependency on the DOM, so it is resolved on mount and
 * whenever the target itself changes. If the matching element can be replaced after
 * that, pass a ref instead — or call `resolve()` yourself.
 *
 * `positioned` makes each new element a positioning context, when it isn't one already.
 * `rendered`: `target` reads only the caller's props, so a regular-build component follows it as
 * it updates, with no watcher.
 */
export function useDOMTarget(
  target: MaybeRefOrGetter<DOMTarget>,
  positioned = false,
  rendered = false,
): UseDOMTargetReturn {
  const el = shallowRef<HTMLElement | null>(null)

  const refresh = () => {
    const next = resolveDOMTarget(toValue(target))
    if (positioned && next && next !== el.value && getComputedStyle(next).position === 'static')
      next.style.position = 'relative'
    el.value = next
  }

  if (rendered) watchRendered(() => toValue(target), refresh, { immediate: true })
  else watch(() => toValue(target), refresh, { immediate: true })

  tryOnMounted(refresh)

  return { el, refresh }
}

// Plain strings: a top-level `.join()` would ship in every bundle that imports this file.
/** A control inside a clickable row or cell, by tag or ARIA role: its click is its own. */
export const INNER_CONTROL =
  'button, a[href], input, select, textarea, label, summary, ' +
  '[contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], ' +
  '[role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="menuitem"], ' +
  '[role="menuitemcheckbox"], [role="menuitemradio"], [role="tab"], [role="slider"], ' +
  '[role="spinbutton"], [role="textbox"], [role="searchbox"], ' +
  '[aria-haspopup]:not([aria-haspopup="false"])'

/** HTML's interactive content and ARIA's widget roles: a press on one is that control's own. */
export const CONTROL =
  'a[href],button,input:not([type=hidden]),select,textarea,label,summary,[contenteditable]:not([contenteditable=false]),audio[controls],video[controls],[role=button],[role=link],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=menuitem],[role=option],[role=slider],[role=textbox],[role=combobox],[role=spinbutton]'

export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** A list's own items: its children, but not the highlight `v-hover-indicator` puts first or an item on its way out. */
export const itemsIn = (list: Element) =>
  [...list.children].filter((el) => !el.matches('.ui-indicator, [data-leaving]')) as HTMLElement[]

/**
 * Visible Tab stops inside `root`, in DOM order. A `tabindex="-1"` button (a roving menu item) isn't
 * one, nor is a radio beside its group's checked one.
 */
export function getFocusable(root: ParentNode): HTMLElement[] {
  const all = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
  const isRadio = (el: HTMLElement): el is HTMLInputElement =>
    el instanceof HTMLInputElement && el.type === 'radio' && el.name !== ''
  const checked = all.filter((el) => isRadio(el) && el.checked) as HTMLInputElement[]
  return all.filter(
    (el) =>
      el.tabIndex >= 0 &&
      el.getClientRects().length > 0 &&
      !(
        checked.length > 0 &&
        isRadio(el) &&
        !el.checked &&
        checked.some((one) => one.name === el.name && one.form === el.form)
      ),
  )
}

/** Focus moved by a Tab we handle: Safari shows no ring for a plain `focus()` there. */
export const TAB_FOCUS: FocusOptions = { focusVisible: true }

/** Focus taken by a press: Chrome counts a plain `focus()` there as the keyboard's, ring and all. */
export const PRESS_FOCUS: FocusOptions = { focusVisible: false, preventScroll: true }

/** `el` itself when it's focusable, else the first focusable element inside it. */
export function focusTargetIn(el: HTMLElement): HTMLElement | undefined {
  return el.matches(FOCUSABLE_SELECTOR) ? el : getFocusable(el)[0]
}

/**
 * A native tag for `<component :is>`, written in capitals. Vue resolves a string `is` against
 * registered components first, ignoring case, so `'button'` would render a globally registered
 * `Button`, and vael-ui's own Button would then render itself forever. HTML tag names are
 * case-insensitive, so `'BUTTON'` still creates a `<button>`. Component names (`'RouterLink'`,
 * `'router-link'`) pass through unchanged and still resolve.
 */
export function nativeTag<T>(as: T): T {
  return (typeof as === 'string' && /^[a-z][a-z0-9]*$/.test(as) ? as.toUpperCase() : as) as T
}

export interface ClickGuard {
  arm: () => void
  /** True once if armed, for the click handler to cancel the event. */
  consume: () => boolean
  disarm: () => void
}

/**
 * Swallows the click a drag's release can produce. The release gets no click when it lands
 * on another element, so the next press or key disarms the guard instead of letting it eat
 * a real click later.
 */
export function createClickGuard(): ClickGuard {
  let armed = false
  const opts = { capture: true, passive: true }
  function disarm() {
    if (!armed) return
    armed = false
    window.removeEventListener('pointerdown', disarm, opts)
    window.removeEventListener('keydown', disarm, opts)
  }
  return {
    arm() {
      if (armed) return
      armed = true
      window.addEventListener('pointerdown', disarm, opts)
      window.addEventListener('keydown', disarm, opts)
    },
    consume() {
      const was = armed
      disarm()
      return was
    },
    disarm,
  }
}

/**
 * `:ref` callback for a `<TransitionGroup>` that also renders `:data-ui-group="key"`. vdom hands
 * over the component, whose `$el` is the element. Vapor hands over an object without one, so the
 * element is found by that attribute once it's in the document.
 */
export function transitionGroupRef(target: Ref<HTMLElement | null>, key: string) {
  return (el: Element | { $el?: unknown } | null): void => {
    if (!el) target.value = null
    else if (el instanceof HTMLElement) target.value = el
    else if ('$el' in el && el.$el instanceof HTMLElement) target.value = el.$el
    else
      void nextTick(() => {
        target.value = document.querySelector<HTMLElement>(`[data-ui-group="${key}"]`)
      })
  }
}

/**
 * `hasSlot(name)` for use inside a `computed`. Classic components don't track `slots`, so a
 * computed that checks one would keep its first answer after the slot is added or removed;
 * this re-runs it when a re-render brings a change, and only then.
 */
export function useSlotPresence(slots: Slots): (name: string) => boolean {
  const seen = new Map<string, boolean>()
  const version = shallowRef(0)
  onBeforeUpdate(() => {
    for (const [name, had] of seen) {
      if (!!slots[name] === had) continue
      version.value++
      return
    }
  })
  return (name) => {
    void version.value
    const has = !!slots[name]
    seen.set(name, has)
    return has
  }
}

/**
 * Scrolls `container` so `el` is in view, honouring its `scroll-padding`. Unlike
 * `el.scrollIntoView()`, nothing outside `container` moves, so opening or arrowing through a
 * list never scrolls the page under it.
 */
export function scrollIntoContainer(
  container: HTMLElement,
  el: HTMLElement,
  align: 'nearest' | 'start' | 'end' | 'center' = 'nearest',
): void {
  container.scrollTop = scrollTopFor(container, el, align)
}

// v-scroll-mask's edge fade, as scroll-fade.css sizes it: a row in it reads as cut off.
export const scrollMasked = new WeakSet<Element>()
function fadeSize(el: HTMLElement): number {
  // Before its first check adds the class too: a list revealing its row on mount.
  if (!scrollMasked.has(el) && !el.classList.contains('scroll-fade')) return 0
  const h = el.clientHeight
  const rem = parseFloat(getComputedStyle(el.ownerDocument.documentElement).fontSize) || 16
  return Math.max(0.09 * h, Math.min(2 * rem, 0.25 * h))
}

// Where `container` scrolls to so `el` is in view, clear of its edge fades.
function scrollTopFor(
  container: HTMLElement,
  el: HTMLElement,
  align: 'nearest' | 'start' | 'end' | 'center',
): number {
  const style = getComputedStyle(container)
  const fade = fadeSize(container)
  const padStart = (parseFloat(style.scrollPaddingTop) || 0) + fade
  const padEnd = (parseFloat(style.scrollPaddingBottom) || 0) + fade
  const box = container.getBoundingClientRect()
  const rect = el.getBoundingClientRect()
  const top = rect.top - box.top - container.clientTop + container.scrollTop
  const bottom = top + rect.height
  const view = container.clientHeight
  let next = container.scrollTop
  if (align === 'start') next = top - padStart
  else if (align === 'end') next = bottom + padEnd - view
  else if (align === 'center') next = top - (view - rect.height) / 2
  else if (top - padStart < next) next = top - padStart
  else if (bottom + padEnd > next + view) next = bottom + padEnd - view
  return Math.max(0, Math.min(next, container.scrollHeight - container.clientHeight))
}

// When each list was last scrolled by someone, so a reveal never pulls it from under them.
const scrolledAt = new WeakMap<EventTarget, number>()
// Lists a reveal is scrolling, and where to.
const revealing = new WeakMap<EventTarget, number>()
let watchingScrolls = false
function noteScroll(event: Event) {
  if (event.target && !revealing.has(event.target)) scrolledAt.set(event.target, performance.now())
}

// The list scrolling `el`: its nearest scrolling ancestor below the page.
function listScroller(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (node.scrollHeight <= node.clientHeight) continue
    const overflow = getComputedStyle(node).overflowY
    if (overflow === 'auto' || overflow === 'scroll') return node
  }
  return null
}

/** @internal How far a reveal has yet to scroll `el`'s list: where `el` will rest is that much higher. */
export function revealShift(el: HTMLElement): number {
  const list = listScroller(el)
  const to = list ? revealing.get(list) : undefined
  return list && to !== undefined ? to - list.scrollTop : 0
}

/**
 * @internal Brings a list's current row into view when the current page changes, as its highlight
 * glides there: only as far as needed, and only the list, never the page. Nothing moves while the
 * pointer is over the list or it was scrolled in the last second, or for a row that isn't shown.
 * `'mount'` jumps there whatever the pointer does: nobody is using the list yet.
 */
export function revealRow(
  row: HTMLElement | null | undefined,
  how: 'mount' | 'glide' | 'jump',
  highlight?: { el: HTMLElement | null | undefined; from: DOMRect | null | undefined },
): void {
  if (typeof window === 'undefined') return
  if (!watchingScrolls) {
    watchingScrolls = true
    addEventListener('scroll', noteScroll, { capture: true, passive: true })
  }
  if (!row?.isConnected || !row.getClientRects().length) return
  const list = listScroller(row)
  if (!list || revealing.has(list)) return
  const busy =
    list.matches(':hover') || performance.now() - (scrolledAt.get(list) ?? -Infinity) < 1000
  if (how !== 'mount' && busy) return
  const from = list.scrollTop
  const to = scrollTopFor(list, row, 'nearest')
  if (Math.abs(to - from) < 1) return
  revealing.set(list, to)
  // Its last scroll event comes with the next frame: not one of yours.
  const done = () =>
    requestAnimationFrame(() => requestAnimationFrame(() => revealing.delete(list)))
  if (how !== 'glide' || prefersReducedMotion() || document.hidden) {
    list.scrollTop = to
    done()
    return
  }
  // Where a box sits in the list's content, whatever the scroll.
  const top = list.getBoundingClientRect().top
  const inList = (box: DOMRect) => box.top - top + list.scrollTop
  const el = highlight?.el
  const start = highlight?.from ? inList(highlight.from) : undefined
  const end = inList(row.getBoundingClientRect())
  // Without a glide to follow (a highlight flying in from another list): the glide's length and
  // curve, so the two land together.
  const style = getComputedStyle(row)
  const raw = style.getPropertyValue('--ui-duration-indicator-wide').trim()
  const ms = (Number.parseFloat(raw) || 200) * (raw.endsWith('s') && !raw.endsWith('ms') ? 1000 : 1)
  const ease = easingFn(style.getPropertyValue('--ui-ease-indicator').trim() || 'ease-out')
  const began = performance.now()
  let wrote = from
  // The glide can start a frame or two late (held until a fresh frame).
  let frames = 0
  let glideStart: number | undefined
  let driven: Animation[] = []
  // Hands the glide back to the browser, at its end or at once.
  const release = () => {
    for (const anim of driven) anim.finish()
    driven = []
  }
  const step = (now: number) => {
    frames++
    // Scrolled by someone mid-way: theirs wins.
    if (Math.abs(list.scrollTop - wrote) > 1) {
      release()
      return void revealing.delete(list)
    }
    let p: number
    let moving: boolean
    if (el?.isConnected && start !== undefined && Math.abs(end - start) > 1) {
      // The glide is played from here, frame by frame, with the scroll: on the compositor it runs
      // a frame ahead of what the page reads, and the highlight would slip past the list's edge.
      const anims = el.getAnimations().filter((anim) => {
        const timing = anim.effect?.getComputedTiming()
        return timing && Number(timing.endTime) <= 1000
      })
      if (anims.length) {
        glideStart ??= now
        driven = anims
      }
      const elapsed = glideStart === undefined ? 0 : now - glideStart
      let ends = 0
      for (const anim of driven) {
        anim.pause()
        anim.currentTime = elapsed
        ends = Math.max(ends, Number(anim.effect?.getComputedTiming().endTime))
      }
      // As far through the scroll as the highlight is through its glide: on screen it moves straight
      // to its row, whatever its curve.
      p = (inList(el.getBoundingClientRect()) - start) / (end - start)
      moving = driven.length ? elapsed < ends : glideStart === undefined && frames < 3
    } else {
      p = ease(Math.min(1, (now - began) / ms))
      moving = now - began < ms
    }
    list.scrollTop = from + (to - from) * (moving ? p : 1)
    wrote = list.scrollTop
    if (moving) return void requestAnimationFrame(step)
    release()
    done()
  }
  // The first frame now: a glide just started would otherwise show a frame on its own.
  step(performance.now())
}

/** @internal Eases 0–1 progress by any CSS easing (springs' `linear()` included), via a paused animation. */
export function easingFn(easing: string): (p: number) => number {
  const effect = new KeyframeEffect(null, null, { duration: 1000, easing, fill: 'both' })
  const clock = new Animation(effect, document.timeline)
  return (p) => {
    clock.currentTime = p * 1000
    return effect.getComputedTiming().progress ?? p
  }
}

function rowGap(node: HTMLElement): number {
  return node.parentElement ? parseFloat(getComputedStyle(node.parentElement).columnGap) || 0 : 0
}

// Vue applies a leave's end state two frames after removal, which reads as a lag after a click.
// These start the leave on the same frame instead: commit the current size, then set the end
// state inline, and the element's leave-active transition carries it from there.
const LEAVE_STYLES = [
  'inline-size',
  'padding-inline',
  'margin-inline-start',
  'margin-inline-end',
  'opacity',
  'transform',
]

/** Collapses a leaving chip where it is: no width, no padding, and the gap after it closed. */
export function collapseLeavingChip(el: Element): void {
  const node = el as HTMLElement
  node.style.inlineSize = `${node.getBoundingClientRect().width}px`
  void node.offsetWidth
  node.style.inlineSize = '0px'
  node.style.paddingInline = '0px'
  node.style.marginInlineEnd = `${-rowGap(node)}px`
  node.style.opacity = '0'
}

/** Undoes a leave started by these helpers, if Vue cancels it. */
export function resetLeaveStyles(el: Element): void {
  for (const prop of LEAVE_STYLES) (el as HTMLElement).style.removeProperty(prop)
}

/** Whether the row keeps its width with this element gone, i.e. isn't sized to its content. */
function rowKeepsWidth(node: HTMLElement): boolean {
  const row = node.parentElement
  if (!row) return true
  const width = row.getBoundingClientRect().width
  const display = node.style.display
  node.style.display = 'none'
  const without = row.getBoundingClientRect().width
  node.style.display = display
  return Math.abs(width - without) < 0.5
}

/**
 * Records the margins that take a clear button out of its row, for the shared clear transition.
 * The clear stays where it is either way: in a content-sized row its end margin closes up the row;
 * in a fixed-width row its start margin lets the value area widen underneath it.
 */
export function measureClearSpace(el: Element): void {
  const node = el as HTMLElement
  const start = parseFloat(getComputedStyle(node).marginInlineStart) || 0
  const room = node.offsetWidth + rowGap(node)
  if (rowKeepsWidth(node)) {
    node.style.setProperty('--ui-clear-start', `${-room}px`)
    node.style.setProperty('--ui-clear-end', '0px')
  } else {
    node.style.setProperty('--ui-clear-start', `${start}px`)
    node.style.setProperty('--ui-clear-end', `${-(room + start)}px`)
  }
}

/** Starts a clear button's exit on the frame it's removed: it fades and shrinks where it is. */
export function startClearLeave(el: Element): void {
  const node = el as HTMLElement
  measureClearSpace(node)
  void node.offsetWidth
  node.style.opacity = '0'
  node.style.transform = 'scale(0.9)'
  node.style.marginInlineStart = 'var(--ui-clear-start)'
  node.style.marginInlineEnd = 'var(--ui-clear-end)'
}

let reducedMotionQuery: MediaQueryList | undefined
/** @internal Whether the user asks for reduced motion. One shared query, not a new one per call. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return (reducedMotionQuery ??= window.matchMedia('(prefers-reduced-motion: reduce)')).matches
}

/**
 * A background tab paints no frames: motion there would wait out its safety cap, then play when
 * you come back. It finishes at once instead.
 */
export function pageHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

/**
 * What opened something: the element a click or tap is on, else the focused one (a keyboard).
 * Safari doesn't focus a button you click, so focus alone would find `<body>`.
 */
export function opener(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const event = typeof window !== 'undefined' ? (window.event as Event | undefined) : undefined
  const target = event && /^(click|pointer|mouse|touch)/.test(event.type) ? event.target : null
  const pressed =
    target instanceof Element
      ? target.closest<HTMLElement>('button, a, [role="button"], [tabindex], input, select')
      : null
  if (pressed) return pressed
  const active = document.activeElement
  return active instanceof HTMLElement && active !== document.body ? active : null
}

/** Laid out right to left (`dir="rtl"` around it). */
export const isRtl = (el: Element | null | undefined): boolean =>
  !!el && getComputedStyle(el).direction === 'rtl'

/**
 * The arrow key as it reads on screen: right to left, ArrowLeft moves toward the end of the line
 * and ArrowRight toward its start, so they swap. Every other key is returned as it is.
 */
export function inlineKey(key: string, el: Element | null | undefined): string {
  if ((key !== 'ArrowLeft' && key !== 'ArrowRight') || !isRtl(el)) return key
  return key === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft'
}

/**
 * Its box once every animation moving it (on it or an ancestor, such as an overlay springing in)
 * has played out. Each is stepped to just short of its end, so none finishes early, then put back;
 * all in one task, so nothing is painted in between. Endless loops are left where they are.
 */
export function restingRect(el: Element): DOMRect {
  const moved: [Animation, number][] = []
  // Only what moves it: its own animations and its ancestors', not every one on the page (a page
  // of spinners and shimmer made each position update walk them all).
  const around: Animation[] = []
  for (let at: Element | null = el; at; at = at.parentElement) around.push(...at.getAnimations())
  for (const animation of around) {
    if (animation.playState === 'finished') continue
    const { activeDuration, delay = 0 } = animation.effect!.getComputedTiming()
    const end = delay + Number(activeDuration)
    if (!Number.isFinite(end)) continue
    moved.push([animation, Number(animation.currentTime ?? 0)])
    animation.currentTime = animation.playbackRate < 0 ? 0.001 : Math.max(0, end - 0.001)
  }
  const rect = el.getBoundingClientRect()
  for (const [animation, time] of moved) animation.currentTime = time
  return rect
}

const warnedRefs = new WeakSet<object>()

/**
 * The element behind a template ref: an element, a component that exposes `el` (every vael-ui
 * component with a root element, or your own with `defineExpose({ el })`), or a VDOM component's
 * `$el`. A Vapor component's ref holds only what it exposes, so without `el` there's no element.
 * Pass `use` to warn once, in development, when a component ref gives no way to its element.
 */
export function elementOf(ref: unknown, use?: string): HTMLElement | null {
  if (!ref) return null
  if (ref instanceof HTMLElement) return ref
  if (typeof ref !== 'object') return null
  if ('el' in ref) return elementOf((ref as { el: unknown }).el)
  // A VDOM component: its root, or the first element after a fragment's anchor.
  const root = (ref as { $el?: unknown }).$el
  if (root instanceof HTMLElement) return root
  if (root instanceof Node) {
    let node = root.nextSibling
    while (node && !(node instanceof HTMLElement)) node = node.nextSibling
    return node
  }
  if (use && process.env.NODE_ENV !== 'production' && !('$el' in ref) && !warnedRefs.has(ref)) {
    warnedRefs.add(ref)
    // eslint-disable-next-line no-console -- dev-only, stripped in production
    console.warn(
      `[vael-ui] ${use}: this component's ref has no element. A Vapor component's ref holds only ` +
        'what it exposes: pass a ref to an element, or add `defineExpose({ el })` to the component.',
    )
  }
  return null
}

// Every control mounted in one flush clears its first-paint guard in one shared tick.
let freshQueue: Array<() => void> | undefined
/**
 * @internal A control's first-paint guard: `on` until the tick after it mounts, then `data-fresh`
 * comes off its root. Plain, not reactive: turning it off doesn't re-render the control.
 */
export function useFreshGuard(root: () => Element | null | undefined): { on: boolean } {
  const guard = { on: true }
  onMounted(() => {
    if (!freshQueue) {
      const queue: Array<() => void> = (freshQueue = [])
      void nextTick(() => {
        freshQueue = undefined
        for (const clear of queue) clear()
      })
    }
    freshQueue.push(() => {
      guard.on = false
      root()?.removeAttribute('data-fresh')
    })
  })
  return guard
}

let placing = false
/** @internal Focus an overlay moves on its own (on open, back on close): not the user's, so nothing opens on it. */
export function placeFocus(el: HTMLElement): void {
  placing = true
  try {
    el.focus({ preventScroll: true })
  } finally {
    placing = false
  }
}
/** @internal Whether the focus event being handled came from `placeFocus`. */
export const focusPlaced = (): boolean => placing

/** A shell's props for its panel, minus its own v-model; `open` is never read, so opening doesn't re-render the shell. */
export function withoutModel<P extends object>(props: P): Omit<P, 'open' | 'openModifiers'> {
  const rest: Record<string, unknown> = {}
  for (const key in props) if (key !== 'open' && key !== 'openModifiers') rest[key] = props[key]
  return rest as Omit<P, 'open' | 'openModifiers'>
}

/** The nearest ancestor whose content scrolls on the block axis. */
export function scrollBoxOf(el: HTMLElement | null | undefined): HTMLElement | null {
  for (let box = el?.parentElement; box; box = box.parentElement) {
    const overflow = getComputedStyle(box).overflowY
    if (overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') return box
  }
  return null
}

/** A picker's `triggerEl`: whether its button is yours, that button, and the name it gives the panel. */
export function outsideTrigger(triggerEl: () => unknown, component: string) {
  const el = () => elementOf(triggerEl(), `${component} triggerEl`)
  return {
    // Null counts: a ref whose element isn't there yet.
    is: () => triggerEl() !== undefined,
    el,
    name: () => el()?.getAttribute('aria-label') || el()?.textContent?.trim() || undefined,
  }
}
