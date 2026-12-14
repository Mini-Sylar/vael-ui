<template>
  <BaseTransition v-bind="transitionProps({ name: 'ui-message' }, messageTransition)">
    <div
      v-if="forceMount || open"
      v-show="open"
      ref="root"
      :class="rootPart.class"
      :style="rootPart.style"
      :role="resolvedRole"
      :data-state="isClosing ? 'closing' : 'open'"
      v-bind="attrs"
    >
      <span
        v-if="showIcon"
        :class="uiParts.icon.class"
        :style="uiParts.icon.style"
        aria-hidden="true"
      >
        <slot name="icon">
          <svg
            v-if="STATUS_ICONS[variant]"
            viewBox="0 0 16 16"
            width="15"
            height="15"
            fill="none"
            v-html="STATUS_ICONS[variant]"
          />
        </slot>
      </span>
      <div :class="uiParts.content.class" :style="uiParts.content.style">
        <p v-if="title" :class="uiParts.title.class" :style="uiParts.title.style">{{ title }}</p>
        <div
          v-if="$slots.default"
          :class="uiParts.description.class"
          :style="uiParts.description.style"
        >
          <slot />
        </div>
      </div>
      <div v-if="$slots.actions" :class="uiParts.actions.class" :style="uiParts.actions.style">
        <slot name="actions" />
      </div>
      <button
        v-if="closable"
        type="button"
        :class="uiParts.close.class"
        :style="uiParts.close.style"
        :aria-label="messages.message.dismiss"
        @click="requestClose($event)"
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none">
          <path
            d="M3 3l10 10M13 3L3 13"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </div>
  </BaseTransition>
</template>

<script lang="ts">
import type { UiPartValue } from '../../classes'
import type { BeforeClose, MessageMotion } from '../../motion/types'

/** Why a message closes: its dismiss button, or your code. */
export type MessageCloseReason = 'dismiss' | 'programmatic'

export type MessageVariant = 'default' | 'success' | 'error' | 'warning' | 'info'

export interface MessageOpenChangeDetails {
  event?: Event
  /** Vetoes the close, so the model never flips. */
  cancel: () => void
}

export interface MessageProps {
  /** Bold heading above the default slot content. */
  title?: string
  /** Color variant; sets the icon and border. @default 'default' */
  variant?: MessageVariant
  /** `'bare'` drops the border, background and padding, leaving only the icon and colored text.
   * Use it inline, such as for form field validation, instead of as a standalone banner.
   * @default 'default'
   */
  appearance?: 'default' | 'bare'
  /** Renders the built-in dismiss button. @default false */
  closable?: boolean
  /** Runs before the message closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. `v-model` stays `true` while the promise is pending. */
  beforeClose?: BeforeClose<MessageCloseReason>
  /** Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. It opens and closes with its own motion, as without it. @default false */
  forceMount?: boolean
  /**
   * How it comes and goes. `false` shows and hides it at once. An object moves it your way: values
   * for the `root` part (`{ exit: { root: { opacity: 0, x: 24 } } }`), `{ spring }`, or `enter` /
   * `leave` hooks for your own library. Its space opens as it enters, and closes after it leaves.
   * @default true
   */
  motion?: MessageMotion
  /** Shows the leading status icon (or the `#icon` slot). @default true */
  showIcon?: boolean
  /** Defaults to `'alert'` for `'error'` and `'warning'`, `'status'` otherwise. */
  role?: 'status' | 'alert'
  /** Class and style overrides for each part. */
  ui?: Partial<{
    root: UiPartValue
    icon: UiPartValue
    content: UiPartValue
    title: UiPartValue
    description: UiPartValue
    actions: UiPartValue
    close: UiPartValue
  }>
}
</script>

<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import { watchRendered } from '../../composables/watchRendered'
import './Message.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { BaseTransition, computed, useAttrs, useTemplateRef } from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { useAttrListeners } from '../../composables/forwardedListeners'
import { useMessages, messageMessages } from '../../messages'
import { useClassMerge, resolveUiPart } from '../../classes'
import { useThemedUi } from '../../theme'
import { STATUS_ICONS } from '../internal/statusIcons'
import { getFocusable } from '../../composables/dom'
import { focusIsFromKeyboard } from '../../composables/useFocusVisible'
import { useCloseGuard } from '../../composables/useCloseGuard'
import { useMessageMotion } from '../../composables/useMessageMotion'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<
    MessageProps & {
      /** Whether the message is shown. @default true */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs<'role' | 'title'>
  >(),
  {
    open: undefined,
    variant: 'default',
    appearance: 'default',
    closable: false,
    forceMount: false,
    motion: undefined,
    showIcon: true,
  },
)
const open = useModelProp<boolean>(
  props,
  'open',
  (value) => emit('update:open', value),
  () => true,
)

