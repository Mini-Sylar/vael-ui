<template>
  <!-- A titled section: a real role="group", named by its label, so screen readers announce it. -->
  <div
    v-if="grouped"
    role="group"
    :aria-labelledby="labelId"
    :class="groupPart.class"
    :style="groupPart.style"
  >
    <div
      :id="labelId"
      role="presentation"
      :class="groupLabelPart.class"
      :style="groupLabelPart.style"
    >
      <slot name="label" />
    </div>
    <slot />
  </div>
  <slot v-else />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { resolveUiPart, useClassMerge } from '../../classes'
import type { UiPartValue } from '../../classes'

// @internal Menu's rows, under a group's label when they have one, as they are when they don't.
const props = defineProps<{
  /** Under a label: draws the group's box and label around the rows. */
  grouped?: boolean
  labelId?: string
  ui?: Partial<{ group: UiPartValue; groupLabel: UiPartValue }>
}>()

const cx = useClassMerge()
const groupPart = computed(() => resolveUiPart(cx, props.ui?.group, 'ui-menu-group'))
const groupLabelPart = computed(() =>
  resolveUiPart(cx, props.ui?.groupLabel, 'ui-menu-group-label'),
)
</script>
