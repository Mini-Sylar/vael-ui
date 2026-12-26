import * as vue from 'vue'
import { getCurrentInstance, inject, onScopeDispose, provide, watch } from 'vue'
import type { InjectionKey } from 'vue'

type ScopeIds = readonly string[]

interface VNodeLike {
  type?: unknown
  scopeId?: string | null
  slotScopeIds?: string[] | null
  vaporScopeIds?: string[] | null
  patchFlag?: number
  children?: unknown
}
interface InstanceLike {
  vapor?: boolean
  type?: { __scopeId?: string }
  parent?: InstanceLike | null
  vnode?: VNodeLike
  subTree?: VNodeLike
  block?: unknown
  rootScopeIds?: string[] | null
  interopVNode?: VNodeLike | null
}

// A Vapor chain's ids, read in setup: Vue drops `rootScopeIds` once a component is set up.
type VaporIds = Map<InstanceLike, ScopeIds>

const NONE: ScopeIds = []

/** @internal The scope ids a vael-ui component hands to the vael-ui components it renders. */
export const ownerScopeKey: InjectionKey<() => ScopeIds> = Symbol('ui-owner-scope')
// A wrapper's own part selectors, for the vael-ui overlay it renders them in.
const ownerPartsKey: InjectionKey<string> = Symbol('ui-owner-parts')

// The running component in either build: Vapor's getCurrentInstance() never returns a Vapor one.
function current(): InstanceLike | null {
  return ((vue as unknown as { currentInstance?: InstanceLike | null }).currentInstance ??
    getCurrentInstance()) as InstanceLike | null
}

// A dev-only root fragment (a comment beside the root) still counts as a single root, as in Vue.
function singleRoot(tree: VNodeLike): VNodeLike {
  if (
    process.env.NODE_ENV !== 'production' &&
    tree.patchFlag &&
    tree.patchFlag > 0 &&
    tree.patchFlag & 2048 &&
    Array.isArray(tree.children)
  )
    return (tree.children as VNodeLike[]).find((child) => child.type !== vue.Comment) ?? tree
  return tree
}

// The ids a vdom component's root gets: its own, then each parent it is the root of.
function vdomRootIds(
  vnode: VNodeLike | undefined,
  parent: InstanceLike | null | undefined,
): unknown[] {
  const ids: unknown[] = [vnode?.scopeId, vnode?.slotScopeIds]
  while (
    vnode &&
    parent &&
    !parent.vapor &&
    parent.subTree &&
    singleRoot(parent.subTree) === vnode
  ) {
    vnode = parent.vnode
    parent = parent.parent ?? null
    ids.push(vnode?.scopeId, vnode?.slotScopeIds)
  }
  ids.push(vnode?.vaporScopeIds)
  return ids
}

// Whether any id lies on that chain: the same walk, with nothing gathered (most roots have none).
const anyId = (value: unknown) => (Array.isArray(value) ? value.some(Boolean) : !!value)
function hasVdomRootIds(vnode: VNodeLike | undefined, parent: InstanceLike | null | undefined) {
  if (anyId(vnode?.scopeId) || anyId(vnode?.slotScopeIds)) return true
  while (
    vnode &&
    parent &&
    !parent.vapor &&
    parent.subTree &&
    singleRoot(parent.subTree) === vnode
  ) {
    vnode = parent.vnode
    parent = parent.parent ?? null
    if (anyId(vnode?.scopeId) || anyId(vnode?.slotScopeIds)) return true
  }
  return anyId(vnode?.vaporScopeIds)
}

// Each once, in the order found.
const unique = (ids: unknown[]): string[] => [...new Set(ids.flat())].filter(Boolean) as string[]

// A Vapor component's own root ids: set when it is created, or from its vnode inside a vdom parent.
function vaporOwnIds(instance: InstanceLike): ScopeIds {
  if (instance.rootScopeIds) return instance.rootScopeIds
  const vnode = instance.interopVNode
  return vnode ? unique(vdomRootIds(vnode, instance.parent)) : NONE
}

// In Vapor a parent's root is only known once it has rendered: keep each ancestor still rendering.
function readVaporIds(instance: InstanceLike): VaporIds {
  const found: VaporIds = new Map()
  for (let at: InstanceLike | null | undefined = instance; at?.vapor; at = at.parent) {
    const ids = vaporOwnIds(at)
    if (ids.length) found.set(at, ids)
    if (at.parent?.block && at.parent.block !== at) break
  }
  return found
}

