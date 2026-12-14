<template>
  <div style="display: grid; gap: 8px; width: 40px; margin: 40px">
    <button
      v-tooltip="{ content: 'Reports · 12 waiting for review, 3 due today', side: 'right' }"
      data-testid="long"
      style="height: 32px"
    >
      L
    </button>
    <button
      v-tooltip="{ content: 'Inbox', side: 'right' }"
      data-testid="short"
      style="height: 32px"
    >
      S
    </button>
  </div>
  <TooltipHost :open-delay="0" />
</template>

<script setup lang="ts">
import TooltipHost from '../../src/components/TooltipHost/TooltipHost.vue'
import { vTooltip } from '../../src/directives/vTooltip'
</script>
