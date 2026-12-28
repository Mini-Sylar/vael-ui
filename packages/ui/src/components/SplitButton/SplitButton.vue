<template>
  <span
    ref="root"
    :class="rootClass"
    :style="[rootStyle, attrs.style as never]"
    :data-state="open ? 'open' : 'closed'"
  >
    <Button
      ref="mainRef"
      v-bind="mainAttrs"
      :variant="variant"
      :size="props.size"
      :disabled="disabled"
      :loading="loading"
      :ui="mainUi"
    >
      <template v-if="$slots.leading" #leading><slot name="leading" /></template>
      <slot />
      <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
    </Button>
    <Menu
      ref="menuRef"
      v-model:open="open"
      :items="items"
      :side="side"
      :align="align"
      :side-offset="sideOffset"
      :align-offset="alignOffset"
      :close-on-esc="closeOnEsc"
      :close-on-outside="closeOnOutside"
      :before-close="beforeClose"
      :force-mount="forceMount"
      :motion="menuMotion"
      :teleport-to="teleportTo"
      :scroll-fade="scrollFade"
      :ui="menuUi"
      @open-change="(value, details) => emit('open-change', value, details)"
      @select="(item, details) => emit('select', item, details)"
    >
      <template v-if="$slots.header" #header>
        <slot name="header" />
      </template>
      <template #trigger>
        <Button
          ref="triggerRef"
          :variant="variant"
          :size="props.size"
          :disabled="disabled"
          icon
          :ui="triggerUi"
          :aria-label="resolvedTriggerLabel"
        >
          <slot v-if="$slots.chevron" name="chevron" />
          <svg
            v-else
            :class="chevronPart.class"
            :style="chevronPart.style"
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 6l4 4 4-4"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </Button>
      </template>
      <template v-if="$slots.item" #item="slotProps">
        <slot name="item" v-bind="slotProps" />
      </template>
      <template v-if="$slots.label" #label="slotProps">
        <slot name="label" v-bind="slotProps" />
      </template>
      <template v-if="$slots['group-label']" #group-label="slotProps">
        <slot name="group-label" v-bind="slotProps" />
      </template>
      <template v-if="$slots.footer" #footer>
        <slot name="footer" />
      </template>
    </Menu>
  </span>
</template>

<!--
  Two real <button> elements (main + chevron) in Menu's #trigger slot; Button's auto-loading
  forwards through. Attrs: class/style on wrapper, onClick/name/aria-* to main only (not chevron).
  Visual join via inner-corners zeroed + trigger's colored border-inline-start (color-mix).
-->
<script lang="ts">
import type { MenuAlign, MenuSide } from '../Menu/Menu.vue'

export type { MenuAlign as SplitButtonAlign, MenuSide as SplitButtonSide }
</script>

