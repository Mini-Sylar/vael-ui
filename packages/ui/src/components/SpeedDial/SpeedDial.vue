<template>
  <div
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-direction="facing"
    :data-state="open ? 'open' : 'closed'"
    @mouseenter="onRootMouseEnter"
    @mouseleave="onRootMouseLeave"
  >
    <div
      :id="menuId"
      ref="listEl"
      :class="actionsPart.class"
      :style="actionsPart.style"
      :data-ui-list="listMarker"
      :role="open ? 'menu' : undefined"
      :aria-label="open ? label : undefined"
      :aria-orientation="open ? orientationFor(facing) : undefined"
      :data-motion="props.motion ? undefined : 'off'"
      @keydown="onKeydown"
    >
      <TransitionGroup appear v-bind="actionsTransition">
        <Button
          v-for="(item, i) in visibleItems"
          :key="item.value ?? item.label"
          type="button"
          variant="secondary"
          size="md"
          icon
          pill
          role="menuitem"
          :class="uiParts.action.class"
          :style="[uiParts.action.style, actionStyle(i)]"
          :disabled="item.disabled"
          :aria-label="item.label"
          @click="selectItem(item)"
        >
          <slot name="item" :item="item" :index="i">
            <component :is="item.icon" v-if="item.icon" />
          </slot>
        </Button>
      </TransitionGroup>
    </div>

    <Button
      ref="triggerRef"
      type="button"
      variant="primary"
      size="lg"
      icon
      pill
      :class="uiParts.trigger.class"
      :style="uiParts.trigger.style"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="menu"
      :aria-controls="open ? menuId : undefined"
      :aria-label="label"
      @click="onTriggerClick"
    >
      <span ref="iconEl" :class="uiParts.icon.class" :style="uiParts.icon.style" aria-hidden="true">
        <slot name="icon" :open="open">
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none">
            <path
              d="M8 2v12M2 8h12"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
        </slot>
      </span>
    </Button>
  </div>
</template>

<script lang="ts">
import type { Component } from 'vue'
import type { UiPartValue } from '../../classes'

/** A corner the actions arc toward, on a quarter circle of `radius`. */
export type SpeedDialCorner = 'up-left' | 'up-right' | 'down-left' | 'down-right'
export type SpeedDialDirection =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | SpeedDialCorner
  | 'quarter-circle'
export type SpeedDialTriggerMode = 'click' | 'hover'

// Field names mirror Menu's MenuItemData (label/icon/value/disabled/onSelect) to allow shared item arrays.
export interface SpeedDialItem {
  label: string
  /** Any component, sized to a `1em` box. SpeedDial renders it inside an icon-only Button. */
  icon?: Component
  value?: string
  disabled?: boolean
  onSelect?: () => void
}

export interface SpeedDialProps<T extends SpeedDialItem = SpeedDialItem> {
  /** Actions to fan out, one icon button each. */
  items: ReadonlyArray<T>
  /**
   * Which way the actions fan out from the trigger, on screen: `'left'` is left on a right-to-left
   * page too. A corner (`'up-left'`, `'up-right'`, `'down-left'`, `'down-right'`) lays them on a
   * quarter circle of `radius`, from straight up or down round to that side. `'quarter-circle'`
   * is `'up-left'`. Against an edge of the screen or of a box that clips it, where the actions
   * wouldn't fit, the dial opens the other way.
   * @default 'up'
   */
  direction?: SpeedDialDirection
  /** What opens the dial. `'hover'` only responds to hover-capable pointers; click always works too. @default 'click' */
  openOn?: SpeedDialTriggerMode
  /** Disables the trigger and blocks interaction. @default false */
  disabled?: boolean
  /** Closes the dial when you select an action; `false` keeps it open. @default true */
  closeOnSelect?: boolean
  /** Accessible name for both the trigger button and the action `role="menu"`. @default 'Actions' */
  ariaLabel?: string
  /** Arc radius in pixels, for a corner `direction`. @default 96 */
  radius?: number
  /**
   * How the actions fan out and back, and the icon turns. `false` shows them and turns the icon
   * at once. An object animates the actions your way (values for `action`, `stagger`, or `enter` /
   * `leave` hooks for your own library) and the other parts by state: `{ states: { open: { icon:
   * { rotate: 135 } }, hover: { trigger: { scale: '1.06' } } } }`. On a corner, `translate:
   * 'var(--ui-speed-dial-home)'` puts an action on the trigger: in `initial` it flies out from
   * there, in `exit` it flies back in.
   * @default true
   */
  motion?: SpeedDialMotion
  /** Class and style overrides for each part. */
  ui?: Partial<{
    root: UiPartValue
    trigger: UiPartValue
    action: UiPartValue
    /** The icon inside the trigger, around the `#icon` slot. */
    icon: UiPartValue
  }>
}

