// Several listeners on one target for one watcher (none for a fixed target), where useEventListener
// costs a watcher per call. Everything a component follows on one element ref shares that watcher.
import { getCurrentScope, isRef, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import type { EffectScope, MaybeRefOrGetter, ShallowRef, WatchSource } from 'vue'

type Target = EventTarget | { $el?: unknown } | null | undefined
type Handler = (event: never) => void
/** An event's handler, or its handler and options. */
export type ListenerMap = Record<string, Handler | [Handler, AddEventListenerOptions | boolean]>

const elementOf = (value: Target): EventTarget | null => {
  if (!value) return null
  if (typeof (value as EventTarget).addEventListener === 'function') return value as EventTarget
  const el = (value as { $el?: unknown }).$el
  return el && typeof (el as EventTarget).addEventListener === 'function'
    ? (el as EventTarget)
    : null
}

type ElementCallback = (el: EventTarget | null, old: EventTarget | null | undefined) => void
interface Follow {
  target: WatchSource<Target | false>
  el: EventTarget | null
  callbacks: Set<ElementCallback>
}
// Every element a scope follows shares one watcher; a new one bumps `version` to be tracked.
interface Following {
  follows: Map<object, Follow>
  version: ShallowRef<number>
  stop: () => void
}
const following = new WeakMap<EffectScope, Following>()

const read = (target: WatchSource<Target | false>) => elementOf(toValue(target) || null)

function followAll(follows: Map<object, Follow>, version: ShallowRef<number>): () => void {
  return watch(
    () => {
      void version.value
      return Array.from(follows.values(), (follow) => [follow, read(follow.target)] as const)
    },
    (now) => {
      for (const [follow, el] of now) {
        if (el === follow.el || !follows.has(follow.target)) continue
        const old = follow.el
        follow.el = el
        // A copy: one added while these run was already called once, with the element.
        for (const run of Array.from(follow.callbacks)) run(el, old)
      }
    },
    { flush: 'post' },
  )
}

/**
 * @internal Calls `callback` with `target`'s element now and after each render that changes it.
 * Calls in one scope share one watcher, whatever they follow. Returns a stop.
 */
export function onElement(
  target: WatchSource<Target | false>,
  callback: ElementCallback,
): () => void {
  const scope = getCurrentScope()
  let shared = scope && following.get(scope)
  if (!shared) {
    const follows = new Map<object, Follow>()
    const version = shallowRef(0)
    shared = { follows, version, stop: followAll(follows, version) }
    if (scope) following.set(scope, shared)
  }
  const { follows, version } = shared
  let follow = follows.get(target)
  if (follow) follow.callbacks.add(callback)
  else {
    follow = { target, el: read(target), callbacks: new Set([callback]) }
    follows.set(target, follow)
    version.value++
  }
  callback(follow.el, undefined)
  const joined = follow
  const owner = shared
  return () => {
    joined.callbacks.delete(callback)
    if (joined.callbacks.size) return
    follows.delete(target)
    if (follows.size) return
    owner.stop()
    if (scope) following.delete(scope)
  }
}

/**
 * @internal Adds `listeners` to `target` while the scope lives, following it when it's a ref or
 * getter; `onChange` runs after each later move, on the same watcher. Returns a stop.
 */
export function useListeners(
  target: MaybeRefOrGetter<Target>,
  listeners: ListenerMap,
  onChange?: (el: EventTarget | null) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const entries = Object.entries(listeners).map(([type, value]) =>
    Array.isArray(value)
      ? ([type, value[0], value[1]] as const)
      : ([type, value, undefined] as const),
  )
  let bound: EventTarget | null = null
  const bind = (el: EventTarget | null) => {
    if (el === bound) return
    if (bound)
      for (const [type, fn, options] of entries)
        bound.removeEventListener(type, fn as never, options)
    bound = el
    if (el)
      for (const [type, fn, options] of entries) el.addEventListener(type, fn as never, options)
  }
  let unwatch: (() => void) | undefined
  if (isRef(target) || typeof target === 'function')
    unwatch = onElement(target, (el, old) => {
      bind(el)
      if (old !== undefined) onChange?.(el)
    })
  else bind(elementOf(target))
  const stop = () => {
    unwatch?.()
    bind(null)
  }
  if (getCurrentScope()) onScopeDispose(stop)
  return stop
}
