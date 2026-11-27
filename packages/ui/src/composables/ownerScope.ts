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
  scopeId?: string | null
  slotScopeIds?: string[] | null
}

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

function push(ids: string[], scopeId?: string | null, slotIds?: string[] | null) {
  if (scopeId && !ids.includes(scopeId)) ids.push(scopeId)
  if (slotIds) for (const id of slotIds) if (!ids.includes(id)) ids.push(id)
}

// A dev-only root fragment (a comment beside the root) still counts as a single root.
function singleRoot(tree: VNodeLike): VNodeLike {
  if (tree.patchFlag && tree.patchFlag > 0 && tree.patchFlag & 2048 && Array.isArray(tree.children))
    return (tree.children as VNodeLike[]).find((child) => child.type !== vue.Comment) ?? tree
  return tree
}

// The ids Vue gives this component's root element: its own, then each parent it is the root of.
function rootScopeIds(instance: InstanceLike): string[] {
  const ids: string[] = []
  if (instance.vapor) {
    let child = instance
    push(ids, child.scopeId, child.slotScopeIds)
    while (child.parent?.vapor && child.parent.block === child) {
      child = child.parent
      push(ids, child.scopeId, child.slotScopeIds)
    }
    return ids
  }
  let vnode = instance.vnode
  let parent = instance.parent
  push(ids, vnode?.scopeId, vnode?.slotScopeIds)
  while (
    vnode &&
    parent &&
    !parent.vapor &&
    parent.subTree &&
    singleRoot(parent.subTree) === vnode
  ) {
    vnode = parent.vnode
    parent = parent.parent ?? null
    push(ids, vnode?.scopeId, vnode?.slotScopeIds)
  }
  if (vnode?.vaporScopeIds) push(ids, null, vnode.vaporScopeIds)
  return ids
}

// In Vapor a parent's root is only known once it has rendered: any ancestor still rendering may count.
function mayInherit(instance: InstanceLike): boolean {
  if (!instance.vapor) return rootScopeIds(instance).length > 0
  for (let at: InstanceLike | null | undefined = instance; at?.vapor; at = at.parent) {
    if (at.scopeId || at.slotScopeIds?.length) return true
    if (at.parent?.block && at.parent.block !== at) return false
  }
  return false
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
  if (!(instance && mayInherit(instance)) && !inherited?.().length) return () => NONE
  const resolve = (): ScopeIds => {
    const own = instance ? rootScopeIds(instance) : NONE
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
  if (!instance || !mayInherit(instance)) return
  // Post flush: in Vapor a parent's root is only known once it has rendered.
  watch(target, (el) => el && stampScope(el, rootScopeIds(instance)), { flush: 'post' })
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

// The scoped-CSS ids on the elements around `el`: what its `:deep()` rules match through.
function ancestorScopeIds(el: Element): ScopeIds {
  let ids: string[] | undefined
  for (let node = el.parentElement; node; node = node.parentElement)
    for (const { name } of node.attributes)
      if (name.startsWith('data-v-') && !ids?.includes(name)) (ids ??= []).push(name)
  return ids ?? NONE
}

/** @internal Puts a copy of `source` in `<body>` inside a `display: contents` carrier of the ids
 * around `source`, so the page's scoped and `:deep()` rules still reach it. */
export function appendToBody(copy: Element, source: Element) {
  const ids = ancestorScopeIds(source)
  if (!ids.length) return void document.body.appendChild(copy)
  const carrier = document.createElement('div')
  carrier.setAttribute(CARRIER, '')
  carrier.style.display = 'contents'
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
