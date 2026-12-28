<template>
  <!-- Tabs scroll rather than squeeze; a cap on each tab is what makes a label truncate. -->
  <Tabs
    v-model:active="scope"
    :items="scopes"
    :ui="{ item: { style: { maxInlineSize: '8.5rem' } } }"
    aria-label="Scope"
    class="tabs"
  >
    <template #tab="{ item }">
      <span v-truncate.marquee>{{ item }}</span>
    </template>
  </Tabs>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Tabs, vTruncate } from 'vael-ui'

const scopes = ['Assigned and following', 'Created by me', 'Everything in the workspace']
const scope = shallowRef(scopes[0]!)
</script>

<style scoped>
.tabs {
  max-inline-size: 100%;
}
</style>