// The ids Vue gives this component's root element: its own, then each parent it is the root of.
function rootScopeIds(instance: InstanceLike, vapor: VaporIds | null): string[] {
  if (!vapor) return unique(vdomRootIds(instance.vnode, instance.parent))
  const ids: unknown[] = []
  let child = instance
  ids.push(vapor.get(child))
  while (child.parent?.vapor && child.parent.block === child) {
    child = child.parent
    ids.push(vapor.get(child))
  }
  return unique(ids)
}

// The instance's Vapor ids when it may have any, else null for a vdom one; false when it has none.
function ownIds(instance: InstanceLike): VaporIds | null | false {
  if (!instance.vapor) return hasVdomRootIds(instance.vnode, instance.parent) ? null : false
  const vapor = readVaporIds(instance)
  return vapor.size ? vapor : false
}

/**
 * @internal A teleporting component's owner scope: the scoped-CSS ids its root gets, else the ones
 * of the vael-ui component that rendered it. Stamps them on the given teleported elements, and on
 * the parts inside the first one that match the given selectors (a wrapper's go to the overlay it
 * renders), and passes them on to the vael-ui components inside. Without any, it adds nothing.
 */
export function useOwnerScope(
  ...args: Array<(() => Element | null | undefined) | string>
): () => ScopeIds {
  const instance = current()
  const inherited = inject(ownerScopeKey, null)
  const ids = instance ? ownIds(instance) : false
  if (ids === false && !inherited?.().length) return () => NONE
  const resolve = (): ScopeIds => {
    const own = instance && ids !== false ? rootScopeIds(instance, ids) : NONE
    return own.length ? own : (inherited?.() ?? NONE)
  }
  provide(ownerScopeKey, resolve)
  const targets = args.filter((arg) => typeof arg === 'function')
  const selectors = args.filter((arg) => typeof arg === 'string')
  if (!targets.length) {
    if (selectors.length) provide(ownerPartsKey, selectors.join(','))
    return resolve
  }
  const given = inject(ownerPartsKey, '')
  if (given) provide(ownerPartsKey, '')
  const parts = [...selectors, given].filter(Boolean).join(',')
  let observer: MutationObserver | undefined
  let observed: Element | null | undefined
  watch(
    () => targets.map((target) => target()),
    (els) => {
      const ids = resolve()
      for (const el of els) if (el) stampScope(el, ids)
      if (!parts || els[0] === observed) return
      observer?.disconnect()
      observed = els[0]
      if (!observed) return
      stampParts(observed, parts, ids)
      // Parts that mount later (a row, a footer behind v-if) get them as they arrive.
      observer ??= new MutationObserver((records) => {
        const now = resolve()
        for (const record of records)
          for (const node of record.addedNodes)
            if (node.nodeType === 1) stampParts(node as Element, parts, now)
      })
      observer.observe(observed, { childList: true, subtree: true })
    },
    { flush: 'sync' },
  )
  if (parts) onScopeDispose(() => observer?.disconnect())
  return resolve
}

function stampParts(root: Element, selector: string, ids: ScopeIds) {
  if (!ids.length) return
  if (root.matches(selector)) stampScope(root, ids)
  for (const el of root.querySelectorAll(selector)) stampScope(el, ids)
}

/**
 * @internal A multi-root component's outer element (the one that takes `class`): stamps it with the
 * scoped-CSS ids Vue gives a single root and skips a fragment's. Without any, it adds nothing.
 */
export function useRootScope(target: () => Element | null | undefined) {
  const instance = current()
  const ids = instance ? ownIds(instance) : false
  if (!instance || ids === false) return
  // Post flush: in Vapor a parent's root is only known once it has rendered.
  watch(target, (el) => el && stampScope(el, rootScopeIds(instance, ids)), { flush: 'post' })
}

/** @internal Hands these ids, and no others, to the vael-ui components inside: a shared host's entry. */
export function provideOwnerScope(ids: () => ScopeIds | undefined) {
  provide(ownerScopeKey, () => ids() ?? NONE)
}

