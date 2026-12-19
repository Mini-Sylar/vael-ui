import {
  getCurrentInstance,
  onBeforeMount,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
} from 'vue'
import type { Ref } from 'vue'
import type { ElRef } from './dom'
import { watchRendered } from './watchRendered'

export type CollapseState = 'open' | 'closed' | 'opening' | 'closing'

export interface UseCollapseOptions {
  /** @internal The calling component's template reads `open`: it's followed with no watcher. */
  rendered?: boolean
  /** The element whose block-size is measured and animated. */
  el: ElRef<HTMLElement | null>
  /** `false` hands the height over entirely: no inline styles are written, open or closed, so a consumer's own tween isn't cut off. `state` still reports open/closed. */
  motion?: () => boolean
  /**
   * Whether `motion: false` hands the height over (no inline styles) or just makes the change
   * instant. Defaults to handing over; an app-wide "no animations" switch wants instant.
   */
  handOff?: () => boolean
  /**
   * Closed, its content stays findable with the browser's find (`hidden="until-found"`), and a
   * match runs this to open it. Where the browser can't, the content is hidden as before.
   */
  onFind?: () => void
  /** @internal Each change of `state`, as it happens: a component's own reaction, with no watcher. */
  onState?: (next: CollapseState, previous: CollapseState) => void
}

export interface UseCollapseReturn {
  /** Bind directly: `:style="style"`. Empty once open and settled, so the panel stays responsive to content/viewport changes instead of pinned at a stale px value. */
  style: Ref<Record<string, string>>
  state: Ref<CollapseState>
  /**
   * Closed content is `hidden="until-found"`: out of the page, the tab order and the
   * accessibility tree, but findable. Don't also make it `inert` or `aria-hidden` then.
   */
  findable: Ref<boolean>
}

// Slack past the panel's own transition before the fallback settles it.
const SETTLE_BUFFER_MS = 50

function toMs(value: string) {
  return value
    .split(',')
    .map((part) => Number.parseFloat(part) * (part.includes('ms') ? 1 : 1000) || 0)
}

// Longest duration + delay on the panel, so a themed --ui-duration-enter isn't cut short.
// Zero (reduced motion, `transition: none`) means no transitionend will ever come.
function transitionMs(el: HTMLElement) {
  const style = getComputedStyle(el)
  const durations = toMs(style.transitionDuration)
  const delays = toMs(style.transitionDelay)
  let longest = 0
  durations.forEach((duration, i) => {
    longest = Math.max(longest, duration + (delays[i % delays.length] ?? 0))
  })
  return longest
}

function closedStyle(findable = false): Record<string, string> {
  // `hidden="until-found"` hides it instead, and unlike `visibility` lets find reach it.
  return findable
    ? { blockSize: '0px', overflow: 'hidden' }
    : { blockSize: '0px', overflow: 'hidden', visibility: 'hidden' }
}

// One double frame for every panel that starts in the same frame: all read, then all write.
let frames: Promise<void> | undefined
function twoFrames(): Promise<void> {
  return (frames ??= new Promise((resolve) =>
    requestAnimationFrame(() => {
      frames = undefined
      requestAnimationFrame(() => resolve())
    }),
  ))
}

