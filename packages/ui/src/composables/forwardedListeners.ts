import {
  callWithAsyncErrorHandling,
  computed,
  ErrorCodes,
  getCurrentInstance,
  getCurrentScope,
  watchEffect,
} from 'vue'
import type { ComputedRef } from 'vue'

// A control calls a consumer's listener from its own handler for the same event instead of
// spreading it onto the element: Vapor re-binds spread listeners whenever another binding on that
// element changes, which drops them mid-dispatch on a real (trusted) event.
/** @internal Not public API; used by vael-ui's own components and may change. */
export function useForwardedListener(attrs: Record<string, unknown>) {
  const instance = getCurrentInstance()
  return (name: string, event: Event) => {
    const handler = attrs[name]
    if (typeof handler !== 'function' && !Array.isArray(handler)) return
    callWithAsyncErrorHandling(handler, instance, ErrorCodes.NATIVE_EVENT_HANDLER, [event])
  }
}

/** @internal Not public API; used by vael-ui's own components and may change. */
export function omitAttrs(attrs: Record<string, unknown>, keys: readonly string[]) {
  // Built without the keys: `delete` drops the object into V8's slow dictionary mode.
  const rest: Record<string, unknown> = {}
  for (const key in attrs) if (!keys.includes(key)) rest[key] = attrs[key]
  return rest
}

// `@focus` and `@blur` on a control are heard through `useFocusEvents`, not on its root, where
// they would never fire.
const FOCUS_LISTENERS = ['onFocus', 'onBlur']

// Wrapper-rooted controls send `id`, `form` and `aria-*` to the inner input, where a label names it
// and the form attribute ties it to its form.
// `ownListeners` stay off the root too: the control forwards those itself.
export function useControlAttrs(
  attrs: Record<string, unknown>,
  ownListeners: readonly string[] = FOCUS_LISTENERS,
) {
  // One pass over the attrs for both: reading them is the cost, in Vapor most of all.
  const split = computed(() => {
    const root: Record<string, unknown> = {}
    const input: Record<string, unknown> = {}
    for (const key in attrs) {
      if (key === 'id' || key === 'form' || key.startsWith('aria-')) input[key] = attrs[key]
      else if (!ownListeners.includes(key)) root[key] = attrs[key]
    }
    return { root, input }
  })
  return {
    rootAttrs: computed(() => split.value.root),
    inputAttrs: computed(() => split.value.input),
  }
}

/**
 * Makes a consumer's `@focus` and `@blur` mean what they do on a native input, for a control whose
 * root is not the input: focus entered or left the whole control. Bind `onFocusin` and `onFocusout`
 * to the root (they bubble from the real input; `focus` and `blur` don't), and keep `onFocus` and
 * `onBlur` out of the attrs the root spreads. A move between two parts of the control is neither.
 * @internal Not public API; used by vael-ui's own components and may change.
 */
export function useFocusEvents(
  attrs: Record<string, unknown>,
  root: () => Element | null | undefined,
) {
  const forward = useForwardedListener(attrs)
  const outside = (event: FocusEvent) => {
    const other = event.relatedTarget
    return !(other instanceof Node && root()?.contains(other))
  }
  return {
    onFocusin(event: FocusEvent) {
      if (outside(event)) forward('onFocus', event)
    },
    onFocusout(event: FocusEvent) {
      if (outside(event)) forward('onBlur', event)
    },
  }
}

const LISTENER = /^on[A-Z]/
const OPTION_MODIFIER = /(?:Once|Passive|Capture)$/

// Same split Vue's runtime-dom does: `onKeydownCapture` is `keydown` with `{ capture: true }`.
function parseListener(key: string): [string, AddEventListenerOptions | undefined] {
  let name = key
  let options: AddEventListenerOptions | undefined
  let match: RegExpMatchArray | null
  while ((match = name.match(OPTION_MODIFIER))) {
    name = name.slice(0, -match[0].length)
    ;(options ??= {})[match[0].toLowerCase() as 'once' | 'passive' | 'capture'] = true
  }
  const event =
    name[2] === ':'
      ? name.slice(3)
      : name
          .slice(2)
          .replace(/\B([A-Z])/g, '-$1')
          .toLowerCase()
  return [event, options]
}

/**
 * The consumer's attrs for a panel that closes, minus its `on*` listeners, which go on the
 * element natively instead. Vapor drops spread listeners as soon as an element starts leaving,
 * so the event that closed a panel (Escape, an option click) never reached the consumer's own
 * `@keydown` or `@click` on it. Spread the returned attrs as before.
 */
export function useAttrListeners(
  target: () => Element | null | undefined,
  source: () => Record<string, unknown>,
): ComputedRef<Record<string, unknown>> {
  const instance = getCurrentInstance()
  const split = computed(() => {
    const rest: Record<string, unknown> = {}
    const listeners: string[] = []
    const attrs = source()
    for (const key in attrs) {
      if (LISTENER.test(key)) listeners.push(key)
      else rest[key] = attrs[key]
    }
    return { rest, listeners }
  })
  // One native listener per event per element, calling whatever handler is current. A closed
  // panel's element is dropped, and its listeners with it.
  const attached = new WeakMap<Element, Set<string>>()
  // Started the first time the attrs are read with a listener in them, in the component's scope:
  // a panel that's never shown, or given none, keeps no effect.
  const scope = getCurrentScope()
  let started = false
  const start = () => {
    if (!scope) follow()
    else if (scope.active) scope.run(follow)
  }
  const follow = () =>
    watchEffect(
      () => {
        const el = target()
        if (!el) return
        let keys = attached.get(el)
        if (!keys) attached.set(el, (keys = new Set()))
        for (const key of split.value.listeners) {
          if (keys.has(key)) continue
          keys.add(key)
          const [event, options] = parseListener(key)
          el.addEventListener(
            event,
            (e) => {
              const handler = source()[key]
              if (typeof handler !== 'function' && !Array.isArray(handler)) return
              callWithAsyncErrorHandling(handler, instance, ErrorCodes.NATIVE_EVENT_HANDLER, [e])
            },
            options,
          )
        }
      },
      { flush: 'post' },
    )
  return computed(() => {
    const { rest, listeners } = split.value
    if (!started && listeners.length) {
      started = true
      start()
    }
    return rest
  })
}
