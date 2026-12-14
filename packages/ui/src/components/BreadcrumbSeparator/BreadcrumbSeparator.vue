<template>
  <li
    ref="root"
    aria-hidden="true"
    :class="uiParts.root.class"
    :style="uiParts.root.style"
    v-bind="attrs"
  >
    <slot>
      <svg
        :class="uiParts.icon.class"
        :style="uiParts.icon.style"
        viewBox="0 0 16 16"
        width="14"
        height="14"
        fill="none"
      >
        <path
          d="M6 3l4 5-4 5"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </slot>
  </li>
</template>

<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import './BreadcrumbSeparator.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, useAttrs, useTemplateRef } from 'vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const props = defineProps<
  {
    /** Class and style overrides for each part. */
    ui?: Partial<{
      root: UiPartValue
      /** The built-in chevron icon. */
      icon: UiPartValue
    }>
  } & /* @vue-ignore */ ElementAttrs
>()

defineSlots<{
  /** Replaces the default chevron icon. */
  default(): unknown
}>()

const root = useTemplateRef<HTMLElement>('root')
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.breadcrumbSeparator,
  () => props.ui,
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    root: resolveUiPart(cx, ui?.root, 'ui-breadcrumb-separator'),
    icon: resolveUiPart(cx, ui?.icon, 'ui-breadcrumb-separator-icon'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
})
</script>
