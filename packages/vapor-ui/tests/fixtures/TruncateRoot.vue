<template>
  <div style="width: 150px; font: 14px system-ui">
    <span v-truncate.middle data-testid="vapor-middle">{{ name }}</span>
  </div>
  <div style="width: 120px; font: 14px system-ui">
    <span v-truncate.marquee="{ delay: 0, speed: 3000 }" data-testid="vapor-marquee">
      Assigned and following everything
    </span>
  </div>
  <div style="width: 140px; display: flex">
    <Button v-truncate.middle data-testid="vapor-button">{{ name }}</Button>
  </div>
</template>

<script setup lang="ts" vapor>
// Built dist import, not source: a missed Vapor alias only fails at runtime.
import { shallowRef } from 'vue'
import { Button, vTruncate } from 'vael-ui/vapor'

const name = shallowRef('quarterly-report-final-v2.pdf')
defineExpose({ rename: (next: string) => (name.value = next) })
</script>
