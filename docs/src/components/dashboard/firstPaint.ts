// The page's first paint, prerendered and then hydrated: entrances start with the
// dashboard's rise, and hydration keeps them running.
// Later pages play their own.
let first = true

export const isFirstPaint = (): boolean => import.meta.env.SSR || first

export function firstPaintDone(): void {
  first = false
}
