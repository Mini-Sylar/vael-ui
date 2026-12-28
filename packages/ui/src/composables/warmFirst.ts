import { onBeforeUnmount, onMounted } from 'vue'

/**
 * @internal Sets one closed panel up in idle time after mount, so its code is compiled before the
 * first open. Once per kind of panel: with the code compiled, a set-up is too quick to wait for, and
 * a page of closed panels keeps nothing.
 */
export function createWarmFirst(): (warm: () => void) => void {
  let done = false
  return (warm) => {
    if (done) return
    let id: number | undefined
    onMounted(() => {
      const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 200))
      id = idle(() => {
        if (done) return
        done = true
        warm()
      }) as number
    })
    onBeforeUnmount(() => {
      if (id !== undefined) (window.cancelIdleCallback ?? clearTimeout)(id)
    })
  }
}
