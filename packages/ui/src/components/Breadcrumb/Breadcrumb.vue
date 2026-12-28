<template>
  <nav
    ref="root"
    :aria-label="ariaLabel"
    :class="uiParts.root.class"
    :style="uiParts.root.style"
    v-bind="attrs"
  >
    <ol
      v-scroll-mask="wrap ? false : 'x'"
      :class="listPart.class"
      :style="listPart.style"
      :data-ui-list="crumbs.marker"
    >
      <TransitionGroup v-if="items" v-bind="crumbs.transition">
        <template v-for="(item, index) in items" :key="crumbKey(item, index)">
          <BreadcrumbItem
            :as="safeTag(item.as, 'a')"
            :current="item.current ?? index === items.length - 1"
            v-bind="safeAttrs(item.attrs)"
          >
            <slot name="item" :item="item" :index="index">
              <component
                :is="item.icon"
                v-if="item.icon"
                aria-hidden="true"
                :class="uiParts.icon.class"
                :style="uiParts.icon.style"
              />
              {{ item.label }}
            </slot>
          </BreadcrumbItem>
          <BreadcrumbSeparator v-if="$slots.separator && hasSeparator(index)"
            ><slot name="separator"
          /></BreadcrumbSeparator>
          <BreadcrumbSeparator v-else-if="hasSeparator(index)" />
        </template>
      </TransitionGroup>
      <slot v-else />
    </ol>
  </nav>
</template>

<script lang="ts">
import type { Component } from 'vue'

export interface BreadcrumbItemData {
  label: string
  icon?: Component
  /** Link tag or component for this crumb, such as `'a'` (default) or your router's link component. Has no effect when `current` is `true`. */
  as?: string | Component
  /** Defaults to `true` for the last item, `false` otherwise. */
  current?: boolean
  /** Extra attributes for the rendered `BreadcrumbItem`, such as `{ href: '/docs' }` for `<a>` or `{ to: '/docs' }` for a router link. */
  attrs?: Record<string, unknown>
}
</script>

<script setup lang="ts" generic="T extends BreadcrumbItemData = BreadcrumbItemData">
import type { ElementAttrs } from '../../attrs'
import './Breadcrumb.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, useAttrs, useTemplateRef } from 'vue'
import BreadcrumbItem from '../BreadcrumbItem/BreadcrumbItem.vue'
import BreadcrumbSeparator from '../BreadcrumbSeparator/BreadcrumbSeparator.vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import { fragmentList, useComponentList } from '../../motion/useMotion'
import { useMotionStyle } from '../../motion/context'
import type { BreadcrumbMotion } from '../../motion/types'
import { useMessages, breadcrumbMessages } from '../../messages'
import { vScrollMask } from '../../directives/vScrollMask'
import { safeAttrs, safeTag } from '../../composables/safeAttrs'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const props = withDefaults(
  defineProps<
    {
      /** Crumbs to render, with separators added between them. Omit to compose children in the default slot. */
      items?: ReadonlyArray<T>
      /** Overrides the default localized "Breadcrumb" nav landmark label. */
      ariaLabel?: string
      /**
       * Wraps crumbs onto multiple lines instead of scrolling one line horizontally on overflow.
       * @default false
       */
      wrap?: boolean
      /**
       * Adds a separator after the last crumb too, for a trail that leads into a title beside it
       * ("Docs / Guides /"). Give the last item `current: false` when that title is the current page.
       * @default false
       */
      trailingSeparator?: boolean
      /** How it moves: its appearance, crumb by crumb (`{ initial: { item: { opacity: 0, x: -4 } }, stagger: 0.03 }`). Crumbs a new path adds or removes come and go the same way. `false` turns its own animation off. */
      motion?: BreadcrumbMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        list: UiPartValue
        /** The icon before a crumb's label, when you pass `items`. */
        icon: UiPartValue
      }>
    } & /* @vue-ignore */ ElementAttrs<'wrap'>
  >(),
  {
    wrap: false,
    trailingSeparator: false,
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)

defineSlots<{
  /** `BreadcrumbItem` and `BreadcrumbSeparator` children that you interleave. Has no effect when you pass `items`. */
  default(): unknown
  /** Custom label content for each crumb when you pass `items`. Falls back to plain text. */
  item(props: { item: T; index: number }): unknown
  /** Replaces the chevron between crumbs when you pass `items`. Compose `BreadcrumbSeparator` children for one each. */
  separator(): unknown
}>()

const messages = useMessages({ breadcrumb: breadcrumbMessages })
const ariaLabel = computed(() => props.ariaLabel ?? messages.value.breadcrumb.label)

const root = useTemplateRef<HTMLElement>('root')
// Between crumbs, and after the last one with `trailingSeparator`.
function hasSeparator(index: number): boolean {
  return index < props.items!.length - 1 || props.trailingSeparator
}
// A crumb by its link, or its label: a new path adds and removes crumbs instead of relabelling them.
function crumbKey(item: T, index: number): string {
  const href = item.attrs?.href ?? item.attrs?.to
  return href !== undefined ? String(href) : `${item.label}:${index}`
}
// Yours (an object, or a shared style): crumbs come and go on the motion system.
const style = useMotionStyle()
const crumbsMotion =
  typeof props.motion === 'object' || style?.value?.breadcrumb || style?.value?.list
    ? useComponentList(() => props.motion, {
        key: 'breadcrumb',
        part: 'item',
        name: 'Breadcrumb',
        look: { opacity: 0, x: -4 },
      })
    : undefined
const crumbs = computed(() => fragmentList(props.motion === false ? undefined : crumbsMotion))
const parts = useStateMotion({
  key: 'breadcrumb',
  list: true,
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: { root: '.ui-breadcrumb', item: '.ui-breadcrumb-item' },
  states: () => ({}),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.breadcrumb,
  () => props.ui,
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    root: resolveUiPart(cx, ui?.root, 'ui-breadcrumb'),
    icon: resolveUiPart(cx, ui?.icon, 'ui-breadcrumb-item-icon'),
  }
})
const listPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.list,
    'ui-breadcrumb-list',
    props.wrap ? 'ui-breadcrumb-list--wrap' : 'ui-breadcrumb-list--scroll',
  ),
)

defineExpose({
  /** Root element. */
  el: root,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
