<template>
  <button class="swap" @click="shown = !shown">swap</button>
  <KeepAlive>
    <SortableKeepAliveList v-if="shown" />
    <p v-else>Another page</p>
  </KeepAlive>
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import SortableKeepAliveList from './SortableKeepAliveList.vue'

const shown = shallowRef(true)
</script>
