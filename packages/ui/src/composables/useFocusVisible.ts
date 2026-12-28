// Track input modality for :focus-visible emulation.
let modality: 'keyboard' | 'pointer' = 'keyboard'
let wired = false

function wire() {
  if (wired || typeof window === 'undefined') return
  wired = true
  window.addEventListener(
    'keydown',
    () => {
      modality = 'keyboard'
    },
    { capture: true },
  )
  window.addEventListener(
    'pointerdown',
    () => {
      modality = 'pointer'
    },
    { capture: true },
  )
}

// Eager wire so first read happens after pointerdown that caused focus.
wire()

/** Call inside a focus handler: was this focus produced by keyboard travel? */
export function focusIsFromKeyboard(): boolean {
  wire()
  return modality === 'keyboard'
}

const TRAVEL = /^(Arrow.+|Home|End|Page(Up|Down))$/
/**
 * For a list whose field, or box, keeps the focus (a palette, a grid of options): on a travel key,
 * hands over the row it then names with `aria-activedescendant`; on any other key but Escape, null.
 */
export function rowOnKey(event: KeyboardEvent, run: (row: HTMLElement | null) => void): void {
  // An open tooltip takes Escape itself, so the layer under it stays open.
  if (event.key === 'Escape') return
  // Left and Right in a field move its caret, not the row.
  const caret =
    (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
    (event.target as Element | null)?.matches?.('input,textarea,[contenteditable]')
  if (caret || !TRAVEL.test(event.key)) return run(null)
  // Once the list has moved its highlight and rendered.
  requestAnimationFrame(() => {
    const id = document.activeElement?.getAttribute('aria-activedescendant')
    run(id ? document.getElementById(id) : null)
  })
}

// For controls that focus themselves on pointerdown: Chrome matches native
// :focus-visible there, so they style [data-focus-visible] instead.

/** Focus handler: ring only for keyboard focus. */
export function markFocusVisible(event: FocusEvent): void {
  ;(event.currentTarget as HTMLElement | null)?.toggleAttribute(
    'data-focus-visible',
    focusIsFromKeyboard(),
  )
}

/** Blur handler. */
export function clearFocusVisible(event: FocusEvent): void {
  ;(event.currentTarget as HTMLElement | null)?.removeAttribute('data-focus-visible')
}

/** Keydown handler: keyboard use after a click shows the ring. */
export function showFocusVisible(event: KeyboardEvent): void {
  const el = event.currentTarget as HTMLElement | null
  if (el && !el.hasAttribute('data-focus-visible')) el.setAttribute('data-focus-visible', '')
}