/** Where an action sits on the arc toward `corner`, px from the trigger's centre. */
export function quarterCirclePoint(
  index: number,
  total: number,
  radius: number,
  corner: SpeedDialCorner = 'up-left',
): { x: number; y: number } {
  const t = total <= 1 ? 0 : index / (total - 1)
  // From straight up (or down) at the first action round to the side at the last.
  const angle = (t * Math.PI) / 2
  const side = corner.endsWith('left') ? -1 : 1
  const vertical = corner.startsWith('up') ? -1 : 1
  return { x: side * Math.sin(angle) * radius, y: vertical * Math.cos(angle) * radius }
}

/** The corner an arc `direction` opens toward; a straight one has none. */
function cornerOf(direction: SpeedDialDirection): SpeedDialCorner | undefined {
  if (direction === 'quarter-circle') return 'up-left'
  return direction.includes('-') ? (direction as SpeedDialCorner) : undefined
}
</script>

<!--
  Real Button instances (icon + pill) for trigger and actions.
  No floating-ui: fixed-offset CSS translate + custom property.
  Reuses useLayer (topmost Escape) and useMenu (roving-tabindex/arrows).
  Outside-click/Escape hand-rolled (avoid usePopover's dead positioning code).
  Comments outside template to avoid DOM nodes in production.
-->
<script setup lang="ts" generic="T extends SpeedDialItem = SpeedDialItem">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import { useListeners } from '../../composables/listen'
import './SpeedDial.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  nextTick,
  onMounted,
  onScopeDispose,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import Button from '../Button/Button.vue'
import { useLayer } from '../../composables/useLayerStack'
import { useMenu } from '../../composables/useMenu'
import { useClassMerge, resolveUiPart } from '../../classes'
import { useThemedUi } from '../../theme'
import { withProviderDefaults } from '../../config'
import { ssrDocument } from '../../ssr'
import { useMessages, speedDialMessages } from '../../messages'
import { fragmentList, useComponentList } from '../../motion/useMotion'
import { useMotionStyle } from '../../motion/context'
import { useStateMotion } from '../../motion/useStateMotion'
import type { SpeedDialMotion } from '../../motion/types'

const rawProps = withDefaults(
  defineProps<
    SpeedDialProps<T> & {
      /** Whether the actions are shown. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs<'disabled' | 'onSelect'>
  >(),
  {
    open: undefined,
    direction: 'up',
    openOn: 'click',
    disabled: false,
    closeOnSelect: true,
    ariaLabel: undefined,
    radius: 96,
    motion: undefined,
  },
)
const open = useModelProp<boolean>(
  rawProps,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
const props = withProviderDefaults(rawProps, { motion: true })

const emit = defineEmits<{
  /** Fires when you click an action. */
  select: [item: T]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

defineSlots<{
  /** Replaces the trigger's plus icon. */
  icon(props: { open: boolean }): unknown
  /** Custom content for each action button. Unset, the button shows the item's `icon`. */
  item(props: { item: T; index: number }): unknown
}>()

const visibleItems = computed(() => (open.value ? props.items : []))

const messages = useMessages({ speedDial: speedDialMessages })
const label = computed(() => props.ariaLabel ?? messages.value.speedDial.label)
const menuId = useId()

// Yours (an object, or a shared style): actions come and go on the motion system, held where they
// fanned out to as they leave. Otherwise the built-in CSS fan.
const style = useMotionStyle()
const listMotion =
  (typeof rawProps.motion === 'object' || style?.value?.speedDial || style?.value?.list) &&
  props.motion !== false
    ? useComponentList(() => rawProps.motion, {
        key: 'speedDial',
        part: 'action',
        name: 'SpeedDial',
        look: { opacity: 0, scale: '0.9' },
        leaving: 'hold',
      })
    : undefined
// The actions render with no wrapper of their own, so the list engine's marker goes on the menu.
const actions = computed(() => fragmentList(listMotion))
const listMarker = computed(() => actions.value.marker)
const actionsTransition = computed(() =>
  listMotion ? actions.value.transition : { name: 'ui-speed-dial-action', css: !!props.motion },
)

function orientationFor(direction: SpeedDialDirection): 'vertical' | 'horizontal' | undefined {
  if (direction === 'up' || direction === 'down') return 'vertical'
  if (direction === 'left' || direction === 'right') return 'horizontal'
  // The arc runs both ways, so neither orientation is accurate.
  return undefined
}

// Items are ordered nearest-to-farthest from the trigger; +1 moves away from it.
// An arc runs from straight above (or below) the trigger round to its side.
const ARROW_STEPS: Record<'up' | 'down' | 'left' | 'right', Partial<Record<string, 1 | -1>>> = {
  up: { ArrowUp: 1, ArrowDown: -1 },
  down: { ArrowDown: 1, ArrowUp: -1 },
  left: { ArrowLeft: 1, ArrowRight: -1 },
  right: { ArrowRight: 1, ArrowLeft: -1 },
}
function arrowSteps(direction: SpeedDialDirection): Partial<Record<string, 1 | -1>> {
  const corner = cornerOf(direction)
  if (!corner) return ARROW_STEPS[direction as keyof typeof ARROW_STEPS]
  const [vertical, side] = corner.split('-') as ['up' | 'down', 'left' | 'right']
  // Away from the start: toward the side, and back from the way it first went.
  return { ...ARROW_STEPS[side], ...ARROW_STEPS[vertical === 'up' ? 'down' : 'up'] }
}

// The space the dial has: the screen, cut down by every ancestor that clips it.
function boundsOf(el: Element) {
  const bounds = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
  for (let box = el.parentElement; box; box = box.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(box)
    if (overflowX === 'visible' && overflowY === 'visible') continue
    const rect = box.getBoundingClientRect()
    bounds.left = Math.max(bounds.left, rect.left)
    bounds.top = Math.max(bounds.top, rect.top)
    bounds.right = Math.min(bounds.right, rect.right)
    bounds.bottom = Math.min(bounds.bottom, rect.bottom)
  }
  return bounds
}
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' } as const
type Way = keyof typeof OPPOSITE
// Your direction, each axis turned round where the actions wouldn't fit and the other side has
// more room, as a popover flips. Decided as it opens, and kept until it next opens.
function fitting(): SpeedDialDirection {
  const el = triggerRef.value?.el
  if (!el) return props.direction
  const at = el.getBoundingClientRect()
  const bounds = boundsOf(el)
  const room: Record<Way, number> = {
    up: at.top - bounds.top,
    down: bounds.bottom - at.bottom,
    left: at.left - bounds.left,
    right: bounds.right - at.right,
  }
  const corner = cornerOf(props.direction)
  // How far the actions reach past the trigger: the arc's radius, or the row with its gaps.
  const reach = (way: Way) =>
    corner
      ? props.radius
      : props.items.length * ((way === 'up' || way === 'down' ? at.height : at.width) + 8) + 12
  const turn = (way: Way): Way =>
    room[way] < reach(way) && room[OPPOSITE[way]] > room[way] ? OPPOSITE[way] : way
  if (!corner) return turn(props.direction as Way)
  const [vertical, side] = corner.split('-') as [Way, Way]
  const turned = `${turn(vertical)}-${turn(side)}` as SpeedDialCorner
  return turned === corner ? props.direction : turned
}
const turned = shallowRef<SpeedDialDirection>()
const facing = computed(() => turned.value ?? props.direction)

const STAGGER_STEP_MS = 40
function actionStyle(index: number): Record<string, string> {
  const style: Record<string, string> = { '--ui-speed-dial-action-index': String(index) }
  const corner = cornerOf(facing.value)
  if (corner) {
    const { x, y } = quarterCirclePoint(index, props.items.length, props.radius, corner)
    style['--ui-speed-dial-x'] = `${x}px`
    style['--ui-speed-dial-y'] = `${y}px`
  }
  return style
}
// 40ms stagger step baked into style.css's transition-delay calc()
void STAGGER_STEP_MS

const root = useTemplateRef<HTMLElement>('root')
const listEl = useTemplateRef<HTMLElement>('listEl')
const triggerRef = useTemplateRef<InstanceType<typeof Button>>('triggerRef')
const iconEl = useTemplateRef<HTMLElement>('iconEl')

function focusTrigger() {
  triggerRef.value?.el?.focus()
}

// Set when a hover opened the dial and no pointer click on the trigger has landed since.
let openedByHover = false
// Set by a trigger click (pointer or keyboard); a hover or v-model open leaves focus where it is.
let focusOnOpen = false

function openDial() {
  if (props.disabled) return
  open.value = true
}
function closeDial() {
  open.value = false
}
function toggleDial() {
  if (props.disabled) return
  open.value = !open.value
}
function onTriggerClick(event: MouseEvent) {
  // With openOn="hover", reaching the trigger opens the dial just before the
  // natural click lands on it; that first pointer click keeps it open instead
  // of toggling it straight back shut. Keyboard clicks (detail 0) still toggle.
  if (open.value && openedByHover && event.detail > 0) {
    openedByHover = false
    return
  }
  focusOnOpen = !open.value
  toggleDial()
}

function selectItem(item: T) {
  if (item.disabled) return
  emit('select', item)
  item.onSelect?.()
  if (props.closeOnSelect) {
    // Return focus to trigger (like Menu); actions unmount after leave transition.
    closeDial()
    focusTrigger()
  }
}

// useMenu handles roving-tabindex/arrows; onSelect unwired (clicks via @click).
const { onKeydown: onMenuKeydown, focusFirst, focusItem, initRoving } = useMenu({ listEl })

// Arrow keys follow the visual direction; useMenu's vertical-only mapping would
// send ArrowUp toward the trigger on an upward dial and ignore Left/Right.
function onKeydown(event: KeyboardEvent) {
  // Tab leaves the menu, so it closes (APG menu button); focus moves on as usual.
  if (event.key === 'Tab') return closeDial()
  const step = arrowSteps(facing.value)[event.key]
  if (!step) {
    if (!event.key.startsWith('Arrow')) onMenuKeydown(event)
    return
  }
  const items = Array.from(
    listEl.value?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [],
  ).filter((el) => el.getAttribute('aria-disabled') !== 'true')
  if (items.length === 0) return
  event.preventDefault()
  const current = items.indexOf(document.activeElement as HTMLElement)
  const from = current === -1 ? (step > 0 ? -1 : 0) : current
  focusItem(items[(from + step + items.length) % items.length])
}

// Before the actions render, so they come out the right way from the first frame.
watch(open, (value) => value && (turned.value = fitting()), { flush: 'sync' })
watch(
  () => props.direction,
  () => (turned.value = open.value ? fitting() : undefined),
)
// Focus first action on a click open (Menu pattern); other opens only set the roving tab stop.
watch(open, (value) => {
  const focus = focusOnOpen
  focusOnOpen = false
  if (value) nextTick(() => (focus ? focusFirst() : initRoving()))
  else openedByHover = false
})

// useLayer ensures Escape applies only to topmost open layer.
const layer = useLayer({ overlay: true })
watch(open, (value) => (value ? layer.push() : layer.pop()), { flush: 'post' })
onMounted(() => {
  if (!open.value) return
  layer.push()
  turned.value = fitting()
})
onScopeDispose(() => layer.pop())

function isOutside(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false
  return !root.value?.contains(target)
}

useListeners(() => (open.value ? ssrDocument() : undefined), {
  pointerdown: [
    (event: PointerEvent) => {
      if (!layer.isTopmost()) return
      if (isOutside(event.target)) closeDial()
    },
    true,
  ],
  focusin: [
    (event: FocusEvent) => {
      if (!layer.isTopmost()) return
      const target = event.target
      // Safari focuses the box around a pressed button, not the button.
      if (isOutside(target) && !(target as Node).contains(root.value)) closeDial()
    },
    true,
  ],
  keydown: [
    (event: KeyboardEvent) => {
      if (!layer.isTopmost()) return
      if (event.key !== 'Escape') return
      event.preventDefault()
      // Focus returns only from inside; a hover open never took it.
      const hadFocus = root.value?.contains(document.activeElement)
      closeDial()
      if (hadFocus) focusTrigger()
    },
    true,
  ],
})

// Hover only on real hover-capable pointers (not touch synthetic mouseenter).
function canHoverOpen(): boolean {
  if (props.openOn !== 'hover' || props.disabled) return false
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
  )
}
const HOVER_CLOSE_DELAY = 200
let hoverCloseTimer: ReturnType<typeof setTimeout> | undefined
function onRootMouseEnter() {
  if (!canHoverOpen()) return
  clearTimeout(hoverCloseTimer)
  if (!open.value) openedByHover = true
  open.value = true
}
function onRootMouseLeave() {
  if (props.openOn !== 'hover') return
  clearTimeout(hoverCloseTimer)
  hoverCloseTimer = setTimeout(() => {
    open.value = false
  }, HOVER_CLOSE_DELAY)
}
onScopeDispose(() => clearTimeout(hoverCloseTimer))

// Its parts' states (`open`, and hover, press and focus on the trigger), once customised.
const parts = useStateMotion({
  key: 'speedDial',
  list: true,
  mainPart: 'trigger',
  motion: () => props.motion,
  parts: () => ({ root: root.value, trigger: triggerRef.value?.el, icon: iconEl.value }),
  states: () => ({ open: open.value, disabled: props.disabled }),
})
// A state of yours that moves the icon takes over its built-in turn.
const ownIcon = computed(() => {
  const own = rawProps.motion
  const states =
    (typeof own === 'object' && own.states) || (own !== false && style?.value?.speedDial?.states)
  return !!states && Object.values(states).some((state) => !!state && 'icon' in state)
})

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.speedDial,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-speed-dial',
    props.disabled && 'ui-speed-dial--disabled',
    !props.motion && 'ui-speed-dial--no-motion',
    ownIcon.value && 'ui-speed-dial--own-icon',
  ),
)
const actionsPart = computed(() => resolveUiPart(cx, undefined, 'ui-speed-dial-actions'))
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    trigger: resolveUiPart(cx, ui?.trigger, 'ui-speed-dial-trigger'),
    action: resolveUiPart(cx, ui?.action, 'ui-speed-dial-action'),
    icon: resolveUiPart(cx, ui?.icon, 'ui-speed-dial-trigger-icon'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Action list element (`role="menu"`). */
  listEl,
  /** Trigger icon wrapper. Turns 45deg while open, unless a state of yours moves it. */
  iconEl,
  /** Its parts by name (`root`, `trigger`, `icon`), for your own animation. */
  get parts() {
    return parts()
  },
  /** Shows the actions. No-op while `disabled`. */
  open: openDial,
  /** Hides the actions. */
  close: closeDial,
  /** Shows or hides the actions. No-op while `disabled`. */
  toggle: toggleDial,
})
</script>
