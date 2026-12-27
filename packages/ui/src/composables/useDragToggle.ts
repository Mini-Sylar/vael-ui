import { shallowRef, toValue } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { itemsIn } from './dragDom'
import type { ElRef } from './dom'
import { canStart, startDragToggle } from './dragToggle'
import { useListeners } from './listen'

// Press a toggle and drag across the others: each takes the state the first is switching to, and
// going back puts back the ones left behind, as a mail list's checkboxes do. The same drag the
// built-in Checkbox and Switch do for boxes sharing a `name`, for toggles of your own: chips, the
// hours of a day, a column of days. Items keep their own click and keys; this adds the drag.
// A mouse or pen only: a swipe on a touch screen still scrolls.

export interface UseDragToggleOptions<K = number> {
  /** The box the toggles are in. */
  el: ElRef<HTMLElement | null>
  /**
   * A CSS selector for the toggles at any depth in the box, in the order a drag fills them.
   * Default: the box's children. One that's `disabled` or `aria-disabled="true"` is skipped.
   */
  items?: MaybeRefOrGetter<string | undefined>
  /** What identifies an item, read from its element: `(el) => el.dataset.day`. Default: its position. */
  getKey?: (el: Element, index: number) => K
  /** The keys of the items that are on. Yours: their own clicks write it too. */
  selected: Ref<K[]>
  /** Ignores the pointer. */
  disabled?: MaybeRefOrGetter<boolean>
}

export interface UseDragToggleReturn {
  /** Whether a drag is under way, from the moment it reaches a second item. */
  isDragging: Ref<boolean>
}

const off = (el: Element) => el.matches(':disabled, [aria-disabled="true"]')

export function useDragToggle<K = number>(options: UseDragToggleOptions<K>): UseDragToggleReturn {
  const isDragging = shallowRef(false)

  function itemsOf(box: HTMLElement): Element[] {
    const selector = toValue(options.items)
    return selector ? [...box.querySelectorAll(selector)] : itemsIn(box)
  }

  function onPointerdown(event: PointerEvent) {
    const box = options.el.value
    if (!box || toValue(options.disabled) || !canStart(event)) return
    const all = itemsOf(box)
    const items = all.filter((el) => !off(el))
    const itemOf = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null
      for (let el: Element | null = target; el && el !== box; el = el.parentElement)
        if (items.includes(el)) return el
      return null
    }
    const first = itemOf(event.target)
    if (!first) return
    const keys = new Map(all.map((el, i) => [el, options.getKey ? options.getKey(el, i) : i]))
    const isOn = (el: Element) => options.selected.value.includes(keys.get(el) as K)
    startDragToggle(
      event,
      first,
      {
        items,
        itemOf,
        isOn,
        // One new array per move, and none when nothing changed.
        apply: (changes) => {
          if (!changes.some(([el, on]) => isOn(el) !== on)) return
          const next = new Set(options.selected.value)
          for (const [el, on] of changes) {
            const key = keys.get(el) as K
            if (on) next.add(key)
            else next.delete(key)
          }
          options.selected.value = [...next]
        },
        onActive: (active) => (isDragging.value = active),
      },
      !isOn(first),
    )
  }

  useListeners(() => options.el.value, { pointerdown: onPointerdown })
  return { isDragging }
}