export function useCollapse(open: Ref<boolean>, options: UseCollapseOptions): UseCollapseReturn {
  const motionOff = () => options.motion?.() === false
  const handOff = () => motionOff() && (options.handOff?.() ?? true)
  const style = shallowRef<Record<string, string>>(open.value || handOff() ? {} : closedStyle())
  const state = shallowRef<CollapseState>(open.value ? 'open' : 'closed')

  // Set before a fresh mount, or once hydrated: the server renders it closed the plain way.
  const findable = shallowRef(false)
  const closed = () => closedStyle(findable.value)

  let token: symbol | null = null
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined
  const observers: ResizeObserver[] = []

  // Keeps the panel's `hidden="until-found"` in step with each state change (set with `onFind`).
  let syncHidden = () => {}
  const setState = (next: CollapseState) => {
    const previous = state.value
    state.value = next
    syncHidden()
    if (next !== previous) options.onState?.(next, previous)
  }

  function settle(target: boolean) {
    token = null
    clearTimeout(fallbackTimer)
    while (observers.length) observers.pop()!.disconnect()
    style.value = target || handOff() ? {} : closed()
    setState(target ? 'open' : 'closed')
  }

  if (options.onFind) {
    const setFindable = (on: boolean) => {
      if (findable.value === on) return
      findable.value = on
      if (state.value === 'closed' && !handOff()) style.value = closed()
    }
    // A fresh mount renders findable from the start, no re-render; hydration keeps the server's.
    const instance = getCurrentInstance()
    if (instance)
      onBeforeMount(() => {
        if (!instance.vnode?.el) setFindable('onbeforematch' in HTMLElement.prototype)
      })
    // A match: open at once, laid out before the browser scrolls to it.
    const onMatch = () => {
      const el = options.el.value!
      token = null
      clearTimeout(fallbackTimer)
      for (const prop of ['block-size', 'overflow', 'visibility']) el.style.removeProperty(prop)
      style.value = {}
      setState('open')
      options.onFind?.()
    }
    // A new element gets the listener; closed, it's out of the page but findable, and opening,
    // it's back before anything is measured.
    let bound: HTMLElement | null = null
    syncHidden = () => {
      const el = options.el.value ?? null
      if (el !== bound) {
        bound?.removeEventListener('beforematch', onMatch)
        el?.addEventListener('beforematch', onMatch)
        bound = el
        setFindable(!!el && 'onbeforematch' in el)
      }
      if (!el) return
      if (findable.value && state.value === 'closed') el.setAttribute('hidden', 'until-found')
      else if (el.getAttribute('hidden') === 'until-found') el.removeAttribute('hidden')
    }
    // The panel is always in the caller's own template, so a regular-build component binds it once
    // mounted. Vapor watches it.
    if (instance) onMounted(syncHidden)
    else watch(() => options.el.value, syncHidden, { immediate: true, flush: 'sync' })
    onScopeDispose(() => bound?.removeEventListener('beforematch', onMatch))
  }

  function onTransitionEnd(event: TransitionEvent) {
    // Chrome reports a logical property by its physical name.
    if (event.target !== options.el.value) return
    if (event.propertyName !== 'block-size' && event.propertyName !== 'height') return
    if (token) settle(open.value)
  }
  // Listened for from the first animated toggle: only a running transition needs it.
  let listening: HTMLElement | undefined
  const unlisten = () => listening?.removeEventListener('transitionend', onTransitionEnd)

  // The open height to the fraction of a pixel. scrollHeight rounds (51 for a 50.75px panel), so
  // a panel opened to it dropped by the remainder when the pin came off: a hop at the very end.
  // Read from the children's real boxes, which lay out at full size inside the clipped panel; the
  // panel clips (overflow: hidden), so their margins stay inside it. Loose text or out-of-flow
  // content can't be read that way, and keeps scrollHeight.
  function openHeight(panel: HTMLElement): number {
    const rounded = panel.scrollHeight
    let hasText = false
    for (const node of panel.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) hasText = true
    }
    const children = [...panel.children].filter((child) => {
      const position = getComputedStyle(child).position
      return position !== 'absolute' && position !== 'fixed'
    })
    if (hasText || children.length === 0) return rounded
    const box = getComputedStyle(panel)
    let bottom = -Infinity
    for (const child of children) {
      const marginEnd = Number.parseFloat(getComputedStyle(child).marginBlockEnd) || 0
      bottom = Math.max(bottom, child.getBoundingClientRect().bottom + marginEnd)
    }
    const exact =
      bottom -
      panel.getBoundingClientRect().top +
      (Number.parseFloat(box.paddingBlockEnd) || 0) +
      (Number.parseFloat(box.borderBlockEndWidth) || 0)
    // Within a pixel of what the browser reports, or something we can't see is adding height.
    return Math.abs(exact - rounded) < 1 ? exact : rounded
  }

  async function run(target: boolean) {
    clearTimeout(fallbackTimer)
    const panel = options.el.value
    const myToken = Symbol('collapse')
    token = myToken

    if (!panel || motionOff()) {
      settle(target)
      return
    }

    if (panel !== listening) {
      unlisten()
      panel.addEventListener('transitionend', onTransitionEnd)
      listening = panel
    }
    // A settled closed panel is 0 tall: nothing to read, and it pins in the same render.
    const fromClosed = target && state.value === 'closed'
    setState(target ? 'opening' : 'closing')
    let currentHeight = 0
    if (!fromClosed) {
      // Read after Vue's flush, so panels toggled together share one layout.
      await Promise.resolve()
      if (token !== myToken) return
      currentHeight = panel.getBoundingClientRect().height
    }
    style.value = { blockSize: `${currentHeight}px`, overflow: 'hidden', visibility: 'visible' }

    await twoFrames()
    if (token !== myToken) return

    const targetHeight = target ? openHeight(panel) : 0
    if (Math.abs(targetHeight - currentHeight) < 0.01) {
      settle(target)
      return
    }
    const duration = transitionMs(panel)
    function pin(height: number) {
      style.value = { blockSize: `${height}px`, overflow: 'hidden', visibility: 'visible' }
      clearTimeout(fallbackTimer)
      fallbackTimer = setTimeout(
        () => {
          if (token === myToken) settle(target)
        },
        duration > 0 ? duration + SETTLE_BUFFER_MS : 0,
      )
    }
    pin(targetHeight)
    // Content that grows while the panel opens (a folder clicked inside it) retargets the
    // transition instead of being clipped until it settles.
    if (target && typeof ResizeObserver !== 'undefined') {
      let pinned = targetHeight
      const observer = new ResizeObserver(() => {
        if (token !== myToken) {
          observer.disconnect()
          return
        }
        const next = openHeight(panel)
        if (Math.abs(next - pinned) >= 0.01) {
          pinned = next
          pin(next)
        }
      })
      for (const child of panel.children) observer.observe(child)
      observers.push(observer)
    }
  }

  if (options.rendered)
    watchRendered(
      () => open.value,
      (value) => run(value),
    )
  else watch(open, (value) => run(value))
  onScopeDispose(() => {
    unlisten()
    clearTimeout(fallbackTimer)
    while (observers.length) observers.pop()!.disconnect()
  })

  return { style, state, findable }
}
