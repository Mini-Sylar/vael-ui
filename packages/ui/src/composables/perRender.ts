import { computed, getCurrentInstance, toRaw } from 'vue'

/**
 * @internal A value the template reads. A vdom component renders all of itself, so it's worked out
 * as it renders, with nothing kept per instance. Vapor updates binding by binding, so there it's a
 * computed they share.
 */
export function perRender<T>(read: () => T): () => T {
  if (getCurrentInstance()) return read
  const shared = computed(read)
  return () => shared.value
}

/**
 * @internal Props for what runs in a render or a handler: a vdom component re-renders whole on any
 * prop change, so it reads them untracked. Watchers, computeds and motion states read the real ones.
 */
export const renderProps = <P extends object>(props: P): P =>
  getCurrentInstance() ? toRaw(props) : props
