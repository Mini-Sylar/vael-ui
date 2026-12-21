import {
  type Component,
  type ComputedRef,
  type InjectionKey,
  computed,
  effectScope,
  inject,
  markRaw,
  reactive,
  watch,
} from 'vue'
import { isClient } from '@vueuse/core'
import { callerScopeIds } from './ownerScope'
import type { ComponentProps } from 'vue-component-type-helpers'
import type { DialogProps } from '../components/Dialog/Dialog.vue'
import type { DialogOpenChangeDetails } from './useDialog'

export interface DialogRef<D = unknown, T = unknown> {
  /** Whatever was passed via `openDialog(Component, { data })`. */
  readonly data: D
  /** The real panel element, once mounted — for GSAP/motion-v enter animations, same role as static `<Dialog>`'s exposed `panelEl`. */
  readonly panelEl: HTMLElement | null
  /** The backdrop, once mounted. Same role as static `<Dialog>`'s `overlayEl`; null when `modal` is false. */
  readonly overlayEl: HTMLElement | null
  /** Closes the dialog; `result` is what the opener's `await`/`onClose` receives. */
  close: (result?: T) => void
}

export const dialogRefKey: InjectionKey<DialogRef> = Symbol('ui-dialog-ref')

// Typed access to opened dialog; pairs with openDialog<Data, Result>.
export function useDialogRef<D = unknown, T = unknown>(): DialogRef<D, T> {
  const ref = inject(dialogRefKey)
  if (!ref) {
    throw new Error('useDialogRef() must be called from a component opened via openDialog()')
  }
  return ref as DialogRef<D, T>
}

export interface OpenDialogOptions<D = unknown, T = unknown> extends Partial<DialogProps> {
  /** Available inside the loaded component via `useDialogRef<Data, Result>().data`. */
  data?: D
  /** Rendered into Dialog's real `#footer` slot. */
  footer?: Component
  /** Fires once with whatever `dialogRef.close(result)` passed, or `undefined` on Escape/outside-click/close-button dismissal. */
  onClose?: (result: T | undefined) => void
  /** Same as `<Dialog>`'s `@open-change`: runs before it opens or closes, and `details.cancel()` keeps it as it is. */
  onOpenChange?: (open: boolean, details: DialogOpenChangeDetails) => void
}

export interface OpenDialogHandle<T = unknown> {
  /** Settles the same way `onClose` fires — one or the other, whichever you prefer. */
  result: Promise<T | undefined>
  /** Close imperatively from the opener's side — same effect as the loaded component calling `dialogRef.close()`. */
  close: (result?: T) => void
  /** Same role as static `<Dialog>`'s exposed `panelEl` — null until DialogHost actually mounts it. */
  panelEl: ComputedRef<HTMLElement | null>
  /** Same role as static `<Dialog>`'s `overlayEl`. Null until mounted, and when `modal` is false. */
  overlayEl: ComputedRef<HTMLElement | null>
}

export interface DynamicDialogEntry {
  id: number
  component: Component
  componentProps: Record<string, unknown>
  footer?: Component
  footerProps?: Record<string, unknown>
  dialogProps: Partial<DialogProps>
  data: unknown
  panelEl: HTMLElement | null
  overlayEl: HTMLElement | null
  open: boolean
  pendingResult: unknown
  closeRequested: boolean
  /** Same function returned to the opener as `handle.close` — the injected dialogRef uses it too. */
  close: (result?: unknown) => void
  /** Called on `after-leave`: the exit has finished, so the entry can go. */
  left?: () => void
  /** The opener's scoped-CSS id, when opened in its setup: its `ui` classes reach the panel. */
  scopeIds?: readonly string[]
}

// Only if `after-leave` never comes: the entry goes once its exit has finished, not on a guess.
const EXIT_FALLBACK_MS = 4000

let nextId = 0
const queue = reactive<DynamicDialogEntry[]>([])

// Opens component in <Dialog>; rendered by <DialogHost />.
export function openDialog<
  D = unknown,
  T = unknown,
  C extends Component = Component,
  F extends Component = Component,
>(
  component: C,
  options: OpenDialogOptions<D, T> & {
    props?: ComponentProps<C>
    footer?: F
    footerProps?: ComponentProps<F>
  } = {},
): OpenDialogHandle<T> {
  // One server queue would reach every request; the browser runs this call again on hydration.
  if (!isClient) {
    const none = computed(() => null)
    return { result: Promise.resolve(undefined), close: () => {}, panelEl: none, overlayEl: none }
  }
  const {
    props: componentProps = {},
    footer,
    footerProps = {},
    data,
    onClose,
    ...dialogProps
  } = options
  const id = nextId++
  let settled = false
  let resolveResult!: (value: T | undefined) => void
  const result = new Promise<T | undefined>((resolve) => {
    resolveResult = resolve
  })

  function settle(value: unknown) {
    if (settled) return
    settled = true
    const typed = value as T | undefined
    onClose?.(typed)
    resolveResult(typed)
  }

  const entry = reactive<DynamicDialogEntry>({
    id,
    component: markRaw(component),
    componentProps,
    scopeIds: callerScopeIds(),
    footer: footer ? markRaw(footer) : undefined,
    footerProps,
    dialogProps,
    data,
    panelEl: null,
    overlayEl: null,
    open: true,
    pendingResult: undefined,
    closeRequested: false,
    close: (closeResult) => {
      if (!entry.open || entry.closeRequested) return
      entry.pendingResult = closeResult
      entry.closeRequested = true
    },
  })
  queue.push(entry)

  // Fires on any close path (one settle path either way).
  // Detached so an unmounting opener can't stop it and strand the entry.
  const scope = effectScope(true)
  scope.run(() =>
    watch(
      () => entry.open,
      (isOpen) => {
        if (isOpen) return
        scope.stop()
        settle(entry.pendingResult)
        // Unmounting the entry mid-exit would cut the exit short: it goes on `after-leave`.
        const remove = () => {
          clearTimeout(fallback)
          const i = queue.findIndex((e) => e.id === id)
          if (i !== -1) queue.splice(i, 1)
        }
        const fallback = setTimeout(remove, EXIT_FALLBACK_MS)
        entry.left = remove
      },
    ),
  )

  return {
    result,
    close: entry.close as (result?: T) => void,
    panelEl: computed(() => entry.panelEl),
    overlayEl: computed(() => entry.overlayEl),
  }
}

/**
 * @internal After a host asks its overlay to close: a close that `open-change` or `beforeClose`
 * refused clears the request, so `close()` works again and a later Escape settles with nothing.
 */
export function forgetIfRefused(
  entry: { open: boolean; closeRequested: boolean; pendingResult: unknown },
  isClosing: () => boolean,
  stillOpen: () => boolean = () => entry.open,
) {
  const forget = () => {
    if (!stillOpen() || !entry.open) return
    entry.closeRequested = false
    entry.pendingResult = undefined
  }
  if (!isClosing()) return forget()
  // A guard is still deciding: judge once it has answered.
  const stop = watch(isClosing, (closing) => {
    if (closing) return
    stop()
    forget()
  })
}

export function useDialogQueue() {
  return queue
}

/**
 * Closes every dialog `openDialog` and `confirmAction` opened, as their own `close()` would: each
 * plays its exit, its `result` settles with `undefined`, and a `beforeClose` guard still runs. For
 * logout or an expired session. A `<Dialog>` in your template stays: its `open` is yours.
 */
export function closeAllDialogs(): void {
  for (const entry of queue) entry.close()
}
