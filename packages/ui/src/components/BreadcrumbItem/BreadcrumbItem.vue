<template>
  <li ref="root" :class="uiParts.item.class" :style="uiParts.item.style">
    <span
      v-if="current"
      aria-current="page"
      :class="uiParts.current.class"
      :style="uiParts.current.style"
    >
      <slot />
    </span>
    <component
      :is="nativeTag(as)"
      v-else
      :class="uiParts.link.class"
      :style="uiParts.link.style"
      v-bind="$attrs"
    >
      <slot />
    </component>
  </li>
</template>

<script setup lang="ts">
import type { LinkAttrs } from '../../attrs'
import './BreadcrumbItem.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { nativeTag } from '../../composables/dom'
import { computed, useTemplateRef } from 'vue'
import type { Component } from 'vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<
    {
      /**
       * Root tag or component for the link, such as `'a'` or your router's link component. Has no effect when `current` is `true`.
       * @default 'a'
       */
      as?: string | Component
      /**
       * Renders the last, active crumb: plain text with `aria-current="page"` instead of a link.
       * @default false
       */
      current?: boolean
      /** Class and style overrides for each part. */
      ui?: Partial<{ item: UiPartValue; link: UiPartValue; current: UiPartValue }>
    } & /* @vue-ignore */ LinkAttrs
  >(),
  { as: 'a', current: false },
)

defineSlots<{
  /** Crumb label. */
  default(): unknown
}>()

const root = useTemplateRef<HTMLElement>('root')
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.breadcrumbItem,
  () => props.ui,
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    item: resolveUiPart(cx, ui?.item, 'ui-breadcrumb-item'),
    link: resolveUiPart(cx, ui?.link, 'ui-breadcrumb-link'),
    current: resolveUiPart(cx, ui?.current, 'ui-breadcrumb-current'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
})
</script>
