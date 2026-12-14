// Item data (menu rows, crumbs) may come from a server: what it puts on an element can't run code.

// Set as DOM properties by Vue, so markup in them is parsed and runs.
const MARKUP = /^(innerHTML|outerHTML|innerText|outerText|textContent|srcdoc)$/i
// Attributes a URL in which navigates or loads.
const URL_ATTR = /^(href|src|action|formaction|xlink:href|data|poster|ping)$/i
const SCRIPT_URL = /^(javascript|vbscript):/i
// Browsers drop control characters and spaces from a URL, so `java\nscript:` is still script.
// eslint-disable-next-line no-control-regex -- matching them is the point
const DROPPED = /[\u0000- ]/g
// Tags that run, load or restyle the page by being there.
const UNSAFE_TAG = /^(script|iframe|frame|frameset|object|embed|style|link|meta|base|template)$/i

const isScriptUrl = (value: unknown) =>
  typeof value === 'string' && SCRIPT_URL.test(value.replace(DROPPED, ''))

const warned = new Set<string>()
function warn(what: string) {
  if (process.env.NODE_ENV === 'production' || warned.has(what)) return
  warned.add(what)
  // oxlint-disable-next-line no-console -- dev-only, stripped in production
  console.warn(`[vael-ui] An item's ${what} was left out: it could run code.`)
}

/** An item's `attrs` without markup, script URLs or string event handlers. */
export function safeAttrs(
  attrs: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!attrs) return attrs
  let out: Record<string, unknown> | undefined
  for (const key in attrs) {
    const value = attrs[key]
    const bad =
      MARKUP.test(key) ||
      (URL_ATTR.test(key) && isScriptUrl(value)) ||
      (/^on/i.test(key) && typeof value !== 'function' && !Array.isArray(value))
    if (!bad) continue
    warn(`\`${key}\``)
    out ??= { ...attrs }
    delete out[key]
  }
  return out ?? attrs
}

/** An item's `as`, or `fallback` when it names a tag that runs or loads something. */
export function safeTag<T>(as: T, fallback: string): T | string {
  if (typeof as !== 'string' || !UNSAFE_TAG.test(as)) return as
  warn(`\`as: '${as}'\``)
  return fallback
}
