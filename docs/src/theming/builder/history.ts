import { shallowRef } from 'vue'
import type { ShallowRef } from 'vue'

export interface History<T> {
  state: ShallowRef<T>
  canUndo: ShallowRef<boolean>
  canRedo: ShallowRef<boolean>
  /** A new state; the same `key` within a moment (a colour drag) is one step. */
  commit: (next: T, key?: string) => void
  undo: () => void
  redo: () => void
}

const MERGE_MS = 700
const LIMIT = 200

export function useHistory<T>(initial: T): History<T> {
  const state = shallowRef(initial)
  const canUndo = shallowRef(false)
  const canRedo = shallowRef(false)
  const past: T[] = []
  const future: T[] = []
  let lastKey: string | undefined
  let lastAt = 0
  const sync = () => {
    canUndo.value = past.length > 0
    canRedo.value = future.length > 0
  }
  function commit(next: T, key?: string) {
    if (next === state.value) return
    const now = performance.now()
    if (!(key && key === lastKey && now - lastAt < MERGE_MS)) {
      past.push(state.value)
      if (past.length > LIMIT) past.shift()
    }
    future.length = 0
    lastKey = key
    lastAt = now
    state.value = next
    sync()
  }
  const step = (from: T[], to: T[]) => {
    const next = from.pop()
    if (next === undefined) return
    to.push(state.value)
    state.value = next
    lastKey = undefined
    sync()
  }
  return {
    state,
    canUndo,
    canRedo,
    commit,
    undo: () => step(past, future),
    redo: () => step(future, past),
  }
}
