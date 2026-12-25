// What a `useScrollProgress` ref measures, so `v-animate`'s `progress` can hand its keyframes to the
// browser: it scrolls ahead of script, and keyframes moved from script show a frame behind it.

export interface ScrollSource {
  value: () => number
  /** Where 0 and 1 are, in px of `scroller`; undefined while there's nothing to scroll. */
  range: () => { scroller: Element; axis: 'x' | 'y'; from: number; to: number } | undefined
  /** Runs when the range moves (a resize, content loading); returns how to stop. */
  onRange: (run: () => void) => () => void
}

let lastRead: ScrollSource | undefined
/** @internal A scroll progress ref was read. */
export const noteRead = (source: ScrollSource): void => void (lastRead = source)

/** @internal `read`'s value, and the scroll progress it read, if any. */
export function readScroll(read: () => number): [number, ScrollSource | undefined] {
  lastRead = undefined
  const value = read()
  return [value, lastRead]
}