/** @internal The calling component's own scoped-CSS id, when called in its setup: `openDialog()`. */
export function callerScopeIds(): ScopeIds | undefined {
  const id = current()?.type?.__scopeId
  return id ? [id] : undefined
}

/** @internal Puts each id on `el` as Vue does: an empty attribute. */
export function stampScope(el: Element, ids: ScopeIds) {
  for (const id of ids) if (!el.hasAttribute(id)) el.setAttribute(id, '')
}

/** @internal Takes ids off `el`, keeping the ones in `keep`. */
export function unstampScope(el: Element, ids: ScopeIds, keep: ScopeIds = NONE) {
  for (const id of ids) if (!keep.includes(id)) el.removeAttribute(id)
}

/** @internal The scoped-CSS ids an element carries from its template: a `v-tooltip` target's. */
export function elementScopeIds(el: Element): ScopeIds {
  let ids: string[] | undefined
  for (const { name } of el.attributes) if (name.startsWith('data-v-')) (ids ??= []).push(name)
  return ids ?? NONE
}

const CARRIER = 'data-ui-scope'
const INHERITED = [
  'color',
  'direction',
  'font-family',
  'font-feature-settings',
  'font-size',
  'font-style',
  'font-variant-numeric',
  'font-weight',
  'letter-spacing',
  'line-height',
  'text-align',
  'text-transform',
  'white-space',
]

// The scoped-CSS ids on the elements around `el`: what its `:deep()` rules match through.
function ancestorScopeIds(el: Element): ScopeIds {
  let ids: string[] | undefined
  for (let node = el.parentElement; node; node = node.parentElement)
    for (const { name } of node.attributes)
      if (name.startsWith('data-v-') && !ids?.includes(name)) (ids ??= []).push(name)
  return ids ?? NONE
}

// The scopes of the ConfigProviders around `el`, outermost first, as a teleported overlay lists them.
// The nearest light or dark is the one that counts.
function themeScopes(el: Element): string {
  let scopes = ''
  for (let node: Element | null = el; node; node = node.parentElement) {
    const own = node.getAttribute('data-ui-theme')
    if (!own) continue
    const outer = / (light|dark)\b/.test(scopes) ? own.replace(/ (light|dark)\b/g, '') : own
    scopes = scopes ? `${outer} ${scopes}` : outer
  }
  return scopes
}

// `line-height: 1.5` hands down the 1.5, not the px it makes here: smaller text inside sets its own.
function lineHeight(el: Element, px: string): string {
  const set = el.computedStyleMap?.().get('line-height')?.toString()
  if (set) return set
  return `${Number.parseFloat(px) / Number.parseFloat(getComputedStyle(el).fontSize) || 'normal'}`
}

/** @internal Puts a copy of `source` in `<body>` inside a `display: contents` carrier of the ids
 * around `source`, so the page's scoped and `:deep()` rules still reach it, its theme, and its text
 * styles. */
export function appendToBody(copy: Element, source: Element) {
  const ids = ancestorScopeIds(source)
  // The text styles its page hands down, where they aren't `<body>`'s: on the carrier, so the
  // copy's own CSS still wins.
  const parent = source.parentElement ?? source
  const [around, body] = [parent, document.body].map((el) => getComputedStyle(el))
  const text = INHERITED.map((prop) => [prop, around!.getPropertyValue(prop)] as const).filter(
    ([prop, value]) => value !== body!.getPropertyValue(prop),
  )
  const theme = themeScopes(source)
  if (!ids.length && !text.length && !theme) return void document.body.appendChild(copy)
  const carrier = document.createElement('div')
  carrier.setAttribute(CARRIER, '')
  carrier.style.display = 'contents'
  if (theme) carrier.setAttribute('data-ui-theme', theme)
  for (const [prop, value] of text)
    carrier.style.setProperty(prop, prop === 'line-height' ? lineHeight(parent, value) : value)
  stampScope(carrier, ids)
  carrier.appendChild(copy)
  document.body.appendChild(carrier)
}

/** @internal Removes a copy put in `<body>` by `appendToBody`, with its carrier. */
export function removeFromBody(copy: Element) {
  const carrier = copy.parentElement
  copy.remove()
  if (carrier?.hasAttribute(CARRIER) && !carrier.firstChild) carrier.remove()
}
