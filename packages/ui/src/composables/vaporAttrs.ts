// Vapor only, put in by generate-vapor.mjs for `v-bind="…"` on an element that binds its own keys
// too. Vapor sends every binding of such an element through one generic patch, again on each
// change; this patches the spread alone and leaves the element's own bindings their direct setters.
// The server build uses attrsSpread.ts instead.
import { renderEffect, setDynamicProps } from 'vue'
import type { VaporDirective } from 'vue'
import { ownKeys, restAttrs } from './attrsSpread'
import type { SpreadAttrs } from './attrsSpread'

/** @internal An attrs spread on an element that binds its own keys, patched on its own. */
export const vSpreadAttrs: VaporDirective<Element, SpreadAttrs> = (el, source, _arg, modifiers) => {
  const own = ownKeys(modifiers)
  let patched = false
  renderEffect(() => {
    const attrs = restAttrs(source!(), own)
    // Nothing yet, nothing to clear: no patch at all, the usual case.
    if (!attrs && !patched) return
    patched = true
    setDynamicProps(el, [attrs ?? {}])
  })
}