const emit = defineEmits<{
  /** Fires before the model flips to false; `details.cancel()` vetoes the close. */
  'open-change': [value: boolean, details: MessageOpenChangeDetails]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

defineSlots<{
  /** Description body, under the optional title. */
  default(): unknown
  /** Replaces the default status icon. */
  icon(): unknown
  /** Trailing action row, before the close button. */
  actions(): unknown
}>()

const messages = useMessages({ message: messageMessages })
const root = useTemplateRef<HTMLElement>('root')
const rawAttrs = useAttrs()
const attrs = useAttrListeners(
  () => root.value,
  () => rawAttrs,
)

const { isClosing, close: closeGuarded, cancelClose } = useCloseGuard(open, () => props.beforeClose)

function requestClose(event?: Event) {
  if (!open.value || isClosing.value) return
  let cancelled = false
  const details: MessageOpenChangeDetails = {
    event,
    cancel: () => {
      cancelled = true
    },
  }
  emit('open-change', false, details)
  if (cancelled) return

  closeGuarded(event ? 'dismiss' : 'programmatic')
}

function close() {
  requestClose()
}

// Guard stale pending token (same as useDialog.ts deactivate).
watchRendered(
  () => open.value,
  (value) => {
    if (!value) {
      cancelClose()
      moveFocusOut()
    }
  },
)

// Runs before the DOM update, while the message still holds focus, so focus doesn't drop to <body>.
function moveFocusOut() {
  const el = root.value
  const active = document.activeElement
  if (!el || !active || !el.contains(active) || !focusIsFromKeyboard()) return
  const stops = getFocusable(document.body).filter((stop) => !el.contains(stop))
  const after = (stop: Element) =>
    (el.compareDocumentPosition(stop) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  ;(stops.find(after) ?? stops.findLast((stop) => !after(stop)))?.focus()
}

const resolvedRole = computed(
  () =>
    props.role ?? (props.variant === 'error' || props.variant === 'warning' ? 'alert' : 'status'),
)

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.message,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-message',
    `ui-message--${props.variant}`,
    props.appearance === 'bare' && 'ui-message--bare',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    icon: resolveUiPart(cx, ui?.icon, 'ui-message-icon'),
    content: resolveUiPart(cx, ui?.content, 'ui-message-content'),
    title: resolveUiPart(cx, ui?.title, 'ui-message-title'),
    description: resolveUiPart(cx, ui?.description, 'ui-message-description'),
    close: resolveUiPart(cx, ui?.close, 'ui-message-close'),
    actions: resolveUiPart(cx, ui?.actions, 'ui-message-actions'),
  }
})

// The box grows and shrinks with the fade, so what's below moves with it instead of snapping.
// Shut, it has no height, padding, border or share of the parent's gap, so nothing lingers.
// With force-mount the consumer owns all of it.
function shutStyles(node: HTMLElement) {
  const gap = Number.parseFloat(getComputedStyle(node.parentElement ?? node).rowGap) || 0
  node.style.blockSize = '0px'
  node.style.paddingBlock = '0px'
  node.style.borderBlockWidth = '0px'
  node.style.marginBlockStart = `${-gap}px`
}
function openStyles(node: HTMLElement) {
  node.style.blockSize = `${node.dataset.size}px`
  node.style.paddingBlock = ''
  node.style.borderBlockWidth = ''
  node.style.marginBlockStart = ''
}
function collapse(el: Element) {
  const node = el as HTMLElement
  node.style.boxSizing = 'border-box'
  node.style.overflow = 'hidden'
  shutStyles(node)
}
// Runs once the box is in the DOM (before-enter is before insertion, so it can't measure).
function grow(el: Element) {
  const node = el as HTMLElement
  node.style.blockSize = ''
  node.style.paddingBlock = ''
  node.style.borderBlockWidth = ''
  node.style.marginBlockStart = ''
  node.dataset.size = String(node.offsetHeight)
  shutStyles(node)
  // Lays the shut box out before it grows, or the transition would start from `auto`.
  void node.offsetHeight
  requestAnimationFrame(() => openStyles(node))
}
function release(el: Element) {
  const node = el as HTMLElement
  delete node.dataset.size
  node.style.boxSizing = ''
  node.style.overflow = ''
  node.style.transition = ''
  node.style.blockSize = ''
  node.style.paddingBlock = ''
  node.style.borderBlockWidth = ''
  node.style.marginBlockStart = ''
}
function hold(el: Element) {
  const node = el as HTMLElement
  node.style.boxSizing = 'border-box'
  node.style.overflow = 'hidden'
  node.style.blockSize = `${node.offsetHeight}px`
  void node.offsetHeight
}
function shrink(el: Element) {
  const node = el as HTMLElement
  requestAnimationFrame(() => shutStyles(node))
}
const messageTransition = useMessageMotion({
  motion: () => props.motion,
  root: () => root.value,
  builtIn: {
    onBeforeEnter: collapse,
    onEnter: grow,
    onAfterEnter: release,
    onBeforeLeave: hold,
    onLeave: shrink,
  },
})

defineExpose({
  /** Root element (null while closed unless `forceMount`). */
  el: root,
  /** Closes the message, running `@open-change` and `beforeClose` first. */
  close,
  /** `true` while a `beforeClose` close is pending. */
  isClosing,
  /** Cancels a close pending in `beforeClose` and keeps the message open. */
  cancelClose,
})
</script>
