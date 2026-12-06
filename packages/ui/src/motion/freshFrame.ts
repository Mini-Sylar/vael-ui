// The first frame after a long task (a page mounting) is stamped from before it ran, so an
// animation started there has used up its time by the next frame. Waits for a frame stamped now.
const STALE_MS = 34

/** Runs `run` in the next animation frame whose timestamp is current; returns a cancel. */
export function onFreshFrame(run: () => void): () => void {
  if (typeof requestAnimationFrame === 'undefined') {
    run()
    return () => {}
  }
  let id = 0
  const tick = (stamp: number) => {
    if (performance.now() - stamp > STALE_MS) id = requestAnimationFrame(tick)
    else run()
  }
  id = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(id)
}
