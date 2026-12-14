// A v-model prop as a ref, from public Vue only and with no watcher, by defineModel's rules: with a
// v-model (the prop and its `onUpdate:` listener, declared as a prop to be seen) the parent's value
// wins; otherwise the component keeps its own until the prop changes. The prop is read when the ref
// is, so readers follow it.
import { customRef, toRaw } from 'vue'
import type { Ref } from 'vue'

const NONE = {}

/**
 * @internal `props[name]` as a ref: the prop when set, else its own value from `fallback`. A set
 * keeps the value unless a v-model owns it, and calls `emit`. Declare `'onUpdate:<name>'` as a prop.
 */
export function useModelProp<T>(
  props: object,
  name: string,
  emit: (value: Exclude<T, undefined>) => void,
  fallback: () => T,
): Ref<T>
export function useModelProp<T>(
  props: object,
  name: string,
  emit: (value: Exclude<T, undefined>) => void,
): Ref<T>
export function useModelProp<T>(
  props: object,
  name: string,
  emit: (value: Exclude<T, undefined>) => void,
  fallback?: () => T,
): Ref<T | undefined> {
  // Read untracked in a set, so an effect that sets it doesn't follow the prop (Vapor props track).
  const raw = toRaw(props) as Record<string, unknown>
  const read = props as Record<string, unknown>
  return customRef((track, trigger) => {
    let local: T | undefined
    let seen: unknown = NONE
    let prevSet: unknown = NONE
    // A new prop value replaces the kept one; unset, it goes back to the fallback.
    const sync = (from: Record<string, unknown>) => {
      const prop = from[name] as T | undefined
      if (!Object.is(seen, prop)) {
        seen = prop
        local = prop === undefined && fallback ? fallback() : prop
      }
    }
    return {
      get() {
        track()
        sync(read)
        return local
      },
      set(value) {
        sync(raw)
        // A repeat is dropped, unless it undoes a set the parent hasn't answered yet.
        if (Object.is(value, local) && !(prevSet !== NONE && !Object.is(value, prevSet))) return
        const vModel = raw[name] !== undefined && raw[`onUpdate:${name}`] != null
        if (!vModel) {
          local = value
          trigger()
        }
        emit(value as Exclude<T, undefined>)
        // Back to the parent's value before it answered: re-render to show it (Vue #10279).
        if (vModel && prevSet !== NONE && !Object.is(value, prevSet) && Object.is(value, local))
          trigger()
        prevSet = value
      },
    }
  })
}

/**
 * @internal A wrapper's props to hand on to the component it wraps, without the declared
 * `onUpdate:` listeners: the wrapper's own `v-model` answers the child, and re-emits once.
 */
export function forwardedProps<P extends object>(props: P): P {
  const out = {} as P
  for (const key in props) if (!key.startsWith('onUpdate:')) out[key] = props[key]
  return out
}
