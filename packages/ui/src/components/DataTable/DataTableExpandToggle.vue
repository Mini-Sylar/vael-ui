<template>
  <!-- A row's expand toggle: in a column of its own, or at the start of an `expander` column. -->
  <Button
    icon
    size="sm"
    variant="ghost"
    type="button"
    :aria-label="expanded ? collapseLabel : expandLabel"
    :aria-expanded="expanded"
    :aria-controls="expanded ? controls : undefined"
    @click="emit('toggle')"
  >
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      fill="none"
      aria-hidden="true"
      :class="chevron.class"
      :style="chevron.style"
      :data-state="expanded ? 'open' : 'closed'"
    >
      <path
        d="M6 4l4 4-4 4"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </Button>
</template>

<!-- Internal: DataTableBody's expand toggle, shared by the toggle column and `expander` cells. -->
<script setup lang="ts">
import type { StyleValue } from 'vue'
import Button from '../Button/Button.vue'

defineProps<{
  expanded: boolean
  /** The expansion row's id, while it shows. */
  controls?: string
  expandLabel: string
  collapseLabel: string
  chevron: { class: string; style?: StyleValue }
}>()
const emit = defineEmits<{ toggle: [] }>()
</script>