<script setup lang="ts" generic="T extends MenuItemData = MenuItemData">
import type { LinkAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import type { PopoverCloseReason } from '../../composables/usePopover'
import type { BeforeClose, MenuMotion } from '../../motion/types'
import { overStyleKey, useMotionStyle } from '../../motion/context'
import './SplitButton.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, useAttrs, useTemplateRef } from 'vue'
import type { ComponentExposed } from 'vue-component-type-helpers'
import Button from '../Button/Button.vue'
import type { ButtonSize, ButtonVariant } from '../Button/Button.vue'
import Menu from '../Menu/Menu.vue'
import type { MenuEntry, MenuGroup, MenuItemData, MenuSelectDetails } from '../Menu/Menu.vue'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import { useMessages, splitButtonMessages } from '../../messages'
import { useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'

defineOptions({ inheritAttrs: false })

const rawProps = withDefaults(
  defineProps<
    {
      /** Dropdown rows, in the same shape as Menu's `items`. */
      items: ReadonlyArray<MenuEntry<T>>
      /** Visual style of both buttons. @default 'primary' */
      variant?: ButtonVariant
      /** Size of both buttons. @default 'md' */
      size?: ButtonSize
      /** Joins the two buttons into one surface, without the thin line between them. @default false */
      unified?: boolean
      /** Disables both buttons and blocks interaction. @default false */
      disabled?: boolean
      /** Forwarded to the main action Button only. @default 'auto' */
      loading?: boolean | 'auto'
      /** `aria-label` for the chevron button; uses the localized "More actions" when unset. */
      triggerLabel?: string
      /** Which side of the trigger the panel opens on. */
      side?: MenuSide
      /** How the panel aligns against the trigger along that side. */
      align?: MenuAlign
      /** Gap between the trigger and the panel, in pixels. */
      sideOffset?: number
      /** Shifts the panel along the alignment axis, in pixels. */
      alignOffset?: number
      /** Escape key closes the panel. */
      closeOnEsc?: boolean
      /** Clicking outside the panel closes it. */
      closeOnOutside?: boolean
      /** Runs before the menu closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The menu stays open while the promise is pending. */
      beforeClose?: BeforeClose<PopoverCloseReason>
      /** Keeps the panel mounted while closed, toggled with `v-show`, so its content keeps its state.
       * It opens and closes with its own motion, as without it. */
      forceMount?: boolean
      /**
       * How the menu moves, like Menu's. `false` opens and closes it at once. An object moves it your
       * way: values for the `panel` part, `{ spring }`, or `enter` / `leave` hooks. Unset, it follows
       * the nearest ConfigProvider's style.
       */
      motion?: MenuMotion
      /** Teleport target: a CSS selector or element. */
      teleportTo?: string | HTMLElement
      /** Masks the panel's top/bottom edge as its content scrolls under it, signaling there's more. */
      scrollFade?: boolean
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        main: UiPartValue
        trigger: UiPartValue
        positioner: UiPartValue
        panel: UiPartValue
        header: UiPartValue
        footer: UiPartValue
        /** The scrolling box around the rows. */
        body: UiPartValue
        /** Each row. */
        item: UiPartValue
        /** The icon at the start of an item. */
        icon: UiPartValue
        /** An item's text. */
        itemLabel: UiPartValue
        /** An item's `shortcut` text. */
        shortcut: UiPartValue
        /** A group's box, around its label and rows. */
        group: UiPartValue
        /** A group's label. */
        groupLabel: UiPartValue
        /** The line between items. */
        separator: UiPartValue
        /** The check on a checked item. */
        check: UiPartValue
        /** The line shown when `items` is empty. */
        empty: UiPartValue
        /** The chevron inside the menu trigger. */
        chevron: UiPartValue
      }>
    } & {
      /** Whether the dropdown menu is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ LinkAttrs<'disabled' | 'onSelect' | 'size'>
  >(),
  {
    open: undefined,
    variant: 'primary',
    unified: false,
    disabled: false,
    loading: 'auto',
    closeOnEsc: undefined,
    closeOnOutside: undefined,
    scrollFade: undefined,
    motion: undefined,
  },
)
const open = useModelProp<boolean>(
  rawProps,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
// Hands a consumer's scoped CSS on to the teleported panel inside.
useOwnerScope()

const props = withProviderDefaults(rawProps, { size: 'md' })
// A style's `splitButton` key, under your own `motion`: its menu styled apart from the `menu` key.
const motionStyle = useMotionStyle()
const menuMotion = computed(() =>
  overStyleKey<MenuMotion>(motionStyle?.value?.splitButton, props.motion),
)

const emit = defineEmits<{
  /** Fires before the menu closes; `details` has the `reason` and a `cancel()` that keeps it open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires when a dropdown item is chosen; `details.trigger` is the dropdown's button. */
  select: [item: T, details: MenuSelectDetails]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

defineSlots<{
  /** Main action button content. */
  default(): unknown
  /** Icon before the main button's label, as Button's `#leading`. */
  leading(): unknown
  /** Icon after the main button's label, as Button's `#trailing`. */
  trailing(): unknown
  /** Replaces the dropdown button's arrow. */
  chevron(): unknown
  /** Forwarded to the dropdown Menu's own `#header`. */
  header(): unknown
  /** Custom content for one dropdown row, keeping its behavior; forwarded to Menu's own `#item`. */
  item(props: { item: T }): unknown
  /** Override a row's text only; its icon and shortcut stay. Forwarded to Menu's own `#label`. */
  label(props: { item: T }): unknown
  /** A group's label content. Forwarded to Menu's own `#group-label`. */
  'group-label'(props: { group: MenuGroup<T> }): unknown
  /** Forwarded to the dropdown Menu's own `#footer`. */
  footer(): unknown
}>()

const attrs = useAttrs()
const mainAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})

const messages = useMessages({ splitButton: splitButtonMessages })
const resolvedTriggerLabel = computed(() => props.triggerLabel ?? messages.value.splitButton.more)

const root = useTemplateRef<HTMLElement>('root')
const mainRef = useTemplateRef<ComponentExposed<typeof Button>>('mainRef')
const triggerRef = useTemplateRef<ComponentExposed<typeof Button>>('triggerRef')
const menuRef = useTemplateRef<ComponentExposed<typeof Menu>>('menuRef')

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.splitButton,
  () => props.ui,
)
// Theme override, then attrs win last (see Input.vue).
const menuUi = computed(() => {
  const ui = themedUi()
  return {
    positioner: ui?.positioner,
    panel: ui?.panel,
    header: ui?.header,
    footer: ui?.footer,
    body: resolveUiPart(cx, ui?.body, 'ui-split-button-body'),
    item: resolveUiPart(cx, ui?.item, 'ui-split-button-item'),
    icon: resolveUiPart(cx, ui?.icon, 'ui-split-button-icon'),
    itemLabel: resolveUiPart(cx, ui?.itemLabel, 'ui-split-button-item-label'),
    shortcut: resolveUiPart(cx, ui?.shortcut, 'ui-split-button-shortcut'),
    group: resolveUiPart(cx, ui?.group, 'ui-split-button-group'),
    groupLabel: resolveUiPart(cx, ui?.groupLabel, 'ui-split-button-group-label'),
    separator: resolveUiPart(cx, ui?.separator, 'ui-split-button-separator'),
    check: resolveUiPart(cx, ui?.check, 'ui-split-button-check'),
    empty: resolveUiPart(cx, ui?.empty, 'ui-split-button-empty'),
  }
})
const rootSplit = computed(() => splitUiPart(themedUi()?.root))
const rootClass = computed(() =>
  cx(
    'ui-split-button',
    rawProps.unified && 'ui-split-button--unified',
    rootSplit.value.class,
    attrs.class as string | undefined,
  ),
)
const rootStyle = computed(() => rootSplit.value.style)
const chevronPart = computed(() =>
  resolveUiPart(cx, themedUi()?.chevron, 'ui-split-button-chevron'),
)
const mainUi = computed(() => ({
  root: resolveUiPart(cx, themedUi()?.main, 'ui-split-button-main'),
}))
const triggerUi = computed(() => ({
  root: resolveUiPart(cx, themedUi()?.trigger, 'ui-split-button-trigger'),
}))

defineExpose({
  /** Root element. */
  el: root,
  /** Main action button element. */
  mainEl: computed(() => mainRef.value?.el ?? null),
  /** Chevron button element that opens the menu. */
  triggerEl: computed(() => triggerRef.value?.el ?? null),
  /** Panel element (null while closed). */
  panelEl: computed(() => menuRef.value?.panelEl ?? null),
  /** Positioning wrapper around the panel (null while closed). */
  positionerEl: computed(() => menuRef.value?.positionerEl ?? null),
  /** `true` while a `beforeClose` close is pending. */
  isClosing: computed(() => menuRef.value?.isClosing ?? false),
  /** Opens the menu. */
  open: () => {
    open.value = true
  },
  /** Closes the menu, running `beforeClose` first. */
  close: () => menuRef.value?.close(),
  /** Cancels a close pending in `beforeClose` and keeps the menu open. */
  cancelClose: () => menuRef.value?.cancelClose(),
})
</script>
