import { onMounted } from 'vue'

const ATTR = 'data-ui-served'
const NONE: Record<string, string> = {}

/**
 * @internal For a component that draws from the visitor's language, clock or time zone. The server's
 * can differ, and in production hydration mends text and elements, never classes, styles or
 * attributes. The server stamps what it drew on the root (bind what this returns); once mounted, a
 * stamp that isn't the visitor's calls `redraw`. In an app the server didn't render, nothing runs.
 */
export function useServerStamp(
  root: () => Element | null | undefined,
  stamp: () => string,
  redraw: () => void,
): Record<string, string> {
  if (typeof document === 'undefined') return { [ATTR]: stamp() }
  onMounted(() => {
    const el = root()
    const served = el?.getAttribute(ATTR)
    if (served == null) return
    el!.removeAttribute(ATTR)
    if (served !== stamp()) redraw()
  })
  return NONE
}
