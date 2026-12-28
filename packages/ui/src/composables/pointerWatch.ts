// What is under the mouse or pen, checked for as long as a hover highlight depends on it. A browser
// tells of a pointer entering and leaving only when the pointer moves; rows that slide, scroll or
// go away under a resting pointer change what it is on without a word.

/** Where the mouse or pen was last seen. */
export const pointer = { clientX: 0, clientY: 0 }
/** Told what the pointer is on; returns true when that changed what it highlights. */
type Check = (under: Element | null) => boolean | void
const checks = new Set<Check>()
let holds = 0
let quiet = 0
let frame = 0
let timer: ReturnType<typeof setTimeout> | undefined
let after: ReturnType<typeof setTimeout> | undefined
let moved = false
// Checked every frame while things happen; a pointer at rest for this many frames is checked
// every REST_MS instead, so an idle page stays idle.
const QUIET_FRAMES = 30
const REST_MS = 250
const LISTEN = { capture: true, passive: true } as const

function wake() {
  quiet = 0
  if (timer === undefined) return
  clearTimeout(timer)
  timer = undefined
  frame = requestAnimationFrame(tick)
}
function seen(event: PointerEvent) {
  if (event.pointerType === 'touch') return
  pointer.clientX = event.clientX
  pointer.clientY = event.clientY
  moved = true
  wake()
}
function tick() {
  frame = 0
  // A moving pointer is followed by the browser's own enter and leave events.
  if (moved) {
    moved = false
    quiet = 0
    frame = requestAnimationFrame(tick)
    return
  }
  // After this frame renders: its layout is clean, so the hit test doesn't force one.
  after ??= setTimeout(check)
}
function check() {
  after = undefined
  if (!holds) return
  const under = document.elementFromPoint(pointer.clientX, pointer.clientY)
  for (const check of Array.from(checks)) if (check(under)) quiet = 0
  if (!holds) return
  if (quiet++ < QUIET_FRAMES) frame = requestAnimationFrame(tick)
  else
    timer = setTimeout(() => {
      timer = undefined
      frame = requestAnimationFrame(tick)
    }, REST_MS)
}

/** What the pointer is on, while something watches it; else unknown. */
export const underPointer = (): Element | null =>
  holds ? document.elementFromPoint(pointer.clientX, pointer.clientY) : null

/** Has `check` run whenever the pointer is watched; returns the stop. */
export function onPointerCheck(check: Check): () => void {
  checks.add(check)
  return () => checks.delete(check)
}

/** Watches the pointer until the returned release: `at` is where it is now. */
export function watchPointer(at?: { clientX: number; clientY: number }): () => void {
  if (at) Object.assign(pointer, { clientX: at.clientX, clientY: at.clientY })
  if (!holds++) {
    addEventListener('pointermove', seen, LISTEN)
    // What a key, a press or a scroll sets moving is followed from its first frame.
    for (const type of ['pointerdown', 'keydown', 'scroll']) addEventListener(type, wake, LISTEN)
    quiet = 0
    frame = requestAnimationFrame(tick)
  } else wake()
  let held = true
  return () => {
    if (!held) return
    held = false
    if (--holds) return
    removeEventListener('pointermove', seen, LISTEN)
    for (const type of ['pointerdown', 'keydown', 'scroll']) removeEventListener(type, wake, LISTEN)
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    clearTimeout(after)
    frame = 0
    timer = undefined
    after = undefined
  }
}
