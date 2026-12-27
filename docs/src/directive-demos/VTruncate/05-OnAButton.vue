<template>
  <Button v-truncate.middle.marquee variant="outline" class="download">
    <template #leading><PhDownloadSimple /></template>
    quarterly-report-final-v2.pdf
  </Button>
</template>

<script setup lang="ts">
import { PhDownloadSimple } from '@phosphor-icons/vue'
import { Button, vTruncate } from 'vael-ui'
</script>

<style scoped>
.download {
  max-inline-size: 100%;
}
</style>
