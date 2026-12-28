// The Vapor attrs spread's rules (vaporAttrs.ts), and its server form: Vue's server renderer reads
// `getSSRProps`, and its build has no Vapor runtime to import. The Vapor server build swaps
// vaporAttrs for this file (vapor-ui's tsdown config).

/** @internal */
export type SpreadAttrs = Record<string, unknown>
type Modifiers = Record<string, boolean | undefined> | undefined

// The modifiers name the keys the element binds itself, lower-cased (`oninput` for `@input`).
const owned = new Map<string, Set<string>>()
/** @internal */
export function ownKeys(modifiers: Modifiers): Set<string> {
  const id = modifiers ? Object.keys(modifiers).join('.') : ''
  let keys = owned.get(id)
  if (!keys) owned.set(id, (keys = new Set(id ? id.split('.') : [])))
  return keys
}

/** @internal The element's own bindings win, as they do after a spread: their keys are left out. */
export function restAttrs(attrs: SpreadAttrs | null | undefined, own: Set<string>) {
  let out: SpreadAttrs | null = null
  for (const key in attrs) if (!own.has(key.toLowerCase())) (out ??= {})[key] = attrs[key]
  return out
}

/** @internal The server form: the same attrs, in the HTML. */
export const vSpreadAttrs = {
  getSSRProps: ({ value, modifiers }: { value: SpreadAttrs; modifiers?: Modifiers }) =>
    restAttrs(value, ownKeys(modifiers)) ?? {},
}
