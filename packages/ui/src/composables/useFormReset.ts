import { onBeforeUnmount, onMounted, useAttrs } from 'vue'
import type { Ref } from 'vue'

/**
 * @internal A `<form>` reset puts the control's model back to its value at mount, as a native
 * input goes back to its default. The form is the one a `form` attribute names, else the ancestor.
 */
export function useFormReset<T>(
  model: Ref<T>,
  el: () => Element | null | undefined,
  /** Clears state the model doesn't hold, like typed text. */
  onReset?: () => void,
): void {
  const attrs = useAttrs()
  let initial: T
  let form: HTMLFormElement | null = null
  const copy = (value: T) => (Array.isArray(value) ? ([...value] as T) : value)
  const reset = () => {
    model.value = copy(initial)
    onReset?.()
  }
  onMounted(() => {
    form = formOf(el(), attrs.form)
    if (!form) return
    initial = copy(model.value)
    form.addEventListener('reset', reset)
  })
  onBeforeUnmount(() => form?.removeEventListener('reset', reset))
}

/** @internal The form a control belongs to, as the browser decides it for a native input. */
export function formOf(el: Element | null | undefined, id: unknown): HTMLFormElement | null {
  if (!el) return null
  if (typeof id !== 'string' || !id) return el.closest('form')
  const owner = (el.getRootNode() as Document | ShadowRoot).getElementById?.(id)
  return owner instanceof HTMLFormElement ? owner : null
}
